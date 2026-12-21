"use client";

import { useEffect, useRef, useState } from "react";

/**
 * THE SIGNATURE MOVE: the self-auditing bill.
 *
 * A pinned paper invoice that audits itself as the visitor scrolls:
 * line items tick off, the POD clock runs from 08:00 and stops inside the
 * two-free-hour window, the math assembles, and a rotated DISPUTED stamp
 * lands with the real dollar amount (a brief count from $0.00, real number).
 *
 * Bespoke to this page: own data-rc-* naming, own progress reader.
 * Reduced motion: the final frame, no pinned scroll space.
 */

const TICK_LINEHAUL = 0.18;
const TICK_FUEL = 0.3;
const FLAG_DETENTION = 0.42;
const CLOCK_START = 0.46;
const CLOCK_END = 0.72;
const MATH_IN = 0.75;
const STAMP_IN = 0.87;
const AMOUNT_IN = 0.91;

/* arrival 08:00 (480 min) → departure 09:15 (555 min) */
const MIN_ARRIVAL = 480;
const MIN_DEPART = 555;

const hhmm = (min: number) =>
  `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(Math.round(min % 60)).padStart(2, "0")}`;

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp01 = (t: number) => Math.min(1, Math.max(0, t));

export function SelfAuditBill() {
  const sectionRef = useRef<HTMLElement | null>(null);
  const [p, setP] = useState(0);

  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      setP(1);
      return;
    }
    const el = sectionRef.current;
    if (!el) return;

    let raf = 0;
    const update = () => {
      raf = 0;
      const r = el.getBoundingClientRect();
      const span = r.height - window.innerHeight;
      const next = span > 0 ? clamp01(-r.top / span) : 0;
      setP((prev) => (Math.abs(prev - next) > 0.004 ? next : prev));
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    update();
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  const clockT = clamp01((p - CLOCK_START) / (CLOCK_END - CLOCK_START));
  const clockMin = lerp(MIN_ARRIVAL, MIN_DEPART, clockT);
  /* marker position on a 4h bar (08:00–12:00); the green band is the first 2h */
  const freeT = clamp01((clockMin - MIN_ARRIVAL) / 240);
  const amountT = clamp01((p - AMOUNT_IN) / 0.06);
  const stamped = p >= STAMP_IN;
  const amount = (150 * amountT).toFixed(2);

  const cls = [
    "rc-bill",
    p >= TICK_LINEHAUL ? "tick-1" : "",
    p >= TICK_FUEL ? "tick-2" : "",
    p >= FLAG_DETENTION ? "flag-det" : "",
    p >= MATH_IN ? "math-in" : "",
    stamped ? "stamped" : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <section
      ref={sectionRef}
      className="rc-scene rc-clock rc-ground-paper"
      data-rc-scene
      data-rc-pin
      aria-label="Chapter four: the clock"
    >
      <div className="rc-clock-stage">
        <figure className="rc-clock-frame">
          <div className={cls} data-rc-audit="bill">
            <div className="rc-bill-head">
              <div>
                <span className="rc-bill-tag">Carrier invoice</span>
                <strong>Invoice RC-1180</strong>
                <span className="rc-bill-sub">Redwood Carrier · Load L-1007</span>
              </div>
              <div className="rc-bill-due">
                <span className="rc-bill-tag">Total due</span>
                <strong>$2,290.00</strong>
              </div>
            </div>

            <ul className="rc-bill-lines">
              <li className="rc-line">
                <span className="rc-line-state" aria-hidden="true" />
                <span className="rc-line-code">LINEHAUL</span>
                <span className="rc-line-desc">OAK → SAC</span>
                <span className="rc-line-amt">$2,000.00</span>
              </li>
              <li className="rc-line">
                <span className="rc-line-state" aria-hidden="true" />
                <span className="rc-line-code">FUEL</span>
                <span className="rc-line-desc">Fuel surcharge</span>
                <span className="rc-line-amt">$140.00</span>
              </li>
              <li className="rc-line rc-line-det">
                <span className="rc-line-state" aria-hidden="true" />
                <span className="rc-line-code">DETENTION</span>
                <span className="rc-line-desc">2 hrs @ $75.00</span>
                <span className="rc-line-amt">$150.00</span>
              </li>
            </ul>

            <div className="rc-bill-pod">
              <span className="rc-bill-tag">POD timestamps</span>
              <div className="rc-pod-row">
                <span>Arrival <strong>08:00</strong></span>
                <span>Departure <strong>09:15</strong></span>
                <span>Signed <strong>J. Rivera</strong></span>
              </div>
              <div className="rc-clockbar" aria-hidden="true">
                <span className="rc-clockbar-free">2 free hours</span>
                <span className="rc-clockbar-marker" style={{ left: `${freeT * 100}%` }} />
              </div>
              <div className="rc-clock-readout" aria-live="off">
                {hhmm(clockMin)}
                <span>dock clock</span>
              </div>
            </div>

            <div className="rc-bill-math">
              <div className="rc-math-row">
                <span>Wait</span>
                <span>1.25 h</span>
              </div>
              <div className="rc-math-row">
                <span>Less free time</span>
                <span>− 2.00 h</span>
              </div>
              <div className="rc-math-row rc-math-strong">
                <span>Allowed by the deal</span>
                <span>$0.00</span>
              </div>
              <div className="rc-math-row rc-math-strong">
                <span>Billed by the carrier</span>
                <span>$150.00</span>
              </div>
            </div>

            <div className="rc-stamp" aria-hidden={stamped ? undefined : "true"}>
              <span className="rc-stamp-word">Disputed</span>
              <span className="rc-stamp-amt">${amount}</span>
              <span className="rc-stamp-note">unsupported · POD proves no wait</span>
            </div>
          </div>
          <figcaption className="rc-clock-caption">
            Load L-1007, invoice RC-1180. Arrival 08:00, departure 09:15. Two free hours apply.
          </figcaption>
        </figure>
      </div>
    </section>
  );
}
