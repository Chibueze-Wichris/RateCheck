import Link from "next/link";
import { notFound } from "next/navigation";
import { ensureSeeded, getServices } from "@/lib/config";
import { getCurrentUser } from "@/lib/auth";
import { fmt } from "@/lib/audit/engine";
import type { AuditRecord, CheckStatus } from "@/lib/contracts";
import { CopyButton } from "./CopyButton";
import { RecordActions } from "./RecordActions";
import "../../dashboard.css";

export const dynamic = "force-dynamic";

const CHIP: Record<CheckStatus, string> = {
  pass: "pass",
  fail: "fail",
  warn: "warn",
  needs_review: "needs_review",
  skipped: "skipped",
};

export default async function LoadDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await ensureSeeded(); // cold serverless instance → seed before the lookup
  const user = await getCurrentUser();
  if (!user) notFound(); // live + signed out: nothing is visible (mock always has the demo user)
  // Scoped lookup: another signed-in user's audit reads as "not found".
  const record: AuditRecord | null = await getServices().store.get(id, user.id);
  if (!record) notFound();

  const { bill, rateCon, pod } = record.evidence;
  const d = record.detention;

  const headline =
    record.verdict === "FAKE_FEE"
      ? `Dispute ${fmt(record.disputedAmount)} — this bill doesn't match the deal.`
      : record.verdict === "NEEDS_HUMAN"
        ? "This bill needs a human — evidence is missing."
        : record.verdict === "LEGIT_FEE"
          ? "Detention confirmed by the POD — this one is legitimate."
          : "Clean bill — math and terms all match. Pay as agreed.";

  return (
    <main className="page">
      <Link href="/dashboard" style={{ fontSize: 14 }}>
        ← Back to dashboard
      </Link>

      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 12,
          margin: "14px 0 18px",
        }}
      >
        <div>
          <h1 style={{ margin: 0 }}>
            {record.loadId}{" "}
            <span className={`chip chip-${record.verdict}`}>{record.verdict.replace("_", " ")}</span>
          </h1>
          <p className="subtitle" style={{ margin: "6px 0 0" }}>
            {record.carrierName} · Invoice {record.invoiceNumber} · from {record.emailFrom} · received{" "}
            {new Date(record.receivedAt).toLocaleString()}
          </p>
        </div>
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "flex-end",
            gap: 8,
            fontSize: 14,
            color: "var(--muted)",
          }}
        >
          <span>audited {new Date(record.auditedAt).toLocaleTimeString()}</span>
          <RecordActions
            id={record.id}
            loadId={record.loadId}
            invoiceNumber={record.invoiceNumber}
            carrierName={record.carrierName}
            billedTotal={record.billedTotal}
            disputedAmount={record.disputedAmount}
            verdict={record.verdict}
          />
        </div>
      </div>

      <div className={`banner banner-${record.verdict}`}>{headline}</div>

      <div className="docs">
        {/* BILL */}
        <div className="card" style={{ margin: 0 }}>
          <h3>1 · Carrier bill</h3>
          <div className="kv">
            <span className="k">Invoice</span>
            <span className="v">{bill.invoiceNumber}</span>
          </div>
          <div className="kv">
            <span className="k">Date</span>
            <span className="v">{bill.invoiceDate}</span>
          </div>
          <table style={{ marginTop: 8 }}>
            <thead>
              <tr>
                <th>Line item</th>
                <th className="num">Amount</th>
              </tr>
            </thead>
            <tbody>
              {bill.lineItems.map((li, i) => (
                <tr key={i}>
                  <td>
                    <strong>{li.code}</strong>
                    <div style={{ fontSize: 12.5, color: "var(--muted)" }}>{li.description}</div>
                  </td>
                  <td className="num">{fmt(li.amount)}</td>
                </tr>
              ))}
              <tr>
                <td>
                  <strong>Total</strong>
                </td>
                <td className="num">
                  <strong>{fmt(bill.total)}</strong>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* RATECON */}
        <div className="card" style={{ margin: 0 }}>
          <h3>2 · Signed RateCon</h3>
          {rateCon ? (
            <>
              <div className="kv">
                <span className="k">Linehaul</span>
                <span className="v">{fmt(rateCon.linehaul)}</span>
              </div>
              <div className="kv">
                <span className="k">Fuel surcharge</span>
                <span className="v">{rateCon.fuel != null ? fmt(rateCon.fuel) : "not agreed"}</span>
              </div>
              <div className="kv">
                <span className="k">Free time</span>
                <span className="v">{rateCon.freeHours} hours</span>
              </div>
              <div className="kv">
                <span className="k">Detention rate</span>
                <span className="v">
                  {rateCon.detentionRatePerHour != null ? `${fmt(rateCon.detentionRatePerHour)} / hour` : "not agreed"}
                </span>
              </div>
              {rateCon.accessorials.map((a) => (
                <div className="kv" key={a.code}>
                  <span className="k">{a.code}</span>
                  <span className="v">{a.amount != null ? fmt(a.amount) : "actual cost"}</span>
                </div>
              ))}
              <div className="kv">
                <span className="k">Signed</span>
                <span className="v">{rateCon.signedAt ?? "—"}</span>
              </div>
            </>
          ) : (
            <p style={{ color: "var(--red)", fontWeight: 600 }}>No RateCon found for this load.</p>
          )}
        </div>

        {/* POD */}
        <div className="card" style={{ margin: 0 }}>
          <h3>3 · Proof of Delivery</h3>
          {pod ? (
            <>
              <div className="kv">
                <span className="k">Delivery date</span>
                <span className="v">{pod.deliveryDate}</span>
              </div>
              <div className="kv">
                <span className="k">Arrival at dock</span>
                <span className="v">{pod.arrival ? new Date(pod.arrival).toLocaleString() : "not recorded"}</span>
              </div>
              <div className="kv">
                <span className="k">Departure</span>
                <span className="v">{pod.departure ? new Date(pod.departure).toLocaleString() : "not recorded"}</span>
              </div>
              <div className="kv">
                <span className="k">Signed by</span>
                <span className="v">{pod.signedBy ?? "—"}</span>
              </div>
              {pod.notes && (
                <div className="kv">
                  <span className="k">Notes</span>
                  <span className="v" style={{ fontWeight: 400, maxWidth: 200 }}>
                    {pod.notes}
                  </span>
                </div>
              )}
            </>
          ) : (
            <p style={{ color: "var(--muted)" }}>No POD on file.</p>
          )}
        </div>
      </div>

      {/* DETENTION MATH */}
      {d && (
        <div className="card">
          <h3>Detention math · how we got there</h3>
          <div className="math-row">
            <span>POD arrival → departure (wait)</span>
            <span className="amt">{d.waitHours != null ? `${d.waitHours} h` : "timestamps missing"}</span>
          </div>
          <div className="math-row">
            <span>Less free time (per RateCon)</span>
            <span className="amt">− {d.freeHours} h</span>
          </div>
          <div className="math-row">
            <span>Billable hours allowed (rounded up)</span>
            <span className="amt">{d.allowedHours ?? "—"} h</span>
          </div>
          <div className="math-row">
            <span>Agreed rate</span>
            <span className="amt">{d.ratePerHour != null ? `${fmt(d.ratePerHour)} / h` : "no rate agreed"}</span>
          </div>
          <div className="math-row">
            <span>Allowed by the deal</span>
            <span className="amt amt-green">{fmt(d.allowedAmount)}</span>
          </div>
          <div className="math-row">
            <span>Billed by the carrier</span>
            <span className="amt">{fmt(d.billedAmount)}</span>
          </div>
          <div className="math-row total">
            <span>Disputed</span>
            <span className={`amt ${d.disputedAmount > 0 ? "amt-red" : "amt-green"}`}>{fmt(d.disputedAmount)}</span>
          </div>
        </div>
      )}

      {/* CHECKS */}
      <div className="card">
        <h3>Audit checks</h3>
        {record.checks.map((c) => (
          <div className="check" key={c.id}>
            <span className={`chip chip-${CHIP[c.status]}`}>{c.status.replace("_", " ")}</span>
            <div>
              <div className="label">{c.label}</div>
              <div className="detail">
                {c.detail}
                {typeof c.disputedAmount === "number" && c.disputedAmount > 0 && (
                  <strong style={{ color: "var(--red)" }}> → {fmt(c.disputedAmount)} disputed</strong>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* DRAFT REPLY */}
      {record.draft && (
        <div className="card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
            <h3 style={{ margin: 0 }}>Dispute draft · ready for your approval</h3>
            <div style={{ display: "flex", gap: 8 }}>
              <CopyButton text={`${record.draft.subject}\n\n${record.draft.body}`} label="Copy reply" />
            </div>
          </div>
          <p style={{ fontWeight: 700, margin: "14px 0 8px" }}>Subject: {record.draft.subject}</p>
          <div className="draft-body">{record.draft.body}</div>
          <p style={{ fontSize: 13, color: "var(--muted)", marginBottom: 0 }}>
            RateCheck never sends this for you — it waits for your approval, always.
          </p>
        </div>
      )}

      {/* SLACK PREVIEW */}
      {record.slackPayload && (
        <div className="card">
          <h3>Slack alert · posted to #ratecheck in live mode</h3>
          <pre className="block">{record.slackPayload.text}</pre>
        </div>
      )}
    </main>
  );
}
