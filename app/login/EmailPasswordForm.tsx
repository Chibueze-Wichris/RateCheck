"use client";

import { useState, type FormEvent } from "react";
import { createBrowserClient } from "@supabase/ssr";

/**
 * Email + password sign-in / sign-up.
 *
 * With Supabase "Confirm email" disabled (mailer_autoconfirm), sign-up
 * returns a session immediately, so no confirmation email is needed.
 * Google OAuth is handled separately by /api/auth/google.
 */
export function EmailPasswordForm() {
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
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
    const cleanEmail = email.trim();

    if (mode === "signup") {
      const { data, error } = await supabase.auth.signUp({
        email: cleanEmail,
        password,
        options: { emailRedirectTo: `${window.location.origin}/auth/callback` },
      });
      setBusy(false);
      if (error) {
        // Retrying "Create account" with an email that already has an account:
        // send them to sign-in (password they typed is kept) instead of a dead end.
        if (/already registered/i.test(error.message)) {
          setMode("signin");
          setStatus("That email already has an account. Sign in with your password.");
          return;
        }
        setStatus(error.message);
        return;
      }
      if (data.session) {
        window.location.href = "/dashboard";
        return;
      }
      setStatus("Account created. You can sign in now.");
      setMode("signin");
      return;
    }

    const { error } = await supabase.auth.signInWithPassword({ email: cleanEmail, password });
    setBusy(false);
    if (error) {
      setStatus(error.message);
      return;
    }
    window.location.href = "/dashboard";
  }

  const inputStyle = {
    width: "100%",
    boxSizing: "border-box" as const,
    padding: "10px 12px",
    borderRadius: 10,
    border: "1px solid var(--line, #e2e8f0)",
    // Login page is a light card: light field + dark text (like .rc-field).
    // Pairing a dark background with `color: inherit` made typed text invisible.
    background: "var(--card, #ffffff)",
    color: "var(--ink, #0f172a)",
    fontSize: 14,
  };

  return (
    <form onSubmit={onSubmit} style={{ marginTop: 22, textAlign: "left" }}>
      <label htmlFor="email-password-email" style={{ display: "block", fontSize: 13, color: "var(--muted)", marginBottom: 6 }}>
        Email and password
      </label>
      <input
        id="email-password-email"
        type="email"
        required
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        placeholder="you@company.com"
        style={inputStyle}
      />
      <input
        type="password"
        required
        minLength={6}
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        placeholder="Password"
        style={{ ...inputStyle, marginTop: 8 }}
      />
      <button type="submit" className="btn" disabled={busy} style={{ width: "100%", marginTop: 10 }}>
        {busy ? "Working..." : mode === "signup" ? "Create account" : "Sign in"}
      </button>
      <p style={{ fontSize: 13, color: "var(--muted)", marginTop: 10, textAlign: "center" }}>
        {mode === "signin" ? (
          <>
            New here?{" "}
            <button type="button" onClick={() => { setMode("signup"); setStatus(null); }} style={{ background: "none", border: 0, color: "inherit", textDecoration: "underline", cursor: "pointer", padding: 0 }}>
              Create an account
            </button>
          </>
        ) : (
          <>
            Already have an account?{" "}
            <button type="button" onClick={() => { setMode("signin"); setStatus(null); }} style={{ background: "none", border: 0, color: "inherit", textDecoration: "underline", cursor: "pointer", padding: 0 }}>
              Sign in
            </button>
          </>
        )}
      </p>
      {status && (
        <p style={{ fontSize: 13, color: "var(--muted)", marginTop: 10, textAlign: "center" }}>{status}</p>
      )}
    </form>
  );
}
