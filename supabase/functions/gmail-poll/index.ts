// supabase/functions/gmail-poll/index.ts
// ─────────────────────────────────────────────────────────────────────────────
// RateCheck live poller — a Supabase Edge Function (Deno), scheduled by
// pg_cron via pg_net (see supabase/migrations/0001_init.sql).
//
// Job: pull new carrier-bill PDFs from Gmail and forward them to the
// Next.js app's /api/ingest, which runs the exact same audit pipeline
// the preview runs on fixtures. Idempotent: /api/ingest dedupes by
// Gmail message ID.
//
// Secrets (supabase secrets set ...):
//   GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REFRESH_TOKEN,
//   APP_URL, INGEST_SHARED_SECRET
// ─────────────────────────────────────────────────────────────────────────────

const env = Deno.env.toObject();

async function accessToken(): Promise<string> {
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: env.GOOGLE_CLIENT_ID,
      client_secret: env.GOOGLE_CLIENT_SECRET,
      refresh_token: env.GOOGLE_REFRESH_TOKEN,
      grant_type: "refresh_token",
    }),
  });
  if (!res.ok) throw new Error(`token exchange failed: ${res.status}`);
  const { access_token } = await res.json();
  return access_token;
}

function b64urlToB64(s: string) {
  return s.replace(/-/g, "+").replace(/_/g, "/");
}

function collectPdfParts(payload: any, out: any[] = []): any[] {
  if (!payload) return out;
  if (payload.filename && payload.body?.data) {
    out.push({
      filename: payload.filename,
      contentType: payload.mimeType ?? "application/pdf",
      contentBase64: b64urlToB64(payload.body.data),
    });
  }
  for (const part of payload.parts ?? []) collectPdfParts(part, out);
  return out;
}

Deno.serve(async (_req) => {
  try {
    const token = await accessToken();

    const listRes = await fetch(
      "https://gmail.googleapis.com/gmail/v1/users/me/messages?" +
        new URLSearchParams({
          q: "has:attachment filename:pdf newer_than:14d",
          maxResults: "25",
        }),
      { headers: { Authorization: `Bearer ${token}` } }
    );
    if (!listRes.ok) throw new Error(`gmail list failed: ${listRes.status}`);
    const list = await listRes.json();

    const envelopes: any[] = [];
    for (const m of list.messages ?? []) {
      const res = await fetch(
        `https://gmail.googleapis.com/gmail/v1/users/me/messages/${m.id}?format=full`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (!res.ok) continue;
      const msg = await res.json();
      const headers = new Map<string, string>(
        (msg.payload?.headers ?? []).map((h: any) => [String(h.name).toLowerCase(), h.value])
      );
      const attachments = collectPdfParts(msg.payload);
      if (attachments.length === 0) continue;
      envelopes.push({
        messageId: msg.id,
        threadId: msg.threadId,
        from: headers.get("from") ?? "unknown@sender",
        subject: headers.get("subject") ?? "(no subject)",
        receivedAt: new Date(Number(msg.internalDate)).toISOString(),
        attachments,
      });
    }

    if (envelopes.length > 0) {
      const ingest = await fetch(`${env.APP_URL}/api/ingest`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-ingest-secret": env.INGEST_SHARED_SECRET,
        },
        body: JSON.stringify({ envelopes }),
      });
      if (!ingest.ok) throw new Error(`ingest failed: ${ingest.status} ${await ingest.text()}`);
      const summary = await ingest.json();
      return new Response(JSON.stringify({ ok: true, ...summary }), {
        headers: { "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ ok: true, processed: 0, note: "no new bills" }), {
      headers: { "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("gmail-poll failed:", e);
    return new Response(JSON.stringify({ ok: false, error: String(e) }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
});
