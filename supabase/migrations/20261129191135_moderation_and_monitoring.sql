-- 2026-11-29: Service-only moderation RPC and database usage.
create or replace function public.moderate_price_report(
  p_report uuid, p_decision text, p_reviewer text default 'manual', p_note text default null)
returns uuid
language sql security invoker set search_path = '' as $$
  select private.moderate_price_report(p_report, p_decision, p_reviewer, p_note);
$$;
revoke all on function public.moderate_price_report(uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.moderate_price_report(uuid, text, text, text) to service_role;

create or replace function private.get_db_usage()
returns table (
  db_bytes bigint, price_observations bigint, price_reports_unverified bigint,
  oldest_unverified_at timestamptz)
language sql security definer set search_path = '' as $$
  select pg_catalog.pg_database_size(pg_catalog.current_database()),
         (select count(*) from public.price_observations), count(*), min(r.created_at)
    from public.price_reports r where r.status = 'unverified';
$$;
revoke all on function private.get_db_usage() from public, anon, authenticated;
grant usage on schema private to service_role;
grant execute on function private.get_db_usage() to service_role;

create or replace view public.db_usage with (security_invoker = true) as
select * from private.get_db_usage();
revoke all on public.db_usage from public, anon, authenticated, service_role;
grant select on public.db_usage to service_role;
comment on view public.db_usage is 'Service-only database size and moderation queue totals.';
