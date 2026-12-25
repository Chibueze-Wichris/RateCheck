"use client";

import { useState, type FormEvent } from "react";
import { createBrowserClient } from "@supabase/ssr";

/**
 * Email magic-link sign-in. This is the fallback when the Google OAuth
 * provider has not been enabled in Supabase Auth yet: Supabase emails a
 * one-time link back to /auth/callback, which exchanges it for a session.
 */
export function MagicLinkForm() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setStatus(null);

    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !anon) {
      setStatus("Supabase auth is not configured.");
      setBusy(false);
      return;
    }

    const supabase = createBrowserClient(url, anon);
    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: {
        emailRedirectTo: `${window.location.origin}/auth/callback`,
        shouldCreateUser: true,
      },
    });

    setBusy(false);
    if (error) setStatus(error.message);
    else setStatus("Check your email for the sign-in link.");
  }

  return (
    <form onSubmit={onSubmit} style={{ marginTop: 22, textAlign: "left" }}>
      <label htmlFor="magic-email" style={{ display: "block", fontSize: 13, color: "var(--muted)", marginBottom: 6 }}>
        Or email me a sign-in link
      </label>
      <input
        id="magic-email"
        type="email"
        required
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        placeholder="you@company.com"
        style={{
          width: "100%",
          boxSizing: "border-box",
          padding: "10px 12px",
          borderRadius: 10,
          border: "1px solid var(--line, #e2e8f0)",
          // Light card page: light field + dark text, never dark-on-dark.
          background: "var(--card, #ffffff)",
          color: "var(--ink, #0f172a)",
          fontSize: 14,
        }}
      />
      <button type="submit" className="btn" disabled={busy} style={{ width: "100%", marginTop: 10 }}>
        {busy ? "Sending..." : "Send sign-in link"}
      </button>
      {status && (
        <p style={{ fontSize: 13, color: "var(--muted)", marginTop: 10, textAlign: "center" }}>{status}</p>
      )}
    </form>
  );
}
