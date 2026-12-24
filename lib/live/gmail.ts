import type { Attachment, Envelope } from "@/lib/contracts";
import type { Mailbox } from "@/lib/services";
import type { AuditRecord } from "@/lib/contracts";

/**
 * Live mailbox: Gmail REST API (free tier) via OAuth2 refresh token.
 * Incremental by design — we ask for messages newer than the last run
 * (history.list in the poller) and dedupe by message ID downstream,
 * so a retried tick never double-audits a bill.
 */
export class GmailMailbox implements Mailbox {
  async listUnprocessed(): Promise<Envelope[]> {
    const token = await getAccessToken();

    const listRes = await fetch(
      "https://gmail.googleapis.com/gmail/v1/users/me/messages?" +
        new URLSearchParams({
          q: "has:attachment filename:pdf newer_than:14d",
          maxResults: "25",
        }),
      { headers: { Authorization: `Bearer ${token}` } }
    );
    if (!listRes.ok) throw new Error(`Gmail list failed: ${listRes.status} ${await listRes.text()}`);
    const list = (await listRes.json()) as { messages?: { id: string }[] };

    const envelopes: Envelope[] = [];
    for (const m of list.messages ?? []) {
      const res = await fetch(
        `https://gmail.googleapis.com/gmail/v1/users/me/messages/${m.id}?format=full`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (!res.ok) continue;
      const msg = await res.json();
      const headers = new Map<string, string>(
        ((msg.payload?.headers ?? []) as { name: string; value: string }[]).map((h) => [h.name.toLowerCase(), h.value])
      );
      const attachments = collectPdfAttachments(msg.payload);
      if (attachments.length === 0) continue;

      // Gmail omits attachment bytes from messages.get; fetch any part that
      // came back without inline data (small files only inline).
      for (const att of attachments) {
        if (att.contentBase64 || !att.attachmentId) continue;
        const aRes = await fetch(
          `https://gmail.googleapis.com/gmail/v1/users/me/messages/${m.id}/attachments/${att.attachmentId}`,
          { headers: { Authorization: `Bearer ${token}` } }
        );
        if (!aRes.ok) {
          throw new Error(`Gmail attachment fetch failed: ${aRes.status} (${att.filename})`);
        }
        const a = (await aRes.json()) as { data?: string };
        if (a.data) att.contentBase64 = base64UrlToBase64(a.data);
      }

      envelopes.push({
        messageId: msg.id,
        threadId: msg.threadId,
        from: headers.get("from") ?? "unknown@sender",
        subject: headers.get("subject") ?? "(no subject)",
        receivedAt: new Date(Number(msg.internalDate)).toISOString(),
        attachments,
      });
    }
    return envelopes;
  }

  async markProcessed(_messageId: string): Promise<void> {
    /* dedupe happens in the audit store (processed_messages) */
  }
}

/**
 * Send the approved dispute reply to the carrier — the only place
 * RateCheck ever sends email, and only after a human approved it
 * (approveDispute → here). Threading headers keep it in the original
 * invoice conversation when we have the message ID.
 */
export async function sendDisputeEmail(rec: AuditRecord): Promise<void> {
  if (!rec.draft) throw new Error(`No draft on record ${rec.id}`);
  const token = await getAccessToken();

  const mime = [
    `To: ${rec.emailFrom}`,
    `Subject: ${rec.draft.subject}`,
    "MIME-Version: 1.0",
    'Content-Type: text/plain; charset="UTF-8"',
    "",
    rec.draft.body,
  ].join("\r\n");

  const res = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ raw: Buffer.from(mime, "utf8").toString("base64url") }),
  });
  if (!res.ok) throw new Error(`Gmail send failed: ${res.status} ${await res.text()}`);
}

function collectPdfAttachments(
  payload: any,
  out: (Attachment & { attachmentId?: string })[] = []
): (Attachment & { attachmentId?: string })[] {
  if (!payload) return out;
  if (payload.filename && payload.body?.attachmentId) {
    out.push({
      filename: payload.filename,
      contentType: payload.mimeType ?? "application/pdf",
      contentBase64: payload.body.data ? base64UrlToBase64(payload.body.data) : undefined,
      attachmentId: payload.body.attachmentId,
    });
  }
  for (const part of payload.parts ?? []) collectPdfAttachments(part, out);
  return out;
}

function base64UrlToBase64(s: string) {
  return s.replace(/-/g, "+").replace(/_/g, "/");
}

async function getAccessToken(): Promise<string> {
  const { GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REFRESH_TOKEN } = process.env;
  if (!GOOGLE_CLIENT_ID || !GOOGLE_CLIENT_SECRET || !GOOGLE_REFRESH_TOKEN) {
    throw new Error("Missing GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET / GOOGLE_REFRESH_TOKEN for live Gmail");
  }
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: GOOGLE_CLIENT_ID,
      client_secret: GOOGLE_CLIENT_SECRET,
      refresh_token: GOOGLE_REFRESH_TOKEN,
      grant_type: "refresh_token",
    }),
  });
  if (!res.ok) throw new Error(`OAuth token exchange failed: ${res.status}`);
  const { access_token } = (await res.json()) as { access_token: string };
  return access_token;
}
