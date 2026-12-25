import type { AuditRecord } from "@/lib/contracts";
import { isMock } from "@/lib/config";
import type { Services } from "@/lib/services";

/**
 * One-click dispute approval — the button on the verdict card in #ratecheck.
 *
 * - Only FAKE_FEE records with a draft can be approved.
 * - Idempotent: approving twice returns the already-sent record.
 * - Preview (mock): the Gmail send is simulated and flagged as such.
 * - Live: the dispute email is actually sent via the Gmail API.
 */
export async function approveDispute(
  deps: Services,
  recordId: string,
  /**
   * Signed-in web user approving from the #ratecheck page: scoped, so
   * another user's dispute 404s. Omit only for the signature-verified
   * Slack interaction endpoint (trusted channel action, no web session).
   */
  ownerUserId?: string
): Promise<AuditRecord> {
  const rec = await deps.store.get(recordId, ownerUserId);
  if (!rec) throw new ApprovalError(404, `No audit record ${recordId}`);
  if (rec.verdict !== "FAKE_FEE" || !rec.draft) {
    throw new ApprovalError(409, `Record ${recordId} is not an approvable dispute (verdict: ${rec.verdict})`);
  }
  if (rec.approval?.status === "sent") return rec; // idempotent retry

  let simulated = false;
  if (isMock()) {
    simulated = true; // preview has no Gmail credentials — simulate the send
  } else {
    const { sendDisputeEmail } = await import("@/lib/live/gmail");
    await sendDisputeEmail(rec);
  }

  rec.approval = {
    status: "sent",
    sentAt: new Date().toISOString(),
    sentTo: rec.emailFrom,
    simulated: simulated || undefined,
  };
  await deps.store.put(rec);
  return rec;
}

export class ApprovalError extends Error {
  constructor(
    public status: number,
    message: string
  ) {
    super(message);
  }
}
