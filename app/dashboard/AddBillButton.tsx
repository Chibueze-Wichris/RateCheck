"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

/** Dashboard "Add bill" — creates a record through POST /api/loads. */
export function AddBillButton() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({
    loadId: "",
    invoiceNumber: "",
    carrierName: "",
    billedTotal: "",
  });

  function set<K extends keyof typeof form>(k: K, v: string) {
    setForm((f) => ({ ...f, [k]: v }));
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/loads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          loadId: form.loadId,
          invoiceNumber: form.invoiceNumber,
          carrierName: form.carrierName || undefined,
          billedTotal: Number(form.billedTotal),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "create failed");
      setForm({ loadId: "", invoiceNumber: "", carrierName: "", billedTotal: "" });
      setOpen(false);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "create failed");
    } finally {
      setBusy(false);
    }
  }

  if (!open) {
    return (
      <div className="rc-actions">
        <button className="btn" onClick={() => setOpen(true)}>
          ＋ Add bill
        </button>
      </div>
    );
  }

  return (
    <form className="rc-form" onSubmit={submit}>
      <div className="rc-fields">
        <input
          className="rc-field"
          placeholder="Load id (e.g. L-9001)"
          value={form.loadId}
          onChange={(e) => set("loadId", e.target.value)}
          required
        />
        <input
          className="rc-field"
          placeholder="Invoice number"
          value={form.invoiceNumber}
          onChange={(e) => set("invoiceNumber", e.target.value)}
          required
        />
        <input
          className="rc-field"
          placeholder="Carrier (optional)"
          value={form.carrierName}
          onChange={(e) => set("carrierName", e.target.value)}
        />
        <input
          className="rc-field"
          type="number"
          step="0.01"
          min="0.01"
          placeholder="Billed total $"
          value={form.billedTotal}
          onChange={(e) => set("billedTotal", e.target.value)}
          required
        />
      </div>
      <div className="rc-actions" style={{ margin: 0 }}>
        <button className="btn" type="submit" disabled={busy}>
          {busy ? "Auditing…" : "Save & audit"}
        </button>
        <button className="btn-outline" type="button" onClick={() => setOpen(false)}>
          Cancel
        </button>
        {error && <span className="rc-err">{error}</span>}
      </div>
      <p style={{ margin: 0, fontSize: 12.5, color: "var(--rc-ink-soft)" }}>
        The rules engine audits it against the signed RateCon for that load. No RateCon on file →
        verdict NEEDS_HUMAN.
      </p>
    </form>
  );
}
