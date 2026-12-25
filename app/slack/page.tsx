import Link from "next/link";
import { ensureSeeded, getServices, isMock } from "@/lib/config";
import { getCurrentUser } from "@/lib/auth";
import { fmt } from "@/lib/audit/engine";
import type { AuditRecord } from "@/lib/contracts";
import { ApproveButton } from "./ApproveButton";
import "./slack.css";

export const dynamic = "force-dynamic";

const timeOf = (iso: string) => {
  const d = new Date(iso);
  return isNaN(d.getTime()) ? iso : d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
};

function verdictLine(r: AuditRecord): { emoji: string; text: string } {
  switch (r.verdict) {
    case "FAKE_FEE":
      return { emoji: "🚨", text: `Surprise fee caught: dispute ${fmt(r.disputedAmount)}` };
    case "NEEDS_HUMAN":
      return { emoji: "👀", text: "Detention billed, but the POD can't prove it. Needs a human." };
    case "LEGIT_FEE":
      return { emoji: "✅", text: `Detention confirmed by the POD (${fmt(r.detention?.billedAmount ?? 0)}, legitimate)` };
    default:
      return { emoji: "✅", text: "Clean bill. Math and terms all match. Pay as agreed." };
  }
}

function cardClass(v: AuditRecord["verdict"]): string {
  if (v === "FAKE_FEE") return "rc-slk-card rc-slk-card-fake";
  if (v === "NEEDS_HUMAN") return "rc-slk-card rc-slk-card-human";
  return "rc-slk-card rc-slk-card-ok";
}

export default async function SlackChannel() {
  await ensureSeeded();
  const user = await getCurrentUser();
  // Same per-user rule as the dashboard: only the signed-in user's own
  // audits (plus unowned system audits) render here — Google,
  // email/password, and magic-link sessions all scope by user.id.
  const records = user
    ? (await getServices().store.all(user.id)).sort((a, b) =>
        a.receivedAt.localeCompare(b.receivedAt)
      )
    : [];

  return (
    <main className="rc-slack">
      {/* channel header */}
      <div className="rc-slk-head">
        <span className="rc-slk-hash" aria-hidden="true">#</span>
        <div>
          <div className="rc-slk-title">ratecheck</div>
          <div className="rc-slk-sub">
            Drop a carrier bill here. The RateCheck agent audits it and replies in the thread.
          </div>
        </div>
        <span className="rc-slk-status">RateCheck app · online</span>
      </div>

      {isMock() && (
        <div className="rc-slk-banner">
          <strong>Preview simulates this channel</strong> from the 10-load fixture set. In live mode,
          Slack posts land here via the Events API and the button sends real Gmail replies.
        </div>
      )}

      {records.map((r) => {
        const v = verdictLine(r);
        const fails = r.checks.filter((c) => c.status === "fail" || c.status === "needs_review");
        const d = r.detention;
        const sent = r.approval?.status === "sent";

        return (
          <div className="rc-slk-msg" key={r.id}>
            {/* boss upload */}
            <div className="rc-slk-row">
              <div className="rc-slk-av rc-slk-av-bb" aria-hidden="true">
                BB
              </div>
              <div style={{ minWidth: 0 }}>
                <div className="rc-slk-who">
                  <strong>billing-boss</strong>
                  <span className="rc-slk-time">{timeOf(r.receivedAt)}</span>
                </div>
                <div className="rc-slk-file">
                  <span className="rc-slk-file-ico" aria-hidden="true">
                    📄
                  </span>
                  <div>
                    <div className="rc-slk-file-name">
                      Invoice {r.invoiceNumber} · {r.loadId}.pdf
                    </div>
                    <div className="rc-slk-file-meta">
                      1 page · 248 KB · from {r.emailFrom}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* agent thread reply */}
            <div className="rc-slk-thread">
              <div className="rc-slk-av rc-slk-av-app" aria-hidden="true">
                R
              </div>
              <div style={{ minWidth: 0, flex: 1 }}>
                <div className="rc-slk-who">
                  <strong>RateCheck</strong>
                  <span className="rc-slk-app-tag">APP</span>
                  <span className="rc-slk-time">{timeOf(r.thread?.postedAt ?? r.auditedAt)}</span>
                </div>

                {/* verdict card */}
                <div className={cardClass(r.verdict)}>
                  <p className="rc-slk-verdict">
                    {v.emoji} {v.text}
                  </p>

                  <div className="rc-slk-grid">
                    <div>
                      <span className="rc-slk-k">Load</span>
                      <strong>{r.loadId}</strong>
                    </div>
                    <div>
                      <span className="rc-slk-k">Carrier</span>
                      <strong>{r.carrierName ?? <span style={{ fontWeight: 400, color: "var(--rc-ink-soft)" }}>not named</span>}</strong>
                    </div>
                    <div>
                      <span className="rc-slk-k">Billed</span>
                      <strong>{fmt(r.billedTotal)}</strong>
                    </div>
                    <div>
                      <span className="rc-slk-k">Disputed</span>
                      <strong className={r.disputedAmount > 0 ? "rc-slk-red" : "rc-slk-green"}>
                        {fmt(r.disputedAmount)}
                      </strong>
                    </div>
                  </div>

                  {fails.length > 0 && (
                    <ul className="rc-slk-fails">
                      {fails.map((c) => (
                        <li key={c.id}>{c.detail}</li>
                      ))}
                    </ul>
                  )}

                  {d && d.waitHours != null && (
                    <div className="rc-slk-math">
                      <strong>Detention math:</strong> wait {d.waitHours}h − {d.freeHours} free ={" "}
                      {d.allowedHours}h × {fmt(d.ratePerHour ?? 0)} ={" "}
                      <strong>{fmt(d.allowedAmount)} allowed</strong> vs {fmt(d.billedAmount)} billed
                    </div>
                  )}

                  {r.verdict === "FAKE_FEE" && r.draft && (
                    <ApproveButton
                      recordId={r.id}
                      email={r.approval?.sentTo ?? r.emailFrom}
                      draftSubject={r.draft.subject}
                      serverSent={sent}
                      simulated={r.approval?.simulated ?? false}
                    />
                  )}

                  <div className="rc-slk-ev">
                    <Link href={`/dashboard/loads/${r.id}`}>Evidence &amp; full audit →</Link>
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      })}

      {/* composer */}
      <div className="rc-slk-composer">
        <span>📎 Drop a carrier PDF here</span>
        <span className="rc-slk-composer-hint">
          {isMock() ? "simulated in preview" : "the agent is listening"}
        </span>
      </div>
    </main>
  );
}
