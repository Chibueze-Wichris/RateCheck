import Link from "next/link";
import { ScrollDirector } from "./_landing/ScrollDirector";
import { Folio } from "./_landing/Folio";
import { SelfAuditBill } from "./_landing/SelfAuditBill";
import "./_landing/landing.css";

const INBOX = [
  { from: "billing@redwoodcarrier.com", sub: "Invoice RC-1180 · Load L-1007", amt: "$2,290.00" },
  { from: "billing@blueridgeway.com", sub: "Invoice 88290 · Load L-1008", amt: "$2,440.00" },
  { from: "billing@gatewaylog.com", sub: "Invoice GL-3390 · Load L-1009", amt: "$2,300.00" },
  { from: "billing@prairiecarriers.com", sub: "Invoice PC-917 · Load L-1010", amt: "$2,785.00" },
];

const PRICING = [
  { price: "$299/mo", note: "US brokers, up to 500 loads" },
  { price: "£249/mo", note: "UK haulage, up to 500 loads" },
  { price: "$799–1,999/mo", note: "larger teams" },
];

export default function Landing() {
  return (
    <div className="landing">
      <ScrollDirector />
      <Folio />

      {/* ── Title page ─────────────────────────────────────────────── */}
      <header className="rc-scene rc-title rc-ground-dark" data-rc-scene>
        <div className="rc-title-planes" aria-hidden="true">
          <div className="rc-plane-rules" />
          <div className="rc-plane-ghost">RC-1180</div>
        </div>
        <div className="rc-title-copy">
          <p className="rc-kicker">The surprise-fee catcher</p>
          <h1>Every carrier bill checked against the deal before you pay it.</h1>
          <p className="rc-stand">
            Carriers bill you days after delivery, with fees you never agreed to. RateCheck checks
            every invoice against the signed RateCon and the POD, then shows its work where your
            team already works: Slack, email and Google Sheets.
          </p>
          <Link className="rc-run" href="/dashboard">
            Catch my surprise fees →
          </Link>
        </div>
        <div className="rc-title-rule" aria-hidden="true" />
      </header>

      {/* ── Chapter I · Recognition ────────────────────────────────── */}
      <section
        className="rc-scene rc-chapter rc-ground-dark"
        data-rc-scene
        data-rc-chapter
        data-num="I"
        data-title="Your inbox"
        aria-label="Chapter one"
      >
        <div className="rc-intertitle" data-rc-in>
          <span className="rc-chapter-no">Chapter I</span>
          <h2>Every week, the same pile.</h2>
          <p>
            Different carriers, different formats, same question: is this what we agreed to?
          </p>
        </div>
        <div className="rc-spread">
          <p className="rc-prose" data-rc-in>
            The bills land one by one, each one plausible, each one a few hundred dollars away from
            what you signed. Nobody opens all of them. <strong>That is where the money leaks.</strong>
          </p>
          <div className="rc-inbox">
            {INBOX.map((m) => (
              <div className="rc-inbox-row" data-rc-in key={m.sub}>
                <span className="rc-inbox-from">{m.from}</span>
                <span className="rc-inbox-amt">{m.amt}</span>
                <span className="rc-inbox-sub">{m.sub}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Chapter II · Tension (paper) ───────────────────────────── */}
      <section
        className="rc-scene rc-chapter rc-ground-paper"
        data-rc-scene
        data-rc-chapter
        data-num="II"
        data-title="The fee"
        aria-label="Chapter two"
      >
        <div className="rc-intertitle" data-rc-in>
          <span className="rc-chapter-no">Chapter II</span>
          <h2>Then comes the fee nobody agreed to.</h2>
        </div>
        <div className="rc-fee">
          <figure className="rc-fee-figure" data-rc-in>
            <div className="rc-fee-range">
              $150<span className="rc-fee-dash">–</span>$400
            </div>
            <figcaption className="rc-fee-cap">
              The waiting fee that arrives with the invoice, days after the truck left the yard.
            </figcaption>
          </figure>
          <div className="rc-fee-card" data-rc-in>
            <h3>Detention, they call it.</h3>
            <p>
              The truck waited at the dock, says the carrier. Your RateCon said two hours are free.
              The proof of delivery says the truck was gone in seventy-five minutes.
            </p>
            <span className="rc-fee-quote">
              “Ten days after delivery, an extra $150 appears on an invoice you already approved.”
            </span>
          </div>
        </div>
      </section>

      {/* ── Chapter III · Turn (dark) ──────────────────────────────── */}
      <section
        className="rc-scene rc-chapter rc-ground-dark"
        data-rc-scene
        data-rc-chapter
        data-num="III"
        data-title="The check"
        aria-label="Chapter three"
      >
        <div className="rc-intertitle" data-rc-in>
          <span className="rc-chapter-no">Chapter III</span>
          <h2>So the agent checks the deal.</h2>
        </div>
        <div className="rc-turn">
          <div className="rc-docs" aria-hidden="true">
            <div className="rc-doc rc-doc-ratecon">
              <h4>Signed RateCon · Load L-1007</h4>
              <div className="kv">
                <span>Linehaul</span>
                <span>$2,000.00</span>
              </div>
              <div className="kv">
                <span>Free time</span>
                <span>2 hours</span>
              </div>
              <div className="kv">
                <span>Detention</span>
                <span>$75.00 / hr</span>
              </div>
              <div className="kv">
                <span>Signed</span>
                <span>Dec 5</span>
              </div>
            </div>
            <div className="rc-doc rc-doc-pod">
              <h4>Proof of delivery · L-1007</h4>
              <div className="kv">
                <span>Arrival</span>
                <span>08:00</span>
              </div>
              <div className="kv">
                <span>Departure</span>
                <span>09:15</span>
              </div>
              <div className="kv">
                <span>Signed by</span>
                <span>J. Rivera</span>
              </div>
            </div>
          </div>
          <div className="rc-turn-copy" data-rc-in>
            <p className="rc-prose">
              RateCon found. POD found. Every line item is measured against what you signed:
              linehaul, fuel, accessorials, and the clock.{" "}
              <strong>The model reads the paperwork. The rules do the arithmetic.</strong>
            </p>
          </div>
        </div>
      </section>

      {/* ── Chapter IV · The clock (silence plate + pinned peak) ───── */}
      <div data-rc-chapter data-num="IV" data-title="The clock">
        <section className="rc-silence rc-ground-dark" aria-label="Chapter four intertitle">
          <span className="rc-chapter-no">Chapter IV</span>
          <h2>The clock.</h2>
          <p>Watch one invoice decide its own fate.</p>
        </section>
        <SelfAuditBill />
      </div>

      {/* ── Chapter V · Proof (dark) ───────────────────────────────── */}
      <section
        className="rc-scene rc-chapter rc-ground-dark"
        data-rc-scene
        data-rc-chapter
        data-num="V"
        data-title="Proof"
        aria-label="Chapter five"
      >
        <div className="rc-intertitle" data-rc-in>
          <span className="rc-chapter-no">Chapter V</span>
          <h2>Proof, in the channel you already use.</h2>
        </div>
        <div className="rc-proof">
          <p className="rc-prose" data-rc-in>
            Every verdict lands as a thread under the bill your team posted. It shows the money,
            the math and the evidence. <strong>Nothing goes to the carrier until someone clicks
            approve.</strong>
          </p>
          <div className="rc-thread" data-rc-in>
            <div className="rc-thread-upload">
              <span className="rc-avatar rc-avatar-bb">BB</span>
              <div>
                <strong>Invoice 88290 · L-1008.pdf</strong>
                <span>billing-boss · 1 page</span>
              </div>
            </div>
            <div className="rc-thread-card">
              <p className="rc-card-verdict">🚨 Surprise fee caught: dispute $225.00</p>
              <div className="rc-card-grid">
                <span>
                  <span className="rc-card-k">Load</span>
                  <strong>L-1008</strong>
                </span>
                <span>
                  <span className="rc-card-k">Carrier</span>
                  <strong>Blue Ridge</strong>
                </span>
                <span>
                  <span className="rc-card-k">Billed</span>
                  <strong>$2,440.00</strong>
                </span>
                <span>
                  <span className="rc-card-k">Disputed</span>
                  <strong>$225.00</strong>
                </span>
              </div>
              <p className="rc-card-math">
                wait 3h − 2 free = 1h × $75.00 = $75.00 allowed vs $300.00 billed
              </p>
              <Link className="rc-card-approve" href="/slack">
                Approve &amp; send dispute
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* ── Chapter VI · Commitment (paper) ────────────────────────── */}
      <section
        className="rc-scene rc-chapter rc-ground-paper"
        data-rc-scene
        data-rc-chapter
        data-num="VI"
        data-title="Ten loads"
        aria-label="Chapter six"
      >
        <div className="rc-intertitle" data-rc-in>
          <span className="rc-chapter-no">Chapter VI</span>
          <h2>Start with ten loads.</h2>
        </div>
        <div className="rc-offer">
          <div data-rc-in>
            <p className="rc-offer-name">10-Load Money-Leak Check</p>
            <p className="rc-prose">
              Send ten old bills. We show you exactly what you overpaid, line by line, in minutes.
              Then RateCheck watches every bill that follows.
            </p>
            <p className="rc-offer-cta">
              <Link className="rc-run" href="/dashboard">
                Catch my surprise fees →
              </Link>
            </p>
          </div>
          <ul className="rc-pricing" data-rc-in>
            {PRICING.map((p) => (
              <li key={p.price}>
                <span className="rc-price">{p.price}</span>
                <span className="rc-price-note">{p.note}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* ── Colophon ───────────────────────────────────────────────── */}
      <footer className="rc-colophon rc-ground-dark">
        <div className="rc-colophon-inner">
          <div>
            <p className="rc-colophon-mark">RateCheck</p>
            <p className="rc-colophon-tag">The surprise-fee catcher.</p>
            <Link className="rc-run" href="/dashboard">
              Catch my surprise fees →
            </Link>
          </div>
          <nav className="rc-colophon-links" aria-label="Colophon">
            <Link href="/dashboard">Dashboard</Link>
            <Link href="/slack"># ratecheck</Link>
          </nav>
        </div>
        <div className="rc-colophon-fine">
          <span>Verdicts come from your signed RateCon and POD, not from a model’s opinion.</span>
          <span>© 2026 RateCheck</span>
        </div>
      </footer>
    </div>
  );
}
