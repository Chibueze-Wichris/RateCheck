import type { Bill, Check, DetentionMath, Pod, RateCon, VerdictKind } from "@/lib/contracts";

/* ── money / time helpers (pure) ───────────────────────────────────────── */

const money = (n: number) => Math.round(n * 100) / 100;
const hours = (ms: number) => Math.round((ms / 3_600_000) * 1e6) / 1e6;
/** billable hours round UP to the next whole hour (industry convention) */
const ceilHours = (h: number) => Math.ceil(Math.round(h * 1e6) / 1e6);

const item = (bill: Bill, code: string) => bill.lineItems.filter((i) => i.code === code);
const sum = (items: { amount: number }[]) => money(items.reduce((a, b) => a + b.amount, 0));

export interface AuditLoadResult {
  verdict: VerdictKind;
  checks: Check[];
  detention?: DetentionMath;
  disputedAmount: number;
  reasons: string[];
}

/**
 * The entire RateCheck audit decision, as a pure function:
 * Bill + RateCon + POD  →  verdict. No I/O, no LLM, no clock.
 *
 * Rules (US market defaults):
 *  1. Invoice arithmetic: line items must sum to the printed total.
 *  2. Linehaul must equal the signed RateCon.
 *  3. Fuel must equal the agreed fuel surcharge (none agreed → none allowed).
 *  4. Other accessorials must appear on the RateCon.
 *  5. Detention: POD arrival→departure wait, minus freeHours (default 2),
 *     rounded up to the hour × agreed rate. Billed > allowed → dispute.
 *     Detention billed but POD timestamps missing → NEEDS_HUMAN, never a guess.
 */
export function auditLoad(bill: Bill, rateCon: RateCon, pod: Pod | null): AuditLoadResult {
  const checks: Check[] = [];
  const reasons: string[] = [];
  let disputed = 0;
  let needsHuman = false;
  let detentionBilledAmount = 0;

  /* 1. invoice arithmetic */
  const itemsSum = sum(bill.lineItems);
  const arithDiff = money(bill.total - itemsSum);
  if (arithDiff > 0) {
    disputed = money(disputed + arithDiff);
    reasons.push(`Invoice arithmetic: items sum to ${itemsSum} but total prints ${bill.total}.`);
    checks.push({
      id: "invoice-math",
      label: "Invoice math (items = total)",
      status: "fail",
      detail: `Line items sum to ${fmt(itemsSum)}, printed total is ${fmt(bill.total)}.`,
      disputedAmount: arithDiff,
    });
  } else {
    checks.push({
      id: "invoice-math",
      label: "Invoice math (items = total)",
      status: "pass",
      detail: `All ${bill.lineItems.length} line items sum to ${fmt(bill.total)}.`,
    });
  }

  /* 2. linehaul vs RateCon */
  const billedLinehaul = sum(item(bill, "LINEHAUL"));
  const lhDiff = money(billedLinehaul - rateCon.linehaul);
  if (lhDiff > 0) {
    disputed = money(disputed + lhDiff);
    reasons.push(`Linehaul billed ${fmt(billedLinehaul)}, signed RateCon says ${fmt(rateCon.linehaul)}.`);
    checks.push({
      id: "linehaul",
      label: "Linehaul vs RateCon",
      status: "fail",
      detail: `Billed ${fmt(billedLinehaul)} vs agreed ${fmt(rateCon.linehaul)} — overcharge of ${fmt(lhDiff)}.`,
      disputedAmount: lhDiff,
    });
  } else if (lhDiff < 0) {
    checks.push({
      id: "linehaul",
      label: "Linehaul vs RateCon",
      status: "warn",
      detail: `Billed ${fmt(billedLinehaul)} is under the agreed ${fmt(rateCon.linehaul)} — carrier undercharged.`,
    });
  } else {
    checks.push({
      id: "linehaul",
      label: "Linehaul vs RateCon",
      status: "pass",
      detail: `${fmt(billedLinehaul)} matches the signed RateCon.`,
    });
  }

  /* 3. fuel */
  const billedFuel = sum(item(bill, "FUEL"));
  const agreedFuel = rateCon.fuel ?? 0;
  const fuelDiff = money(billedFuel - agreedFuel);
  if (fuelDiff > 0) {
    disputed = money(disputed + fuelDiff);
    reasons.push(
      agreedFuel === 0
        ? `Fuel surcharge of ${fmt(billedFuel)} billed, but none was agreed on the RateCon.`
        : `Fuel billed ${fmt(billedFuel)}, agreed ${fmt(agreedFuel)}.`
    );
    checks.push({
      id: "fuel",
      label: "Fuel surcharge vs RateCon",
      status: "fail",
      detail:
        agreedFuel === 0
          ? `${fmt(billedFuel)} billed but no fuel surcharge was agreed.`
          : `Billed ${fmt(billedFuel)} vs agreed ${fmt(agreedFuel)}.`,
      disputedAmount: fuelDiff,
    });
  } else if (fuelDiff < 0) {
    checks.push({
      id: "fuel",
      label: "Fuel surcharge vs RateCon",
      status: "warn",
      detail: `Billed ${fmt(billedFuel)} is below the agreed ${fmt(agreedFuel)}.`,
    });
  } else {
    checks.push({
      id: "fuel",
      label: "Fuel surcharge vs RateCon",
      status: billedFuel === 0 ? "skipped" : "pass",
      detail: billedFuel === 0 ? "No fuel line on this invoice." : `${fmt(billedFuel)} matches the RateCon.`,
    });
  }

  /* 4. other accessorials (detention handled separately) */
  const known = new Set(["LINEHAUL", "FUEL", "DETENTION"]);
  for (const li of bill.lineItems.filter((i) => !known.has(i.code))) {
    const agreed = rateCon.accessorials.find((a) => a.code === li.code);
    if (!agreed) {
      disputed = money(disputed + li.amount);
      reasons.push(`${li.code} of ${fmt(li.amount)} is not on the signed RateCon.`);
      checks.push({
        id: `acc-${li.code}`,
        label: `${li.code} vs RateCon`,
        status: "fail",
        detail: `${fmt(li.amount)} billed but not agreed on the RateCon.`,
        disputedAmount: li.amount,
      });
    } else if (agreed.amount != null && li.amount > agreed.amount) {
      const d = money(li.amount - agreed.amount);
      disputed = money(disputed + d);
      reasons.push(`${li.code} billed ${fmt(li.amount)}, agreed ${fmt(agreed.amount)}.`);
      checks.push({
        id: `acc-${li.code}`,
        label: `${li.code} vs RateCon`,
        status: "fail",
        detail: `Billed ${fmt(li.amount)} vs agreed ${fmt(agreed.amount)}.`,
        disputedAmount: d,
      });
    } else {
      checks.push({
        id: `acc-${li.code}`,
        label: `${li.code} vs RateCon`,
        status: "pass",
        detail: agreed.amount == null ? "Agreed as actual-cost." : `${fmt(li.amount)} matches RateCon.`,
      });
    }
  }

  /* 5. detention — the Surprise-Fee Catcher */
  const detentionItems = item(bill, "DETENTION");
  const billedDetention = sum(detentionItems);
  detentionBilledAmount = billedDetention;
  const freeHours = rateCon.freeHours;
  const rate = rateCon.detentionRatePerHour;
  let detention: DetentionMath | undefined;

  if (billedDetention > 0) {
    const arrival = pod?.arrival ?? null;
    const departure = pod?.departure ?? null;

    if (!pod || !arrival || !departure) {
      needsHuman = true;
      detention = {
        arrival,
        departure,
        waitHours: null,
        freeHours,
        allowedHours: null,
        billedHours: billedDetention > 0 ? billedDetention / (rate ?? 1) : null,
        ratePerHour: rate,
        allowedAmount: 0,
        billedAmount: billedDetention,
        disputedAmount: billedDetention,
      };
      checks.push({
        id: "detention",
        label: "Detention vs POD waiting time",
        status: "needs_review",
        detail: `Detention of ${fmt(billedDetention)} billed, but the POD has no arrival/departure timestamps to prove the wait.`,
        disputedAmount: billedDetention,
      });
      reasons.push("Detention billed without provable POD timestamps.");
    } else if (rate == null) {
      disputed = money(disputed + billedDetention);
      detention = {
        arrival,
        departure,
        waitHours: null,
        freeHours,
        allowedHours: 0,
        billedHours: null,
        ratePerHour: null,
        allowedAmount: 0,
        billedAmount: billedDetention,
        disputedAmount: billedDetention,
      };
      reasons.push(`Detention of ${fmt(billedDetention)} billed, but no detention rate was agreed on the RateCon.`);
      checks.push({
        id: "detention",
        label: "Detention vs POD waiting time",
        status: "fail",
        detail: `No detention terms on the signed RateCon — charge unsupported in full.`,
        disputedAmount: billedDetention,
      });
    } else {
      const waitH = hours(new Date(departure).getTime() - new Date(arrival).getTime());
      const rawBillable = Math.max(0, waitH - freeHours);
      const allowedHours = ceilHours(rawBillable);
      const allowedAmount = money(allowedHours * rate);
      const billedHours = rate > 0 ? billedDetention / rate : null;
      const detDisputed = money(Math.max(0, billedDetention - allowedAmount));
      detention = {
        arrival,
        departure,
        waitHours: waitH,
        freeHours,
        allowedHours,
        billedHours,
        ratePerHour: rate,
        allowedAmount,
        billedAmount: billedDetention,
        disputedAmount: detDisputed,
      };

      if (detDisputed > 0) {
        disputed = money(disputed + detDisputed);
        reasons.push(
          allowedHours === 0
            ? `POD shows a ${waitH}h wait — inside the ${freeHours} free hours, so ${fmt(billedDetention)} of detention is unsupported.`
            : `POD proves ${allowedHours} billable hour(s) at ${fmt(rate)}/h = ${fmt(allowedAmount)}, but ${fmt(billedDetention)} was billed.`
        );
        checks.push({
          id: "detention",
          label: "Detention vs POD waiting time",
          status: "fail",
          detail:
            allowedHours === 0
              ? `Wait of ${waitH}h ≤ ${freeHours} free hours — no detention is owed.`
              : `Allowed ${fmt(allowedAmount)} (${allowedHours}h × ${fmt(rate)}), billed ${fmt(billedDetention)} — ${fmt(detDisputed)} unsupported.`,
          disputedAmount: detDisputed,
        });
      } else {
        checks.push({
          id: "detention",
          label: "Detention vs POD waiting time",
          status: "pass",
          detail: `POD proves ${waitH}h wait → ${allowedHours} billable hour(s) × ${fmt(rate)} = ${fmt(allowedAmount)}; billed ${fmt(billedDetention)}. Legitimate.`,
        });
      }
    }
  } else {
    checks.push({
      id: "detention",
      label: "Detention vs POD waiting time",
      status: "skipped",
      detail: "No detention billed on this invoice.",
    });
  }

  /* verdict */
  let verdict: VerdictKind;
  if (needsHuman) verdict = "NEEDS_HUMAN";
  else if (disputed > 0) verdict = "FAKE_FEE";
  else if (detentionBilledAmount > 0) verdict = "LEGIT_FEE";
  else verdict = "CLEAN";

  return { verdict, checks, detention, disputedAmount: money(disputed), reasons };
}

/* ── output builders (pure) ────────────────────────────────────────────── */

export function fmt(n: number) {
  return `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function buildDraft(
  bill: Bill,
  rateCon: RateCon,
  result: AuditLoadResult,
  brokerName = "Accounts Payable"
) {
  const lines = result.checks
    .filter((c) => c.status === "fail")
    .map((c) => `  • ${c.label}: ${c.detail}`)
    .join("\n");
  const payable = money(bill.total - result.disputedAmount);
  const d = result.detention;

  const detentionSection =
    d && d.billedAmount > 0 && d.waitHours != null
      ? `\nDetention review (POD timestamps):
  • Arrival: ${d.arrival}
  • Departure: ${d.departure}
  • Wait: ${d.waitHours}h − ${d.freeHours} free hours = ${d.allowedHours} billable hour(s)
  • Allowed: ${d.allowedHours}h × ${fmt(d.ratePerHour ?? 0)} = ${fmt(d.allowedAmount)}
  • Billed: ${fmt(d.billedAmount)}
`
      : "";

  const body = `Hi ${bill.carrierName ?? "there"} team,

Thank you for invoice ${bill.invoiceNumber} for load ${bill.loadId}.

We've reviewed it against the signed RateCon and the proof of delivery. The following items don't match the agreed terms:

${lines}
${detentionSection}
Under the signed agreement we will pay ${fmt(payable)}. The remaining ${fmt(result.disputedAmount)} is disputed pending your response. If you have additional timestamp evidence (gate/check-in logs), please send it and we'll gladly re-review.

Best regards,
${brokerName}
${bill.loadId} · Invoice ${bill.invoiceNumber}`;

  return {
    subject: `Dispute: Invoice ${bill.invoiceNumber} — ${fmt(result.disputedAmount)} unsupported (Load ${bill.loadId})`,
    body,
  };
}

export function buildSlackPayload(bill: Bill, result: AuditLoadResult, loadId: string): { text: string } {
  const emoji = result.verdict === "FAKE_FEE" ? "🚨" : result.verdict === "NEEDS_HUMAN" ? "👀" : "✅";
  const headline =
    result.verdict === "FAKE_FEE"
      ? `Surprise fee caught — dispute ${fmt(result.disputedAmount)}`
      : result.verdict === "NEEDS_HUMAN"
        ? "Detention billed but POD timestamps missing — needs a human"
        : "Legitimate charge confirmed";
  return {
    text: `${emoji} *RateCheck* · ${headline}
*Load:* ${loadId}  ·  *Invoice:* ${bill.invoiceNumber}
*Carrier:* ${bill.carrierName ?? "—"}  ·  *Billed total:* ${fmt(bill.total)}
${result.reasons.map((r) => `• ${r}`).join("\n")}`,
  };
}
