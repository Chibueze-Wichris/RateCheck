-- RateCheck — initial schema (Supabase free tier)
-- Apply with: supabase db push  (or paste into the SQL editor)

-- Full audit trail: one row per audited bill, record stored as JSONB
create table if not exists audits (
  id          text primary key,
  load_id     text not null,
  message_id  text not null,
  audited_at  timestamptz not null,
  payload     jsonb not null,
  created_at  timestamptz not null default now()
);
create index if not exists audits_message_id_idx on audits (message_id);
create index if not exists audits_audited_at_idx on audits (audited_at desc);

-- Idempotency ledger: a retried poll tick never double-audits a bill
create table if not exists processed_messages (
  message_id   text primary key,
  processed_at timestamptz not null default now()
);

-- One-time Gmail OAuth credentials per connected inbox
create table if not exists gmail_tokens (
  user_id       text primary key,
  refresh_token text not null,
  history_id    text,
  updated_at    timestamptz not null default now()
);

-- ── Scheduled Gmail poller (pg_cron → pg_net → Edge Function) ─────────────
-- Free tier supports pg_cron + pg_net. Run once after deploying
-- supabase/functions/gmail-poll and setting its secrets:
--
--   select cron.schedule(
--     'ratecheck-gmail-poll',
--     '*/5 * * * *',
--     $sql$
--       select net.http_post(
--         url     := 'https://<PROJECT-REF>.supabase.co/functions/v1/gmail-poll',
--         headers := jsonb_build_list(
--           ('Content-Type', 'application/json'),
--           ('Authorization', 'Bearer <SERVICE-ROLE-KEY>')
--         ),
--         body    := '{}'::jsonb
--       ) as request_id;
--     $sql$
--   );
--
-- Unscheduling: select cron.unschedule('ratecheck-gmail-poll');
