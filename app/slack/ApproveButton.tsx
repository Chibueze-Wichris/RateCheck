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
      {error && <div className="rc-slk-err">{error}</div>}
      <div className="rc-slk-hint">Sends the proof-backed reply to {email}</div>
    </div>
  );
}
