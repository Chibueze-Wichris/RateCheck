import type { AuditRecord } from "@/lib/contracts";
import { fmt } from "@/lib/audit/engine";

const VERDICT_EMOJI: Record<string, string> = {
  FAKE_FEE: "🚨",
  NEEDS_HUMAN: "👀",
  LEGIT_FEE: "✅",
  CLEAN: "✅",
};

/**
 * The verdict card — Slack Block Kit for the real transport.
 * The preview renders the same information as React from the record,
 * so both surfaces stay in lockstep with the audit data.
 */
export function buildVerdictBlocks(rec: AuditRecord): object[] {
  const noRateCon = rec.checks.some((c) => c.id === "ratecon");
  const headline =
    rec.verdict === "FAKE_FEE"
      ? `Surprise fee caught — dispute ${fmt(rec.disputedAmount)}`
      : rec.verdict === "NEEDS_HUMAN"
        ? noRateCon
          ? "No signed RateCon found for this load — needs a human"
          : "Detention billed, but the POD can't prove it — needs a human"
        : rec.verdict === "LEGIT_FEE"
          ? `Detention confirmed by the POD (${fmt(rec.detention?.billedAmount ?? 0)} — legitimate)`
          : "Clean bill — math and terms all match";

  const fails = rec.checks.filter((c) => c.status === "fail" || c.status === "needs_review");

  const blocks: object[] = [
    {
      type: "header",
      text: { type: "plain_text", text: `${VERDICT_EMOJI[rec.verdict]} ${rec.loadId} · ${rec.verdict.replace("_", " ")}`, emoji: true },
    },
    {
      type: "section",
      text: { type: "mrkdwn", text: `*${headline}*\n${rec.carrierName ?? "—"} · Invoice ${rec.invoiceNumber} · billed ${fmt(rec.billedTotal)}` },
    },
  ];

  if (fails.length) {
    blocks.push({
      type: "section",
      text: { type: "mrkdwn", text: fails.map((c) => `• ${c.detail}`).join("\n") },
    });
  }

  if (rec.detention && rec.detention.waitHours != null) {
    const d = rec.detention;
    blocks.push({
      type: "section",
      text: {
        type: "mrkdwn",
        text: `*Detention math:* wait ${d.waitHours}h − ${d.freeHours} free = ${d.allowedHours}h × ${fmt(d.ratePerHour ?? 0)} = *${fmt(d.allowedAmount)} allowed* vs ${fmt(d.billedAmount)} billed`,
      },
    });
  }

  if (rec.verdict === "FAKE_FEE" && rec.draft) {
    const sent = rec.approval?.status === "sent";
    blocks.push(
      {
        type: "section",
        text: { type: "mrkdwn", text: sent ? `✅ *Dispute sent* to ${rec.approval?.sentTo}${rec.approval?.simulated ? " (simulated in preview)" : ""}` : `Draft ready: _${rec.draft.subject}_` },
      },
      {
        type: "actions",
        block_id: `approve_${rec.id}`,
        elements: [
          sent
            ? { type: "button", text: { type: "plain_text", text: "✅ Sent", emoji: true }, action_id: `approve_dispute:${rec.id}`, value: rec.id, style: "primary", confirm: undefined }
            : {
                type: "button",
                text: { type: "plain_text", text: "Approve & send dispute", emoji: true },
                action_id: `approve_dispute:${rec.id}`,
                value: rec.id,
                style: "primary",
                confirm: {
                  title: { type: "plain_text", text: "Send this dispute?" },
                  text: { type: "mrkdwn", text: `Send the proof-backed reply to ${rec.emailFrom}?` },
                  confirm: { type: "plain_text", text: "Send" },
                  deny: { type: "plain_text", text: "Cancel" },
                },
              },
        ],
      }
    );
  }

  const evidenceUrl = `${process.env.APP_URL ?? ""}/dashboard/loads/${rec.id}`;
  blocks.push({
    type: "context",
    elements: [{ type: "mrkdwn", text: `audit \`${rec.id}\` · <${evidenceUrl}|Evidence & full audit>` }],
  });

  return blocks;
}
