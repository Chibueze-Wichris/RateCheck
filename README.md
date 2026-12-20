# RateCheck — The Surprise-Fee Catcher

Checks every carrier truck bill against the signed **RateCon** and the **POD**, catches fake
detention/surprise fees, alerts you in Slack, and drafts a proof-backed dispute email — before you pay.

Built for a US freight-broker / UK-haulage **Billing Boss**. Entirely **free-tier** tools and APIs.

## The board's decision (see `board-report.html`)

Five advisers (Matt Pocock, Tech With Tim, Brad Traversy, Andrej Karpathy, Andrew Ng) adjudicated the
stack and architecture:

- **TypeScript end-to-end** — one Next.js app on Vercel (dashboard + landing page + API)
- **Supabase** — Postgres audit trail, Google Auth, pg_cron → pg_net → Edge Function Gmail poller
- **Gemini free tier** reads PDFs behind **Zod schemas** (Vercel AI SDK `generateObject`)
- **Pure audit engine** — LLM extracts, code decides; arithmetic never touches the model
- **Workflow, not agent** — four deterministic steps: read → extract → compare → alert
- **Mock and live share one code path** — fixtures in preview, Gmail on deploy (flip `RATECHECK_MODE`)

## Quick start (preview / mock mode — no keys needed)

```bash
npm install
npm test          # the golden-set eval gate: 10 loads, 20 tests
npm run dev       # http://localhost:3000
```

- `/` — landing page (Free 10-Load Money-Leak Check + pricing)
- `/dashboard` — audited loads, money disputed, Slack alert inbox
- `/dashboard/loads/[id]` — bill vs RateCon vs POD, detention math, dispute draft

Mock mode auto-runs the 10-load synthetic inbox on first visit:
**6 clean · 3 fake fees ($525 disputeable) · 1 legitimate detention** (which must NOT be disputed).

## Architecture

```
                 ┌─────────────── mock (preview) ───────────────┐
                 │ FixtureMailbox (data/golden) → FixtureReader │
                 └────────────────────┬─────────────────────────┘
                                      │  same code path
   live (deploy)                      ▼
┌──────────────┐   envelopes   ┌──────────────────────────┐
│ Gmail poller │ ────────────► │  processEnvelope()       │
│ (Supabase    │  /api/ingest  │  read → extract → compare│
│  Edge Fn)    │               │  → alert + draft         │
└──────────────┘               └────────────┬─────────────┘
        │                                   │
   Gemini (PDF → Bill)              pure audit engine
   Sheets (RateCon / POD)           lib/audit/engine.ts
   Slack webhook (alert)            Zod contracts, no I/O
   Supabase (audit trail)
```

Key invariants:

1. **LLM extracts, code decides** — `auditLoad(bill, rateCon, pod)` is a pure function; the model
   never sees the "is this fee fair" question.
2. **Idempotent by Gmail message ID** — a retried poll tick never double-audits a bill
   (`processed_messages` ledger + eval-proven).
3. **`NEEDS_HUMAN`, never a guess** — detention billed with missing POD timestamps goes to a human.
4. **Dispute drafts are never auto-sent** — the boss approves every email.
5. **Detention rule**: POD arrival → +free hours (default 2, configurable per RateCon) → hours
   rounded up × agreed rate. Billed > allowed → dispute the difference.

## Going live (one deploy step)

Everything below is free tier. Copy `.env.example` → `.env` and fill in:

| Step | What to do |
|---|---|
| 1. Google Cloud | Create a project → enable **Gmail API** + **Sheets API** → OAuth client (Web) with redirect `{APP_URL}/auth/callback`. Get a **refresh token** once (any OAuth playground flow) → `GOOGLE_REFRESH_TOKEN`. |
| 2. Gemini | Create an AI Studio key (free tier) → `GEMINI_API_KEY`. |
| 3. Slack | Create an incoming webhook for `#ratecheck` → `SLACK_WEBHOOK_URL`. |
| 4. Supabase | Create a free project → run `supabase/migrations/0001_init.sql` → deploy `supabase/functions/gmail-poll` with its secrets → schedule the pg_cron job (comment in the migration). |
| 5. Sheets | Put your RateCon/POD sheets in the column format documented in `lib/live/sheets.ts` → set `RATECON_SHEET_ID` / `POD_SHEET_ID`. |
| 6. Flip | `RATECHECK_MODE=live` and deploy to Vercel. |

Then the first live run happens two ways: **"Run inbox audit"** on the dashboard, and the
5-minute scheduled poller.

## Tests (the gate the board insisted on)

```bash
npm test
```

`evals/golden-set.test.ts` proves all 10 loads, the $525 dispute total, the L-1010 legit detention
math (4.5h wait → 3 billable hours), idempotent retries, and rule variants (wrong rate, no
detention terms, custom free hours, missing POD timestamps → `NEEDS_HUMAN`, surprise accessorial).

Regenerate fixtures: `python3 scripts/gen_fixtures.py`.

## Pricing (landing page)

- **US $299/mo** · **UK £249/mo** — up to 500 loads
- **$799–$1,999/mo** — larger teams
- Land the first customers with the **Free 10-Load Money-Leak Check** (forward 10 old bills → see
  exactly what you overpaid → convert)
