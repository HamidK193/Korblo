-- RevenueCat ist die Quelle bezahlter Berechtigungen. Die Edge Functions
-- übernehmen nur geprüfte Produktionsabos und speichern keine Zahlungsdaten.
create table public.plus_store_entitlements (
  user_id uuid primary key references auth.users (id) on delete cascade,
  valid_until timestamptz,
  requested_at timestamptz not null,
  sync_token uuid
);

alter table public.plus_store_entitlements enable row level security;
revoke all on public.plus_store_entitlements from public, anon, authenticated, service_role;

-- Ein neuer Abgleich ersetzt ältere, noch laufende Abgleiche. Direkte
-- App-Aufrufe werden pro Konto gedrosselt, Webhooks dürfen sofort abgleichen.
create function public.begin_plus_store_sync(p_user uuid, p_webhook boolean)
returns uuid language sql volatile security definer set search_path = '' as $$
  insert into public.plus_store_entitlements as e (user_id, requested_at, sync_token)
  select u.id, clock_timestamp(), gen_random_uuid()
  from auth.users u
  where u.id = p_user and not u.is_anonymous
  on conflict (user_id) do update
  set requested_at = excluded.requested_at, sync_token = excluded.sync_token
  where p_webhook or e.requested_at < excluded.requested_at - interval '10 seconds'
  returning sync_token;
$$;

create function public.finish_plus_store_sync(p_user uuid, p_token uuid, p_valid_until timestamptz)
returns boolean language sql volatile security definer set search_path = '' as $$
  with updated as (
    update public.plus_store_entitlements
    set valid_until = p_valid_until, sync_token = null
    where user_id = p_user and sync_token = p_token
    returning 1
  )
  select exists (select 1 from updated);
$$;

create function public.plus_store_until(p_user uuid)
returns table (valid_until timestamptz)
language sql stable security definer set search_path = '' as $$
  select e.valid_until
  from public.plus_store_entitlements e
  where e.user_id = p_user and e.valid_until > now();
$$;

revoke all on function public.begin_plus_store_sync(uuid, boolean),
  public.finish_plus_store_sync(uuid, uuid, timestamptz), public.plus_store_until(uuid)
from public, anon, authenticated, service_role;
grant execute on function public.begin_plus_store_sync(uuid, boolean),
  public.finish_plus_store_sync(uuid, uuid, timestamptz) to service_role;

create or replace function public.has_plus(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_user is not null and (
    exists (select 1 from public.plus_grant_until(p_user))
    or exists (select 1 from public.plus_store_until(p_user))
    or exists (select 1 from public.plus_open_phase_until())
  );
$$;

create or replace function public.my_plus()
returns jsonb language sql stable security definer set search_path = '' as $$
  select case
    when auth.uid() is null then jsonb_build_object('active', false, 'source', null, 'until', null)
    else coalesce(
      (select jsonb_build_object('active', true, 'source', 'abo', 'until', s.valid_until)
       from public.plus_store_until(auth.uid()) s),
      (select jsonb_build_object('active', true, 'source', 'freigabe', 'until', g.valid_until)
       from public.plus_grant_until(auth.uid()) g),
      (select jsonb_build_object('active', true, 'source', 'testphase', 'until', o.open_until)
       from public.plus_open_phase_until() o),
      jsonb_build_object('active', false, 'source', null, 'until', null)
    )
  end;
$$;
