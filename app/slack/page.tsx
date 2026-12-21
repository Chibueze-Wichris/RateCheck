import Link from "next/link";
import { ensureSeeded, getServices, isMock } from "@/lib/config";
import { fmt } from "@/lib/audit/engine";
import type { AuditRecord } from "@/lib/contracts";
import { ApproveButton } from "./ApproveButton";

export const dynamic = "force-dynamic";

const timeOf = (iso: string) => {
  const d = new Date(iso);
  return isNaN(d.getTime()) ? iso : d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
};

function verdictLine(r: AuditRecord): { emoji: string; text: string } {
  switch (r.verdict) {
    case "FAKE_FEE":
      return { emoji: "🚨", text: `Surprise fee caught — dispute ${fmt(r.disputedAmount)}` };
    case "NEEDS_HUMAN":
      return { emoji: "👀", text: "Detention billed, but the POD can't prove it — needs a human" };
    case "LEGIT_FEE":
      return { emoji: "✅", text: `Detention confirmed by the POD (${fmt(r.detention?.billedAmount ?? 0)} — legitimate)` };
    default:
      return { emoji: "✅", text: "Clean bill — math and terms all match. Pay as agreed." };
  }
}

export default async function SlackChannel() {
  await ensureSeeded();
  const records = (await getServices().store.all()).sort((a, b) =>
    a.receivedAt.localeCompare(b.receivedAt)
  );

  return (
    <main style={{ maxWidth: 860, margin: "0 auto", padding: "0 16px 48px" }}>
      {/* channel header */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          padding: "18px 4px 14px",
          borderBottom: "2px solid var(--line)",
          marginBottom: 20,
        }}
      >
        <span style={{ fontSize: 22, fontWeight: 800 }}>#</span>
        <div>
          <div style={{ fontWeight: 800, fontSize: 17 }}>ratecheck</div>
          <div style={{ fontSize: 13, color: "var(--muted)" }}>
            Drop a carrier bill here — the RateCheck agent audits it and replies in the thread.
          </div>
        </div>
        <span
          className="mode-chip"
          style={{ marginLeft: "auto", background: "#d1fae5", color: "#065f46" }}
        >
          RateCheck app · online
        </span>
      </div>

      {isMock() && (
        <div
          style={{
            background: "#fffbeb",
            border: "1px solid #fde68a",
            color: "#92400e",
            borderRadius: 10,
            padding: "10px 14px",
            fontSize: 13.5,
            marginBottom: 18,
          }}
        >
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
          <div key={r.id} style={{ marginBottom: 30 }}>
            {/* boss upload */}
            <div style={{ display: "flex", gap: 12 }}>
              <div
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: 8,
                  background: "#475569",
                  color: "#fff",
                  fontWeight: 800,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0,
                  fontSize: 14,
                }}
              >
                BB
              </div>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 14 }}>
                  <strong>billing-boss</strong>{" "}
                  <span style={{ color: "var(--muted)", fontSize: 12 }}>{timeOf(r.receivedAt)}</span>
                </div>
                <div
                  style={{
                    background: "#fff",
                    border: "1px solid var(--line)",
                    borderRadius: 10,
                    padding: "10px 14px",
                    marginTop: 5,
                    display: "inline-flex",
                    gap: 10,
                    alignItems: "center",
                  }}
                >
                  <span style={{ fontSize: 20 }}>📄</span>
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 14.5 }}>
                      Invoice {r.invoiceNumber} · {r.loadId}.pdf
                    </div>
                    <div style={{ fontSize: 12.5, color: "var(--muted)" }}>
                      1 page · 248 KB · from {r.emailFrom}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* agent thread reply */}
            <div
              style={{
                display: "flex",
                gap: 12,
                marginTop: 12,
                marginLeft: 26,
                paddingLeft: 26,
                borderLeft: "2px solid var(--line)",
              }}
            >
              <div
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: 8,
                  background: "linear-gradient(135deg, #2563eb, #7c3aed)",
                  color: "#fff",
                  fontWeight: 800,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0,
                  fontSize: 15,
                }}
              >
                R
              </div>
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ fontSize: 14 }}>
                  <strong>RateCheck</strong>{" "}
                  <span
                    style={{
                      background: "#e2e8f0",
                      color: "#475569",
                      fontSize: 10,
                      fontWeight: 800,
                      padding: "1px 6px",
                      borderRadius: 4,
                      letterSpacing: "0.06em",
                    }}
                  >
                    APP
                  </span>{" "}
                  <span style={{ color: "var(--muted)", fontSize: 12 }}>
                    {timeOf(r.thread?.postedAt ?? r.auditedAt)}
                  </span>
                </div>

                {/* verdict card */}
                <div
                  style={{
                    background: "#fff",
                    border: `1.5px solid ${r.verdict === "FAKE_FEE" ? "#fecaca" : r.verdict === "NEEDS_HUMAN" ? "#fde68a" : "#a7f3d0"}`,
                    borderRadius: 12,
                    padding: "14px 16px",
                    marginTop: 6,
                    maxWidth: 620,
                  }}
                >
                  <div style={{ fontWeight: 800, fontSize: 15.5, marginBottom: 8 }}>
                    {v.emoji} {v.text}
                  </div>

                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))",
                      gap: 8,
                      fontSize: 13.5,
                      marginBottom: 10,
                    }}
                  >
                    <div>
                      <div style={{ color: "var(--muted)", fontSize: 11.5, textTransform: "uppercase", letterSpacing: "0.06em" }}>
                        Load
                      </div>
                      <strong>{r.loadId}</strong>
                    </div>
                    <div>
                      <div style={{ color: "var(--muted)", fontSize: 11.5, textTransform: "uppercase", letterSpacing: "0.06em" }}>
                        Carrier
                      </div>
                      <strong>{r.carrierName ?? "—"}</strong>
                    </div>
                    <div>
                      <div style={{ color: "var(--muted)", fontSize: 11.5, textTransform: "uppercase", letterSpacing: "0.06em" }}>
                        Billed
                      </div>
                      <strong>{fmt(r.billedTotal)}</strong>
                    </div>
                    <div>
                      <div style={{ color: "var(--muted)", fontSize: 11.5, textTransform: "uppercase", letterSpacing: "0.06em" }}>
                        Disputed
                      </div>
                      <strong style={{ color: r.disputedAmount > 0 ? "var(--red)" : "var(--green)" }}>
                        {fmt(r.disputedAmount)}
                      </strong>
                    </div>
                  </div>

                  {fails.length > 0 && (
                    <ul style={{ margin: "0 0 10px", paddingLeft: 18, fontSize: 13.5, color: "#334155" }}>
                      {fails.map((c) => (
                        <li key={c.id} style={{ margin: "3px 0" }}>
                          {c.detail}
                        </li>
                      ))}
                    </ul>
                  )}

                  {d && d.waitHours != null && (
                    <div
                      style={{
                        background: "#f8fafc",
                        border: "1px solid var(--line)",
                        borderRadius: 8,
                        padding: "8px 12px",
                        fontSize: 13,
                        marginBottom: 10,
                        fontVariantNumeric: "tabular-nums",
                      }}
                    >
                      <strong>Detention math:</strong> wait {d.waitHours}h − {d.freeHours} free ={" "}
                      {d.allowedHours}h × {fmt(d.ratePerHour ?? 0)} ={" "}
                      <strong>{fmt(d.allowedAmount)} allowed</strong> vs {fmt(d.billedAmount)} billed
                    </div>
                  )}

                  {r.verdict === "FAKE_FEE" && r.draft && !sent && (
                    <div style={{ fontSize: 13, color: "var(--muted)", marginBottom: 10 }}>
                      📝 Draft ready: <em>“{r.draft.subject}”</em>
                    </div>
                  )}

                  {r.verdict === "FAKE_FEE" && r.draft && sent && (
                    <div
                      style={{
                        background: "#ecfdf5",
                        border: "1px solid #a7f3d0",
                        color: "#065f46",
                        borderRadius: 8,
                        padding: "9px 13px",
                        fontSize: 14,
                        fontWeight: 600,
                        marginBottom: 4,
                      }}
                    >
                      ✅ Dispute sent to {r.approval?.sentTo}
                      {r.approval?.simulated && (
                        <span style={{ fontWeight: 400, fontSize: 12.5 }}> · simulated in preview</span>
                      )}
                    </div>
                  )}

                  {r.verdict === "FAKE_FEE" && r.draft && !sent && (
                    <ApproveButton recordId={r.id} email={r.emailFrom} />
                  )}

                  <div style={{ fontSize: 12, color: "var(--muted)", marginTop: 10 }}>
                    <Link href={`/dashboard/loads/${r.id}`}>Evidence & full audit →</Link>
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      })}

      {/* composer */}
      <div
        style={{
          background: "#fff",
          border: "2px solid var(--line)",
          borderRadius: 12,
          padding: "14px 16px",
          color: "var(--muted)",
          fontSize: 14.5,
          marginTop: 8,
        }}
      >
        📎 Drop a carrier PDF here
        <span style={{ float: "right", fontSize: 12.5 }}>
          {isMock() ? "simulated in preview" : "the agent is listening"}
        </span>
      </div>
    </main>
  );
}
