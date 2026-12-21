# BRIEF: RateCheck landing + dashboard redesign

Source: **interviewed** 2026-12-21 through two interactive question passes (12 answers).
Scope constraint from the client: **landing page and dashboard only; frontend/UI only;
backend code untouched.**

## The eight topics

1. **Vibe (selected):** "Working freight · nocturne · industrial".
   References: Convoy freight brand films, shipping-forecast gravity, working-night
   logistics photography.
2. **Scroll journey (selected, verbatim):**
   1 Recognition: your inbox full of carrier bills →
   2 Tension: the $150–400 surprise fee, named →
   3 Turn: the agent checks it against RateCon + POD →
   4 Substance: the detention math, proven →
   5 Proof: the #ratecheck verdict card + one-click dispute →
   6 Commitment: the 10-Load check + pricing.
3. **Energy curve (selected, verbatim):** "Calm recognition → rising tension at the fee
   reveal → INTENSE peak as the detention clock ticks past 2 free hours and the dispute
   amount lands → quiet confidence through proof → resolved close at the offer."
4. **Feeling, stage by stage, and the ONE moment (selected):** peak = "the verdict:
   clock ticks, dollars land."
5. **One thing no site they've seen does (selected):** "The self-auditing bill: as you
   scroll, the carrier bill audits itself: line items tick off one by one, the POD clock
   runs, and a verdict stamps across the paper."
6. **Range (selected):** premium-minimal.
7. **Structure (selected):** distinct scenes, hard cuts. (Neither world nor cutlist is
   the default; this was the client's explicit call.)
8. **Assets (selected):** "Document world — paper, bills, type, no photos." The world is
   built from documents (bill, RateCon, POD timestamps, stamps, paper) as real DOM/CSS/SVG
   with layered depth. kie.ai generation unavailable (no key); no client photos supplied.

Additional pass-2 decisions:

- **Ground:** dark nocturne ground, hard-cut lit-paper scenes, one sodium-amber accent
  (one hue, two lightnesses keyed to ground, per taste.md).
- **Dashboard:** identity-matched working surface; no scroll choreography.
- **CTA, one label everywhere:** "Catch my surprise fees"
- **Type:** Archivo (display) + Geist (text). Inter avoided.

## Feeling curve (written before acts existed)

| Act | Emotion | What on screen causes it |
|---|---|---|
| I Recognition | calm familiarity | title page, then the inbox list arriving line by line |
| II Tension | unease | the fee named: $150–$400 lands by count on lit paper |
| III Turn | intrigue | RateCon and POD cards slide into alignment (parallax) |
| IV The clock (PEAK) | focus → satisfaction | pinned self-auditing bill: lines tick, clock runs past 2 free hours, verdict stamps, $150 lands |
| V Proof | quiet confidence | the #ratecheck card renders with the math and a real button |
| VI Commitment | resolved | offer, real prices, colophon close as running text |

Two adjacent acts never share a feeling; act III is quieter than the peak that follows it.

## The peak

**Visitor-to-a-friend sentence:** "It's the site where the invoice audits itself while you
watch and stamps DISPUTED on the fake fee."
**Lives in:** Act IV, "The clock". Largest span on the page (pinned, ~300vh).

## Completed tell-someone sentence

"It's the site where a carrier bill audits itself as you scroll and stamps the surprise
fee as disputed."

## Authored silence (so verification can tell it from dead scroll)

- Between Act III and Act IV: a full intertitle plate, one line, no motion. The quiet
  before the peak.
- Inside Act IV: the half-second before the stamp, nothing moves but the clock.

## Grammar: Chaptered editorial (uniqueness §2.2)

Why the other seven lost:

- **Filmic one-shot:** forbids hard cuts between grounds; the client chose hard cuts.
  It also now carries a burden of proof ("say why the other seven did not fit").
- **Live surface:** forbids marketing chrome; this is a marketing page, not the product.
- **Continuous world:** requires worldflight; the client chose distinct scenes.
- **Typographic poster:** bans cards and decorative motion; the document world needs
  paper artifacts and the self-auditing bill needs choreography.
- **Gallery / catalog:** no object collection is being walked.
- **Split stage:** one two-sided balance, not a six-beat argument.
- **Rhythmic cutlist:** energy-brand pulse; ours is calm → peak → calm, premium-minimal.

Chaptered editorial matches: distinct scenes with hard cuts, chapters as the unit,
paper/document nature, no scrub hero (title page instead), media in its own column
with a caption, close as colophon.

## Score table (devices per beat)

| Beat | Device | Why this one |
|---|---|---|
| I Recognition | `flow` + `in` | quiet open; inbox lines arrive one by one |
| II Tension | `reveal` + `count` | the fee is a change of state; dollars are real |
| III Turn | `parallax` | two document planes at different rates = depth |
| IV The clock (peak) | `pin` + bespoke signature | grammar allows pin (only crossfade type acts are banned); the bill must hold still while it audits itself |
| V Proof | `flow` + `in` + pointer | surface idiom; the button is real and clickable |
| VI Commitment | `reveal` + `count` | quiet resolve; $299 and friends are real figures |

Six device families (≥4). No family twice in a row. Zero `scrub` (no video in a
document world). One `pin`, at the peak only. Hard cuts only, no drift gradients.

## Signature move

**The self-auditing bill.** Bespoke, coded in the page (own `data-rc-*` naming, own
scroll progress reader): line items tick off in sequence, the POD clock runs from 08:00
through the two-free-hour line and stops inside it, the math assembles, and a rotated
DISPUTED stamp lands with $150.00. Not in any device kit; not a parameter change.
