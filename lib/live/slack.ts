import type { AuditRecord, SlackPayload } from "@/lib/contracts";
import type { Notifier } from "@/lib/services";

/** Live notifier: free Slack incoming webhook. */
export class SlackNotifier implements Notifier {
  async send(payload: SlackPayload, _record: AuditRecord): Promise<void> {
    const url = process.env.SLACK_WEBHOOK_URL;
    if (!url) throw new Error("Missing SLACK_WEBHOOK_URL for live Slack alerts");

    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text: payload.text,
        channel: process.env.SLACK_CHANNEL || undefined,
      }),
    });
    if (!res.ok) throw new Error(`Slack webhook failed: ${res.status} ${await res.text()}`);
  }
}
