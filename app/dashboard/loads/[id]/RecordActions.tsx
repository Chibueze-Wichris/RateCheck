"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

interface Props {
  id: string;
  loadId: string;
  invoiceNumber: string;
  carrierName?: string;
  billedTotal: number;
  disputedAmount: number;
  verdict: string;
}

/** Load-detail controls: edit fields / override verdict / delete the record. */
export function RecordActions({ id, loadId, invoiceNumber, carrierName, billedTotal, disputedAmount, verdict }: Props) {
  const router = useRouter();
  const [mode, setMode] = useState<"idle" | "edit">("idle");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({
    invoiceNumber,
    carrierName: carrierName ?? "",
    billedTotal: String(billedTotal),
    disputedAmount: String(disputedAmount),
    verdict,
  });

  function set<K extends keyof typeof form>(k: K, v: string) {
    setForm((f) => ({ ...f, [k]: v }));
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/loads/${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          invoiceNumber: form.invoiceNumber,
          carrierName: form.carrierName,
          billedTotal: Number(form.billedTotal),
          disputedAmount: Number(form.disputedAmount),
          verdict: form.verdict,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "update failed");
      setMode("idle");
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "update failed");
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!window.confirm(`Delete ${loadId}? This cannot be undone.`)) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/loads/${encodeURIComponent(id)}`, { method: "DELETE" });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error ?? "delete failed");
      }
      router.push("/dashboard");
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "delete failed");
      setBusy(false);
    }
  }

  if (mode === "idle") {
    return (
      <div className="rc-actions" style={{ justifyContent: "flex-end", margin: 0 }}>
        <button className="btn" onClick={() => setMode("edit")} disabled={busy}>
          Edit
        </button>
        <button className="rc-danger" onClick={remove} disabled={busy}>
          {busy ? "Working…" : "Delete"}
        </button>
        {error && <span className="rc-err">{error}</span>}
      </div>
    );
  }

  return (
    <form className="rc-form" onSubmit={save} style={{ textAlign: "left" }}>
      <div className="rc-fields">
        <input
          className="rc-field"
          placeholder="Invoice number"
          value={form.invoiceNumber}
          onChange={(e) => set("invoiceNumber", e.target.value)}
          required
        />
        <input
          className="rc-field"
          placeholder="Carrier"
          value={form.carrierName}
          onChange={(e) => set("carrierName", e.target.value)}
        />
        <input
          className="rc-field"
          type="number"
          step="0.01"
          min="0"
          placeholder="Billed $"
          value={form.billedTotal}
          onChange={(e) => set("billedTotal", e.target.value)}
          required
        />
        <input
          className="rc-field"
          type="number"
          step="0.01"
          min="0"
          placeholder="Disputed $"
          value={form.disputedAmount}
          onChange={(e) => set("disputedAmount", e.target.value)}
          required
        />
        <select className="rc-field" value={form.verdict} onChange={(e) => set("verdict", e.target.value)}>
          <option value="CLEAN">CLEAN</option>
          <option value="LEGIT_FEE">LEGIT_FEE</option>
          <option value="FAKE_FEE">FAKE_FEE</option>
          <option value="NEEDS_HUMAN">NEEDS_HUMAN</option>
        </select>
      </div>
      <div className="rc-actions" style={{ margin: 0 }}>
        <button className="btn" type="submit" disabled={busy}>
          {busy ? "Saving…" : "Save changes"}
        </button>
        <button className="btn-outline" type="button" onClick={() => setMode("idle")} disabled={busy}>
          Cancel
        </button>
        {error && <span className="rc-err">{error}</span>}
      </div>
    </form>
  );
}
