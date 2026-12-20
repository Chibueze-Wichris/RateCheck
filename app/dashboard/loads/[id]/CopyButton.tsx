"use client";

import { useState } from "react";

export function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      /* clipboard unavailable — ignore */
    }
  }

  return (
    <button className="btn btn-outline" onClick={copy} style={{ fontSize: 13.5, padding: "8px 14px" }}>
      {copied ? "✓ Copied" : label}
    </button>
  );
}
