"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

interface Props {
  recordId: string;
  email: string;
  draftSubject: string;
  /** True when THIS serverless instance already has the record marked sent. */
  serverSent: boolean;
  /** True when the recorded send was simulated (mock preview). */
  simulated?: boolean;
}

const keyFor = (id: string) => `rc-dispute-sent:${id}`;

/**
 * The Approve button owns its "sent" state in two places:
 *  - server state (serverSent), when the page's instance knows about it
 *  - localStorage, because on Vercel the approve call and the #ratecheck
 *    page render run in SEPARATE instances with separate memory. The browser
 *    remembers the click so the green confirmation survives a reload even
 *    when the page instance hasn't seen it.
 */
export function ApproveButton({ recordId, email, draftSubject, serverSent, simulated = false }: Props) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(serverSent);
  const [sentSimulated, setSentSimulated] = useState(simulated);

  useEffect(() => {
    if (serverSent) {
      setSent(true);
      setSentSimulated(simulated);
      return;
    }
    try {
      if (localStorage.getItem(keyFor(recordId)) === "1") setSent(true);
    } catch {
      /* storage unavailable: rely on server state only */
    }
  }, [recordId, serverSent, simulated]);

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
      setSentSimulated(Boolean(data.approval?.simulated));
      try {
        localStorage.setItem(keyFor(recordId), "1");
      } catch {
        /* ignore */
      }
      setSent(true);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "approval failed");
    } finally {
      setBusy(false);
    }
  }

  if (sent) {
    return (
      <div>
        <div className="rc-slk-sent">
          ✅ Dispute sent to {email}
          {sentSimulated && <span className="rc-slk-sim"> · simulated in preview</span>}
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="rc-slk-draft">
        📝 Draft ready: <em>“{draftSubject}”</em>
      </div>
      <button className="btn" onClick={approve} disabled={busy} style={{ fontSize: 14 }}>
        {busy ? "Sending…" : "👍 Approve & send dispute →"}
      </button>
      {error && <div className="rc-slk-err">{error}</div>}
      <div className="rc-slk-hint">Sends the proof-backed reply to {email}</div>
    </div>
  );
}
