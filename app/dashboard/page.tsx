import Link from "next/link";
import { ensureSeeded, getServices } from "@/lib/config";
import { getCurrentUser } from "@/lib/auth";
import { RunAuditButton } from "./RunAuditButton";
import { AddBillButton } from "./AddBillButton";
import "./dashboard.css";

export const dynamic = "force-dynamic";

const money = (n: number) =>
  `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const timeShort = (iso: string) => {
  const d = new Date(iso);
  return isNaN(d.getTime()) ? iso : d.toLocaleString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
};

export default async function Dashboard() {
  await ensureSeeded();
  const user = await getCurrentUser();
  // Per-user visibility: signed-in users (Google / email-password /
  // magic link — all the same user.id) see only their own audits plus
  // unowned system audits. Signed-out visitors in live mode see none.
  const records = user ? await getServices().store.all(user.id) : [];

  const totalDisputed = records.reduce((a, r) => a + r.disputedAmount, 0);
  const flagged = records.filter((r) => r.verdict === "FAKE_FEE").length;
  const needsHuman = records.filter((r) => r.verdict === "NEEDS_HUMAN").length;
  const alerts = records.filter((r) => r.slackPayload);

  return (
    <main className="rc-dash">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", flexWrap: "wrap", gap: 14 }}>
        <div>
          <h1>RateCheck dashboard</h1>
          <p className="subtitle">
            Every bill in the inbox, audited against the signed deal and the delivery slip.
          </p>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 8, alignItems: "flex-end" }}>
          <span className="user-chip" style={{ color: "var(--rc-ink-soft)" }}>
            {user ? `signed in · ${user.email}` : <a href="/login">sign in</a>}
          </span>
          <RunAuditButton />
        </div>
      </div>

      <AddBillButton />

      <div className="stats">
        <div className="stat">
          <div className="label">Loads audited</div>
          <div className="value">{records.length}</div>
        </div>
        <div className="stat">
          <div className="label">Money disputed</div>
          <div className={`value ${totalDisputed > 0 ? "red" : "green"}`}>{money(totalDisputed)}</div>
        </div>
        <div className="stat">
          <div className="label">Fake fees caught</div>
          <div className={`value ${flagged > 0 ? "red" : ""}`}>{flagged}</div>
        </div>
        <div className="stat">
          <div className="label">Needs a human</div>
          <div className={`value ${needsHuman > 0 ? "" : "green"}`}>{needsHuman}</div>
        </div>
      </div>

      <div className="card">
        <h3>Carrier bills</h3>
        {records.length === 0 ? (
          <p style={{ color: "var(--rc-ink-soft)" }}>No bills yet. Hit “Run inbox audit” to process the mailbox.</p>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table>
              <thead>
                <tr>
                  <th>Load</th>
                  <th>Carrier</th>
                  <th>Invoice</th>
                  <th className="num">Billed</th>
                  <th className="num">Disputed</th>
                  <th>Verdict</th>
                  <th>Received</th>
                </tr>
              </thead>
              <tbody>
                {records.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <Link href={`/dashboard/loads/${r.id}`}>{r.loadId}</Link>
                    </td>
                    <td>{r.carrierName ?? <span className="rc-muted">not named</span>}</td>
                    <td>{r.invoiceNumber}</td>
                    <td className="num">{money(r.billedTotal)}</td>
                    <td className={`num ${r.disputedAmount > 0 ? "amt-red" : ""}`}>
                      {r.disputedAmount > 0 ? money(r.disputedAmount) : <span className="rc-muted">$0.00</span>}
                    </td>
                    <td>
                      <span className={`chip chip-${r.verdict}`}>{r.verdict.replace("_", " ")}</span>
                    </td>
                    <td style={{ color: "var(--rc-ink-soft)", fontSize: 13.5 }}>{timeShort(r.receivedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="card">
        <h3>Alert inbox · Slack webhook preview</h3>
        {alerts.length === 0 ? (
          <p style={{ color: "var(--rc-ink-soft)" }}>
            Nothing to dispute yet. Clean bills stay quiet, by design.
          </p>
        ) : (
          alerts.map((r) => (
            <div className="alert-item" key={r.id}>
              <div className="meta">
                {r.loadId} · Invoice {r.invoiceNumber} · {r.carrierName} · {timeShort(r.auditedAt)}
              </div>
              <Link href={`/dashboard/loads/${r.id}`} style={{ fontWeight: 700 }}>
                Open evidence &amp; draft reply →
              </Link>
              <pre>{r.slackPayload!.text}</pre>
            </div>
          ))
        )}
      </div>
    </main>
  );
}
