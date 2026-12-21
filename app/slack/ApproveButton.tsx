"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function ApproveButton({ recordId, email }: { recordId: string; email: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function approve() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/slack/approve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ recordId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "approval failed");
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "approval failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <button className="btn" onClick={approve} disabled={busy} style={{ fontSize: 14 }}>
        {busy ? "Sending…" : "👍 Approve & send dispute →"}
      </button>
      {error && <div style={{ color: "var(--red)", fontSize: 13, marginTop: 6 }}>{error}</div>}
      <div style={{ fontSize: 12, color: "var(--muted)", marginTop: 6 }}>
        Sends the proof-backed reply to {email}
      </div>
    </div>
  );
}
