-- RateCheck — per-user audit ownership
-- Every audit belongs to the Supabase user whose action created it
-- (Google, email/password, or magic-link sign-in all resolve to the same
-- auth user id). App reads/writes go through the service-role key with
-- app-level scoping on this column; RLS below is defense-in-depth so the
-- anon/authenticated keys can never read another user's rows directly
-- via PostgREST.

alter table audits
  add column if not exists user_id uuid references auth.users (id) on delete set null;

create index if not exists audits_user_id_idx on audits (user_id);

-- Backfill pre-ownership rows only when there is exactly one auth user to
-- attribute them to (true for the current production project); with several
-- users the rows stay unowned ("system" audits, visible to signed-in users).
update audits
set user_id = (select id from auth.users order by created_at asc limit 1)
where user_id is null
  and (select count(*) from auth.users) = 1;

alter table audits enable row level security;

drop policy if exists audits_select_own on audits;
create policy audits_select_own on audits
  for select to authenticated
  using (user_id is null or user_id = auth.uid());

drop policy if exists audits_insert_own on audits;
create policy audits_insert_own on audits
  for insert to authenticated
  with check (user_id = auth.uid());

drop policy if exists audits_update_own on audits;
create policy audits_update_own on audits
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists audits_delete_own on audits;
create policy audits_delete_own on audits
  for delete to authenticated
  using (user_id = auth.uid());
