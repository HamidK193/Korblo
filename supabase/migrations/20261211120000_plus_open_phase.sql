-- Testphase: Korblo Plus für alle angemeldeten Konten, bis die Bezahlschranke kommt
-- (Betreiberentscheidung 11.12.2026: „in der Testversion soll Plus jeder haben, danach Paywall“).
--
-- Vertrag:
-- * public.plus_open_phase: genau eine Zeile. enabled = true schaltet Plus für jedes Konto frei;
--   open_until (optional) beendet die Phase automatisch zu diesem Zeitpunkt.
-- * public.has_plus(user) ist wahr bei Freigabe (plus_grants) ODER offener Testphase. Damit gelten
--   auch die Gruppen-Grenzen (household_has_plus) und Preisalarme ohne Änderung als Plus.
-- * public.my_plus(): eine persönliche Freigabe geht vor; sonst während der Testphase
--   {"active": true, "source": "testphase", "until": open_until}. Ältere Apps lesen jede Quelle
--   außer "abo" als Freigabe ohne Abo und zeigen Plus damit als aktiv.
-- * Umschalten nur über die Management API: Workflow plus-grants.yml, Modi testphase-an/-aus.
--
-- Nur additiv bzw. create or replace.

create table if not exists public.plus_open_phase (
  id boolean primary key default true check (id),
  enabled boolean not null default false,
  open_until timestamptz,
  note text not null default '' check (char_length(note) <= 80),
  updated_at timestamptz not null default now()
);

alter table public.plus_open_phase enable row level security;
revoke all on public.plus_open_phase from anon, authenticated;
grant select, insert, update on public.plus_open_phase to service_role;

-- Start: Testphase an, ohne Enddatum.
insert into public.plus_open_phase (id, enabled, note)
values (true, true, 'Testphase vor der Bezahlschranke')
on conflict (id) do nothing;

-- Offene Testphase gerade aktiv? Liefert eine Zeile mit dem Ende (null = bis auf Weiteres).
create or replace function public.plus_open_phase_until()
returns table (open_until timestamptz)
language sql stable security definer set search_path = '' as $$
  select p.open_until
  from public.plus_open_phase p
  where p.enabled and (p.open_until is null or p.open_until > now())
  limit 1;
$$;

create or replace function public.has_plus(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_user is not null and (
    exists (select 1 from public.plus_grant_until(p_user))
    or exists (select 1 from public.plus_open_phase_until())
  );
$$;

create or replace function public.my_plus()
returns jsonb language sql stable security definer set search_path = '' as $$
  select case
    when auth.uid() is null then jsonb_build_object('active', false, 'source', null, 'until', null)
    else coalesce(
      (select jsonb_build_object('active', true, 'source', 'freigabe', 'until', g.valid_until)
       from public.plus_grant_until(auth.uid()) g),
      (select jsonb_build_object('active', true, 'source', 'testphase', 'until', o.open_until)
       from public.plus_open_phase_until() o),
      jsonb_build_object('active', false, 'source', null, 'until', null)
    )
  end;
$$;

revoke all on function public.plus_open_phase_until() from public, anon, authenticated;
revoke all on function public.has_plus(uuid) from public, anon, authenticated;
revoke all on function public.my_plus() from public, anon;
grant execute on function public.plus_open_phase_until() to service_role;
grant execute on function public.has_plus(uuid) to service_role;
grant execute on function public.my_plus() to authenticated, service_role;
