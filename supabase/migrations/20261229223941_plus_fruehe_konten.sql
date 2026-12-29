-- Drei Kalendermonate Korblo Plus für bestätigte Konten, die vor dem Start
-- angelegt wurden. Den Startzeitpunkt setzt der Betreiber separat.
create table private.plus_early_access (
  id boolean primary key default true check (id),
  launched_at timestamptz check (isfinite(launched_at)),
  valid_until timestamptz generated always as (
    ((launched_at at time zone 'Europe/Berlin') + interval '3 months') at time zone 'Europe/Berlin'
  ) stored
);

alter table private.plus_early_access enable row level security;
revoke all on private.plus_early_access from public, anon, authenticated, service_role;
insert into private.plus_early_access (id) values (true);

-- Der bestehende Aufruf bleibt für Gruppen, Preisalarme und den Status gleich.
-- Die Abfrage liest höchstens ein Konto, dessen manuelle Freigabe und den Schalter.
create or replace function public.plus_grant_until(p_user uuid)
returns table (granted boolean, valid_until timestamptz)
language sql stable security definer set search_path = '' as $$
  select true, case
    when manual.email is not null and manual.valid_until is null then null
    else greatest(manual.valid_until, early.valid_until)
  end
  from auth.users u
  left join public.plus_grants manual
    on manual.email = lower(u.email)
    and u.email_confirmed_at is not null
    and (manual.valid_until is null or manual.valid_until > now())
  left join private.plus_early_access early
    on early.id
    and early.launched_at <= now() and early.valid_until > now()
    and u.created_at < early.launched_at
    and not u.is_anonymous and u.deleted_at is null
    and (u.email_confirmed_at is not null or u.phone_confirmed_at is not null)
  where u.id = p_user and (manual.email is not null or early.id is true);
$$;

revoke all on function public.plus_grant_until(uuid) from public, anon, authenticated;
grant execute on function public.plus_grant_until(uuid) to service_role;
