import { NextResponse } from "next/server";
import { EnvelopeSchema } from "@/lib/contracts";
import { getServices, isMock } from "@/lib/config";
import { systemOwnerId } from "@/lib/auth";
import { processEnvelope } from "@/lib/pipeline";
import { verifySlackSignature } from "@/lib/slack/signature";
import { downloadSlackFile, postVerdictThread } from "@/lib/live/slack";

export const dynamic = "force-dynamic";

/**
 * Slack Events API endpoint (live mode).
 * The boss drops a carrier PDF into #ratecheck → Slack fires an event
 * here → we audit it through the same pipeline as every other source →
 * the verdict card lands in the thread under the upload.
 *
 * Requires SLACK_SIGNING_SECRET (+ SLACK_BOT_TOKEN for files & posting).
 */
export async function POST(req: Request) {
  const raw = await req.text();
  const ok = verifySlackSignature(
    process.env.SLACK_SIGNING_SECRET,
    req.headers.get("x-slack-request-ts"),
    req.headers.get("x-slack-signature"),
    raw
  );
  if (!ok) return NextResponse.json({ error: "bad signature" }, { status: 401 });

  let payload: any;
  try {
    payload = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "invalid json" }, { status: 400 });
  }

  // Slack handshake
  if (payload.type === "url_verification") {
    return NextResponse.json({ challenge: payload.challenge });
  }

  if (isMock()) {
    return NextResponse.json({ ok: true, note: "mock mode: preview simulates the channel" });
  }

  const ev = payload.event;
  if (!ev) return NextResponse.json({ ok: true });

  const isFileEvent =
    ev.type === "file_shared" || (ev.type === "message" && Array.isArray(ev.files) && ev.files.length > 0);
  if (!isFileEvent) return NextResponse.json({ ok: true, ignored: ev.type });

  const fileIds: string[] = ev.type === "file_shared" ? [ev.file_id] : ev.files.map((f: any) => f.id);
  const channel: string = ev.channel_id ?? ev.channel;
  const threadTs: string | undefined = ev.ts;
  const services = getServices();

  for (const fileId of fileIds) {
    const messageId = `slack-${fileId}`;
    if (await services.store.isProcessed(messageId)) continue;

    const file = await downloadSlackFile(fileId);
    const env = EnvelopeSchema.parse({
      messageId,
      from: `slack:${ev.user ?? "unknown"}`,
      subject: file.filename,
      receivedAt: new Date().toISOString(),
      attachments: [
        { filename: file.filename, contentType: file.contentType, contentBase64: file.contentBase64 },
      ],
    });

    // Slack uploads have no web session: system-owned (or the configured
    // RATECHECK_OWNER_USER_ID), visible to signed-in users on both pages.
    const rec = await processEnvelope(env, services, systemOwnerId());

    // verdict card in the thread under the boss's upload
    if (process.env.SLACK_BOT_TOKEN && channel) {
      const posted = await postVerdictThread(rec, channel, threadTs);
      rec.thread = { channel: posted.channel, ts: posted.ts, postedAt: new Date().toISOString() };
      await services.store.put(rec);
    }
  }

  return NextResponse.json({ ok: true, processed: fileIds.length });
}
