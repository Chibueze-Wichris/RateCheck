-- Automatic Gmail audits without clicking the dashboard button.
--
-- One-time setup:
--   1. In Vercel, set CRON_SECRET (Production) to a long random value.
--   2. In Supabase Vault, create a secret named `ratecheck_cron_secret`
--      with the SAME value (Project Settings -> Vault).
--   3. Apply this migration. pg_cron then POSTs /api/audit/run every
--      5 minutes with Authorization: Bearer <CRON_SECRET>.
--      (A Vault secret named `ratecheck_ingest_secret` matching
--      INGEST_SHARED_SECRET also works, because the endpoint accepts it.)
--
-- The endpoint is idempotent: already-processed Gmail messages are skipped.

create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.unschedule(jobid)
from cron.job
where jobname = 'ratecheck-gmail-audit';

select cron.schedule(
  'ratecheck-gmail-audit',
  '*/5 * * * *',
  $job$
    select net.http_post(
      url := 'https://ratecheck-wichriswealth-1859.vercel.app/api/audit/run',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', coalesce(
          (select 'Bearer ' || decrypted_secret
             from vault.decrypted_secrets
             where name = 'ratecheck_cron_secret'),
          (select 'Bearer ' || decrypted_secret
             from vault.decrypted_secrets
             where name = 'ratecheck_ingest_secret'),
          ''
        )
      ),
      body := '{}'::jsonb,
      timeout_milliseconds := 280000
    );
  $job$
);
