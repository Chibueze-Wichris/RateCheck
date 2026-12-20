export default function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  return (
    <main className="page-narrow" style={{ paddingTop: 80 }}>
      <div className="card" style={{ maxWidth: 440, margin: "0 auto", textAlign: "center", padding: 36 }}>
        <div className="logo-mark" style={{ width: 44, height: 44, fontSize: 20, margin: "0 auto 16px" }}>
          R
        </div>
        <h1 style={{ fontSize: 24 }}>Sign in to RateCheck</h1>
        <p className="subtitle">Use the Google account connected to your billing inbox.</p>
        <a href="/api/auth/google" className="btn" style={{ display: "inline-block" }}>
          Continue with Google →
        </a>
        <p style={{ fontSize: 13, color: "var(--muted)", marginTop: 18 }}>
          Live mode only. The preview runs an open demo session — no sign-in required.
        </p>
      </div>
    </main>
  );
}
