import type { AuditRecord, SlackPayload } from "@/lib/contracts";
import type { Notifier } from "@/lib/services";
import { buildVerdictBlocks } from "@/lib/slack/blocks";

const API = "https://slack.com/api";

async function botCall<T = any>(method: string, body?: object, query?: Record<string, string>): Promise<T> {
  const token = process.env.SLACK_BOT_TOKEN;
  if (!token) throw new Error("Missing SLACK_BOT_TOKEN for Slack API call");
  const url = query ? `${API}/${method}?${new URLSearchParams(query)}` : `${API}/${method}`;
  const res = await fetch(url, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json; charset=utf-8" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json();
  if (!data.ok) throw new Error(`Slack ${method} failed: ${data.error ?? res.status}`);
  return data as T;
}

function fallbackText(rec: AuditRecord): string {
  const headline =
    rec.verdict === "FAKE_FEE"
      ? `Surprise fee caught — dispute $${rec.disputedAmount.toFixed(2)}`
      : rec.verdict === "NEEDS_HUMAN"
        ? "Needs a human"
        : rec.verdict === "LEGIT_FEE"
          ? "Detention confirmed legitimate"
          : "Clean bill";
  return `RateCheck · ${rec.loadId} · ${headline}`;
}

/** Live alert notifier: bot token preferred, incoming webhook as fallback. */
export class SlackNotifier implements Notifier {
  async send(payload: SlackPayload, record: AuditRecord): Promise<void> {
    // Bills dropped directly into Slack are answered in-thread by the Events
    // route (postVerdictThread). Skip the top-level alert for those so the
    // channel does not get the same verdict card twice.
    if (record.messageId.startsWith("slack-")) return;

    const channel = process.env.SLACK_CHANNEL_ID || "#ratecheck";
    const blocks = buildVerdictBlocks(record);
    if (process.env.SLACK_BOT_TOKEN) {
      await botCall("chat.postMessage", { channel, text: payload.text, blocks });
      return;
    }
    const url = process.env.SLACK_WEBHOOK_URL;
    if (!url) throw new Error("Missing SLACK_BOT_TOKEN or SLACK_WEBHOOK_URL for live Slack alerts");
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: payload.text, blocks }),
    });
    if (!res.ok) throw new Error(`Slack webhook failed: ${res.status}`);
  }
}

/** Post the verdict card as a thread reply under the boss's bill upload. */
export async function postVerdictThread(
  rec: AuditRecord,
  channel: string,
  threadTs?: string
): Promise<{ channel: string; ts: string }> {
  const data = await botCall<{ ts: string }>("chat.postMessage", {
    channel,
    thread_ts: threadTs,
    text: fallbackText(rec),
    blocks: buildVerdictBlocks(rec),
  });
  return { channel, ts: data.ts };
}

/** Refresh the card after approval (button → "✅ Sent"). */
export async function updateVerdictMessage(rec: AuditRecord, channel: string, ts: string): Promise<void> {
  await botCall("chat.update", { channel, ts, text: fallbackText(rec), blocks: buildVerdictBlocks(rec) });
}

/** Download a PDF the boss dropped into the channel. */
export async function downloadSlackFile(
  fileId: string
): Promise<{ filename: string; contentType: string; contentBase64: string }> {
  const token = process.env.SLACK_BOT_TOKEN;
  if (!token) throw new Error("Missing SLACK_BOT_TOKEN to download Slack files");
  const infoRes = await fetch(`${API}/files.info?${new URLSearchParams({ file: fileId })}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const info = await infoRes.json();
  if (!info.ok) throw new Error(`files.info failed: ${info.error ?? infoRes.status}`);
  const file = info.file;
  const dlRes = await fetch(file.url_private_download, { headers: { Authorization: `Bearer ${token}` } });
  if (!dlRes.ok) throw new Error(`file download failed: ${dlRes.status}`);
  const buf = Buffer.from(await dlRes.arrayBuffer());
  return {
    filename: file.name ?? `${fileId}.pdf`,
    contentType: file.mimetype ?? "application/pdf",
    contentBase64: buf.toString("base64"),
  };
}
