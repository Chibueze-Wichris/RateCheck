# RateCheck — The Surprise-Fee Catcher

An **AI integration for Slack, Gmail and Google Sheets**. Carrier bills land in `#ratecheck`
(or the Gmail inbox), Gemini reads the PDF, **auditable rules** check it against the signed RateCon
and POD, and the verdict card lands in the Slack thread — with a one-click **Approve & send dispute**
button that fires the proof-backed reply to the carrier.

Built for a US freight-broker / UK-haulage **Billing Boss**.

**The rule of the house:** the AI reads and explains; **the rules decide the dollars**.

## The loop

```
Carrier bill lands in #ratecheck (upload / forwarded email)   …or Gmail poller
        ↓
Gemini reads the PDF → typed Bill (Zod-guarded)
        ↓
Pure rules audit vs RateCon (Google Sheets) + POD   ← LLM never judges fairness
        ↓
Thread reply: verdict card — disputed $, detention math, evidence
        ↓
Boss clicks "Approve & send dispute" → Gmail reply goes to the carrier
```

Everything also surfaces on the web side: the **dashboard** (audit console + alert inbox) and the
**landing page** (Free 10-Load Money-Leak Check, $299/£249 pricing).

## Quick start (preview — simulated Slack, no credentials)

```bash
npm install
npm test          # eval gate: golden set + approval lifecycle (24 tests)
npm run dev       # http://localhost:3000
```

- **`/slack`** — the simulated `#ratecheck` channel: 10 bills, verdict cards, working Approve button
- **`/dashboard`** — audited loads, money disputed, alert inbox
- **`/dashboard/loads/[id]`** — bill vs RateCon vs POD, detention math, dispute draft
- **`/`** — landing page

The preview auto-runs the fixture inbox: **6 clean · 3 fake fees ($525 disputeable) · 1 legitimate
detention** (which must NOT be disputed).

## Architecture

```
            ┌───────────── mock (preview) ─────────────┐
            │ FixtureMailbox (data/golden) + simulated │
            │ #ratecheck channel + mock approve        │
            └──────────────────┬───────────────────────┘
                               │ same processEnvelope() code path
 live (deploy)                ▼
┌──────────────┐  events   ┌──────────────────────────┐
│ Slack app    │ ────────► │ read → extract (Gemini)  │
│ Events API   │           │ → compare (pure rules)   │
│ /interactions│ ◄──────── │ → verdict card + approval│
└──────────────┘  button   └────────────┬─────────────┘
       │                                │
   Gmail send (post-approval)    pure audit engine
   Sheets (RateCon/POD)          lib/audit/engine.ts
   Supabase (audit trail)        Zod contracts, no I/O
```

Key invariants:

1. **LLM extracts, code decides** — `auditLoad(bill, rateCon, pod)` is pure; the model never sees
   the "is this fee fair" question.
2. **Idempotent by message ID** (Gmail or Slack file) — a retried event never double-audits.
3. **`NEEDS_HUMAN`, never a guess** — detention billed with missing POD timestamps goes to a human.
4. **Email only after human approval** — `approveDispute()` is the single send path, and it's
   triggered by a person clicking a button.
5. **Detention rule**: POD arrival → +free hours (default 2, configurable per RateCon) → hours
   rounded up × agreed rate. Billed > allowed → dispute the difference.

## Going live

| Step | What to do |
|---|---|
| 1. Slack app | api.slack.com → create app → enable **Events API** (`url_verification`, `file_shared`, `message`) + **Interactivity** → bot subscribes to `#ratecheck` → set `SLACK_SIGNING_SECRET`, `SLACK_BOT_TOKEN`, `SLACK_CHANNEL_ID` |
| 2. Google Cloud | project → enable **Gmail API** + **Sheets API** → OAuth client (Web, redirect `{APP_URL}/auth/callback`) → refresh token with `gmail.send` scope → `GOOGLE_*` vars |
| 3. Gemini | AI Studio key → `GEMINI_API_KEY` |
| 4. Supabase | free project → run `supabase/migrations/0001_init.sql` → deploy `supabase/functions/gmail-poll` → schedule pg_cron (comment in the migration) |
| 5. Sheets | RateCon/POD columns per `lib/live/sheets.ts` → `RATECON_SHEET_ID` / `POD_SHEET_ID` |
| 6. Flip | `RATECHECK_MODE=live`, deploy to Vercel, point the Slack app's Events URL at `{APP_URL}/api/slack/events` and Interactivity at `{APP_URL}/api/slack/interactions` |

Slack request signatures are verified (`lib/slack/signature.ts`), and the simulated preview and the
live channel render from the **same audit record** — the card and the button are the same data.

## Tests

```bash
npm test
```

- `evals/golden-set.test.ts` — all 10 loads, the $525 dispute total, L-1010 legit math
  (4.5h wait → 3 billable hours → $225), idempotent retries, rule variants
  (wrong rate, no terms, custom free hours, missing POD → `NEEDS_HUMAN`, surprise accessorial)
- `evals/approval.test.ts` — thread replies on every bill, approval only on fake fees,
  send-once idempotency, refusal for clean/unknown records

Regenerate fixtures: `python3 scripts/gen_fixtures.py`

## Pricing (landing page)

- **US $299/mo** · **UK £249/mo** — up to 500 loads
- **$799–$1,999/mo** — larger teams
- Land first customers with the **Free 10-Load Money-Leak Check**

Board decision report: `board-report.html`
