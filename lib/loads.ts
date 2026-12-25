/**
 * CRUD core for audit records (Create / Update / Delete; Read lives in the
 * pages and GET route). Pure orchestration over the injected Services, so the
 * mock memory store and the live Supabase store take the identical path.
 *
 * Create runs the SAME rules engine as the inbox pipeline: the RateCon/POD
 * for the load come from the doc store (fixtures in mock, Sheets in live),
 * so a manually added bill is audited honestly — no signed deal on file
 * means NEEDS_HUMAN, never a guess.
 */
import type { AuditRecord, Bill, VerdictKind } from "@/lib/contracts";
import type { Services } from "@/lib/services";
import { auditLoad, buildDraft, buildSlackPayload } from "@/lib/audit/engine";
import { isMock } from "@/lib/config";
import { mockThreadTs, shortHash } from "@/lib/pipeline";

export class LoadError extends Error {
  constructor(
    public status: number,
    message: string
  ) {
    super(message);
  }
}

const VERDICTS: VerdictKind[] = ["CLEAN", "LEGIT_FEE", "FAKE_FEE", "NEEDS_HUMAN"];

const str = (v: unknown): string => (typeof v === "string" ? v.trim() : "");

/** C: audit a hand-entered bill and store the record, owned by `ownerUserId`. */
export async function createLoad(
  services: Services,
  input: unknown,
  ownerUserId?: string
): Promise<AuditRecord> {
  const body = (input ?? {}) as Record<string, unknown>;
  const loadId = str(body.loadId);
  const invoiceNumber = str(body.invoiceNumber);
  const billedTotal = Number(body.billedTotal);

  if (!loadId) throw new LoadError(400, "loadId required");
  if (!invoiceNumber) throw new LoadError(400, "invoiceNumber required");
  if (!Number.isFinite(billedTotal) || billedTotal <= 0) {
    throw new LoadError(400, "billedTotal must be a positive number");
  }
  const carrierName = str(body.carrierName) || undefined;

  const bill: Bill = {
    invoiceNumber,
    invoiceDate: new Date().toISOString().slice(0, 10),
    loadId,
    carrierName,
    lineItems: [{ code: "LINEHAUL", description: "Manual entry by operator", amount: billedTotal }],
    total: billedTotal,
  };

  const rateCon = await services.docStore.getRateCon(loadId);
  const pod = await services.docStore.getPod(loadId);
  const auditedAt = new Date().toISOString();
  const messageId = `manual-${loadId}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const id = `audit-${loadId}-${shortHash(messageId)}`;
  const thread = isMock()
    ? { channel: "#ratecheck", ts: mockThreadTs(), postedAt: auditedAt }
    : undefined;

  let record: AuditRecord;

  if (!rateCon) {
    record = {
      id,
      ...(ownerUserId ? { userId: ownerUserId } : {}),
      loadId,
      invoiceNumber,
      carrierName,
      messageId,
      emailFrom: str(body.emailFrom) || "manual@ratecheck.local",
      emailSubject: `Invoice ${invoiceNumber} · Load ${loadId} (manual entry)`,
      receivedAt: auditedAt,
      verdict: "NEEDS_HUMAN",
      billedTotal,
      disputedAmount: 0,
      checks: [
        {
          id: "ratecon",
          label: "Signed RateCon found",
          status: "needs_review",
          detail: `No RateCon on file for load ${loadId} — cannot audit without the signed deal.`,
          disputedAmount: 0,
        },
      ],
      draft: null,
      slackPayload: {
        text: `👀 *RateCheck* · Invoice ${invoiceNumber} arrived but no RateCon matched load ${loadId} — needs a human.`,
      },
      thread,
      evidence: { bill, rateCon: null, pod },
      auditedAt,
    };
  } else {
    const result = auditLoad(bill, rateCon, pod);
    const draft = result.verdict === "FAKE_FEE" ? buildDraft(bill, rateCon, result) : null;
    const slackPayload =
      result.verdict === "FAKE_FEE" || result.verdict === "NEEDS_HUMAN"
        ? buildSlackPayload(bill, result, loadId)
        : null;

    record = {
      id,
      ...(ownerUserId ? { userId: ownerUserId } : {}),
      loadId,
      invoiceNumber,
      carrierName,
      messageId,
      emailFrom: str(body.emailFrom) || "manual@ratecheck.local",
      emailSubject: `Invoice ${invoiceNumber} · Load ${loadId} (manual entry)`,
      receivedAt: auditedAt,
      verdict: result.verdict,
      billedTotal,
      disputedAmount: result.disputedAmount,
      checks: result.checks,
      detention: result.detention,
      draft,
      slackPayload,
      thread,
      approval: result.verdict === "FAKE_FEE" && draft ? { status: "pending" as const } : undefined,
      evidence: { bill, rateCon, pod },
      auditedAt,
    };
  }

  await services.store.put(record);
  if (record.slackPayload) await services.notifier.send(record.slackPayload, record);
  return record;
}

/** U: operator override of the editable fields. Scoped: another user's record 404s. */
export async function updateLoad(
  services: Services,
  id: string,
  input: unknown,
  ownerUserId?: string
): Promise<AuditRecord> {
  const rec = await services.store.get(id, ownerUserId);
  if (!rec) throw new LoadError(404, `No audit record ${id}`);

  const body = (input ?? {}) as Record<string, unknown>;
  let changed = false;

  if ("carrierName" in body) {
    rec.carrierName = str(body.carrierName) || undefined;
    changed = true;
  }
  if ("invoiceNumber" in body) {
    const v = str(body.invoiceNumber);
    if (!v) throw new LoadError(400, "invoiceNumber cannot be empty");
    rec.invoiceNumber = v;
    rec.evidence.bill.invoiceNumber = v;
    changed = true;
  }
  if ("billedTotal" in body) {
    const v = Number(body.billedTotal);
    if (!Number.isFinite(v) || v <= 0) throw new LoadError(400, "billedTotal must be a positive number");
    rec.billedTotal = v;
    rec.evidence.bill.total = v;
    // keep a single-linehaul manual bill coherent with its new total
    const items = rec.evidence.bill.lineItems;
    if (items.length === 1 && items[0].code === "LINEHAUL") items[0].amount = v;
    changed = true;
  }
  if ("disputedAmount" in body) {
    const v = Number(body.disputedAmount);
    if (!Number.isFinite(v) || v < 0) throw new LoadError(400, "disputedAmount must be zero or more");
    rec.disputedAmount = v;
    changed = true;
  }
  if ("verdict" in body) {
    const v = str(body.verdict).toUpperCase() as VerdictKind;
    if (!VERDICTS.includes(v)) {
      throw new LoadError(400, `verdict must be one of ${VERDICTS.join(", ")}`);
    }
    rec.verdict = v;
    changed = true;
  }

  if (!changed) {
    throw new LoadError(
      400,
      "no valid fields to update (carrierName, invoiceNumber, billedTotal, disputedAmount, verdict)"
    );
  }

  await services.store.put(rec);
  return rec;
}

/** D: remove one record. Scoped: another user's record deletes nothing (404). */
export async function deleteLoad(
  services: Services,
  id: string,
  ownerUserId?: string
): Promise<void> {
  const ok = await services.store.delete(id, ownerUserId);
  if (!ok) throw new LoadError(404, `No audit record ${id}`);
}
