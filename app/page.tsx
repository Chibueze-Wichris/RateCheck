import Link from "next/link";

const STEPS = [
  {
    h: "Catches bills where they land",
    p: "Drop a carrier PDF into #ratecheck (or let the Gmail poller pick it up) — the agent audits it and replies in the thread.",
  },
  {
    h: "Finds the RateCon & POD",
    p: "The signed price deal and the Proof of Delivery are matched to the load in Google Sheets or Gmail.",
  },
  {
    h: "Checks the math & the clock",
    p: "Linehaul, fuel and accessorial charges are compared to the deal. Detention is proven against POD timestamps — arrival, +2 free hours, hourly rate.",
  },
  {
    h: "One click to dispute",
    p: "The verdict card in Slack shows the money, the math and the evidence — hit Approve & send and the proof-backed reply goes to the carrier.",
  },
];

export default function Landing() {
  return (
    <main>
      <section className="hero">
        <span className="eyebrow">The Surprise-Fee Catcher</span>
        <h1>
          Every truck bill, checked against the deal — <em>before</em> you pay it.
        </h1>
        <p className="lead">
          When a carrier emails a bill 10 days after delivery with a $150–$400 waiting fee, RateCheck
          verifies it against the signed RateCon and the POD in 30 seconds — right where your team
          already works: <strong>Slack, email and Google Sheets</strong>. The AI reads the bills; the
          rules decide the dollars.
        </p>
        <div className="ctas">
          <Link href="/dashboard" className="btn btn-lg">
            Run the Free 10-Load Money-Leak Check →
          </Link>
          <a href="#how" className="btn btn-lg btn-outline">
            How it works
          </a>
        </div>
      </section>

      <div className="page" id="how">
        <h2 style={{ marginTop: 8 }}>How the agent works</h2>
        <div className="steps">
          {STEPS.map((s, i) => (
            <div className="step" key={i}>
              <div className="n">{i + 1}</div>
              <h4>{s.h}</h4>
              <p>{s.p}</p>
            </div>
          ))}
        </div>

        <div
          className="card"
          style={{ marginTop: 36, display: "flex", flexWrap: "wrap", gap: 18, alignItems: "center", justifyContent: "space-between" }}
        >
          <div style={{ minWidth: 260 }}>
            <h3 style={{ marginBottom: 6 }}>Free 10-Load Money-Leak Check</h3>
            <p style={{ margin: 0, color: "var(--muted)", fontSize: 15 }}>
              Forward 10 old truck bills. We show you the exact dollars you overpaid — in 3 minutes,
              no commitment.
            </p>
          </div>
          <Link href="/dashboard" className="btn">
            Start the free check →
          </Link>
        </div>

        <h2>Pricing</h2>
        <div className="pricing">
          <div className="price featured">
            <span className="tag">Most popular</span>
            <div className="amount">$299</div>
            <div className="period">/ month · US brokers · up to 500 loads</div>
            <ul>
              <li>Gmail watching for new carrier bills</li>
              <li>RateCon + POD matching</li>
              <li>Detention &amp; math audit with proof</li>
              <li>Slack alerts + one-click dispute drafts</li>
            </ul>
          </div>
          <div className="price">
            <div className="amount">£249</div>
            <div className="period">/ month · UK haulage · up to 500 loads</div>
            <ul>
              <li>Everything in US Starter</li>
              <li>GBP billing, UK terminology</li>
              <li>Waiting-time / demurrage rules</li>
            </ul>
          </div>
          <div className="price">
            <div className="amount">$799–1,999</div>
            <div className="period">/ month · larger teams</div>
            <ul>
              <li>Multiple inbox connections</li>
              <li>Team alert channels &amp; approvals</li>
              <li>Priority onboarding of your rate sheets</li>
            </ul>
          </div>
        </div>

        <p className="footer-note">
          RateCheck · an AI integration for Slack, Gmail &amp; Google Sheets · Gemini reads · rules decide
        </p>
      </div>
    </main>
  );
}
