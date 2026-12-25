import type { AuditRecord, Envelope } from "@/lib/contracts";
import { auditLoad, buildDraft, buildSlackPayload } from "@/lib/audit/engine";
import { isMock } from "@/lib/config";
import type { Services } from "@/lib/services";

/**
 * Stable 8-hex suffix (FNV-1a over the messageId) so the same bill gets the
 * same record id in every serverless instance and every re-seed. Random ids
 * broke cross-instance lookups on Vercel (approve/detail 404s).
 */
export function shortHash(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}

/** Slack-style timestamp for mock thread replies: "1766234567.000123" */
export function mockThreadTs() {
  return `${Math.floor(Date.now() / 1000)}.${String(Math.floor(Math.random() * 1_000_000)).padStart(6, "0")}`;
}

/**
 * The RateCheck pipeline — four deterministic steps, no agent loop:
 *   read mail → extract (LLM or fixture) → compare (pure math) → alert + draft.
 *
 * `processEnvelope` is a pure-ish orchestration over injected services, so the
 * mock mailbox (fixtures) and the live Gmail mailbox take the identical path.
 */
export async function processEnvelope(
  env: Envelope,
  deps: Services,
  /** Signed-in user who triggered this audit; omitted = system audit. */
  ownerUserId?: string
): Promise<AuditRecord> {
  const att = env.attachments.find((a) => a.filename.includes("bill")) ?? env.attachments[0];
  const bill = await deps.reader.readBill(att);

  const rateCon = await deps.docStore.getRateCon(bill.loadId);
  const pod = await deps.docStore.getPod(bill.loadId);

  const auditedAt = new Date().toISOString();
  const id = `audit-${bill.loadId}-${shortHash(env.messageId)}`;

  if (!rateCon) {
    // No signed deal found — never guess, hand it to a human.
    const record: AuditRecord = {
      id,
      ...(ownerUserId ? { userId: ownerUserId } : {}),
      loadId: bill.loadId,
      invoiceNumber: bill.invoiceNumber,
      carrierName: bill.carrierName,
      messageId: env.messageId,
      emailFrom: env.from,
      emailSubject: env.subject,
      receivedAt: env.receivedAt,
      verdict: "NEEDS_HUMAN",
      billedTotal: bill.total,
      disputedAmount: 0,
      checks: [
        {
          id: "ratecon",
          label: "Signed RateCon found",
          status: "needs_review",
          detail: `No RateCon on file for load ${bill.loadId} — cannot audit without the signed deal.`,
          disputedAmount: 0,
        },
      ],
      draft: null,
      slackPayload: {
        text: `👀 *RateCheck* · Invoice ${bill.invoiceNumber} arrived but no RateCon matched load ${bill.loadId} — needs a human.`,
      },
      evidence: { bill, rateCon: null, pod },
      auditedAt,
    };
    await deps.store.put(record);
    await deps.notifier.send(record.slackPayload!, record);
    return record;
  }

  const result = auditLoad(bill, rateCon, pod);

  const draft =
    result.verdict === "FAKE_FEE"
      ? buildDraft(bill, rateCon, result)
      : null;

  const slackPayload =
    result.verdict === "FAKE_FEE" || result.verdict === "NEEDS_HUMAN"
      ? buildSlackPayload(bill, result, bill.loadId)
      : null;

  const record: AuditRecord = {
    id,
    ...(ownerUserId ? { userId: ownerUserId } : {}),
    loadId: bill.loadId,
    invoiceNumber: bill.invoiceNumber,
    carrierName: bill.carrierName,
    messageId: env.messageId,
    emailFrom: env.from,
    emailSubject: env.subject,
    receivedAt: env.receivedAt,
    verdict: result.verdict,
    billedTotal: bill.total,
    disputedAmount: result.disputedAmount,
    checks: result.checks,
    detention: result.detention,
    draft,
    slackPayload,
    thread: isMock()
      ? { channel: "#ratecheck", ts: mockThreadTs(), postedAt: auditedAt }
      : undefined,
    approval:
      result.verdict === "FAKE_FEE" && draft ? { status: "pending" as const } : undefined,
    evidence: { bill, rateCon, pod },
    auditedAt,
  };

  await deps.store.put(record);
  if (slackPayload) await deps.notifier.send(slackPayload, record);
  return record;
}

/** Poll the mailbox once. Idempotent: already-processed message IDs are skipped. */
export async function runInbox(
  deps: Services,
  /** Signed-in user running the audit; omitted (scheduler) = system-owned. */
  ownerUserId?: string
): Promise<{ processed: AuditRecord[]; skipped: number }> {
  const envelopes = await deps.mailbox.listUnprocessed();
  const processed: AuditRecord[] = [];
  let skipped = 0;
  for (const env of envelopes) {
    if (await deps.store.isProcessed(env.messageId)) {
      await deps.mailbox.markProcessed(env.messageId);
      skipped++;
      continue;
    }
    processed.push(await processEnvelope(env, deps, ownerUserId));
    await deps.mailbox.markProcessed(env.messageId);
  }
  return { processed, skipped };
}
