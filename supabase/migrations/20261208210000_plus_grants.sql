-- Korblo Plus ohne Abo: Betreiberkonto und Testkonten (Plan: docs/MONETARISIERUNG.md).
--
-- Vertrag:
-- * public.plus_grants: eine Zeile je E-Mail-Adresse (klein geschrieben), optional befristet
--   (valid_until null = unbefristet). Die Adresse darf schon eingetragen sein, bevor das Konto
--   existiert; Plus gilt, sobald sich jemand mit dieser bestätigten Adresse anmeldet.
-- * Pflege nur mit der Service-Rolle bzw. über die Management API
--   (Workflow .github/workflows/plus-grants.yml). Angemeldete Nutzer sehen die Tabelle nicht.
-- * public.has_plus(user) für Server-Funktionen (z. B. spätere Gruppen-Grenzen),
--   public.my_plus() für die App: {"active": bool, "source": "freigabe" | null, "until": timestamptz | null}.
-- * Abos (RevenueCat) kommen später als zweite Quelle in dieselben Funktionen.
--
-- Nur additiv bzw. create or replace.

create table if not exists public.plus_grants (
  email text primary key
    check (email = lower(email) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(email) <= 254),
  note text not null default '' check (char_length(note) <= 80),
  valid_until timestamptz,
  created_at timestamptz not null default now()
);

alter table public.plus_grants enable row level security;
revoke all on public.plus_grants from anon, authenticated;
grant select, insert, update, delete on public.plus_grants to service_role;

-- Gültige Freigabe für ein Konto (nur bestätigte Adressen), sonst null.
create or replace function public.plus_grant_until(p_user uuid)
returns table (granted boolean, valid_until timestamptz)
language sql stable security definer set search_path = '' as $$
  select true, g.valid_until
  from auth.users u
  join public.plus_grants g on g.email = lower(u.email)
  where u.id = p_user
    and u.email_confirmed_at is not null
    and (g.valid_until is null or g.valid_until > now())
  limit 1;
$$;

create or replace function public.has_plus(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.plus_grant_until(p_user));
$$;

create or replace function public.my_plus()
returns jsonb language sql stable security definer set search_path = '' as $$
  select case
    when auth.uid() is null then jsonb_build_object('active', false, 'source', null, 'until', null)
    else coalesce(
      (select jsonb_build_object('active', true, 'source', 'freigabe', 'until', g.valid_until)
       from public.plus_grant_until(auth.uid()) g),
      jsonb_build_object('active', false, 'source', null, 'until', null)
    )
  end;
$$;

revoke all on function public.plus_grant_until(uuid) from public, anon, authenticated;
revoke all on function public.has_plus(uuid) from public, anon, authenticated;
revoke all on function public.my_plus() from public, anon;
grant execute on function public.plus_grant_until(uuid) to service_role;
grant execute on function public.has_plus(uuid) to service_role;
grant execute on function public.my_plus() to authenticated, service_role;
