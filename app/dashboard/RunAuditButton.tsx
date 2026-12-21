"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function RunAuditButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  async function run() {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/audit/run", { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "audit failed");
      setMsg(
        data.processed > 0
          ? `Audited ${data.processed} new bill(s)${data.skipped ? `, skipped ${data.skipped} already processed` : ""}.`
          : "Inbox is up to date, no new bills."
      );
      router.refresh();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Audit failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6, alignItems: "flex-end" }}>
      <button className="btn" onClick={run} disabled={busy}>
        {busy ? "Auditing inbox…" : "Run inbox audit ▸"}
      </button>
      {msg && <span style={{ fontSize: 13, color: "var(--rc-ink-soft)" }}>{msg}</span>}
    </div>
  );
}
