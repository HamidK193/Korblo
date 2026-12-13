-- Aufrufe von Partner-Seiten zählen, ohne Tracking (docs/marketing/partner-vor-ort.md, „Messen“).
-- Nur eine Tagessumme je Seite: keine IP-Adresse, keine Kennung, kein Cookie, kein Browser-Merkmal.
-- Die Seite (z. B. korblo.de/cafe) ruft beim Öffnen public.count_page_view('cafe') auf.
--
-- Vertrag:
-- * public.page_view_counts: (page, day) → views. Clients lesen und schreiben die Tabelle nicht;
--   auswerten nur mit der service_role (Supabase-Dashboard oder Workflow).
-- * public.count_page_view(p_page): +1 für heute (Europe/Berlin). Erlaubte Seiten: 'cafe' und
--   Partner-Seiten 'p/<Nummer>'. Andere Namen werden ohne Fehler ignoriert.
--
-- Nur additiv bzw. create or replace.

create table if not exists public.page_view_counts (
  page text not null check (page ~ '^(cafe|p/[0-9]{1,4})$'),
  day date not null,
  views integer not null default 0 check (views >= 0),
  primary key (page, day)
);

comment on table public.page_view_counts is
  'Aufrufe je Partner-Seite und Tag, ohne personenbezogene Daten (nur Tagessumme).';

alter table public.page_view_counts enable row level security;
revoke all on public.page_view_counts from public, anon, authenticated;
grant select, insert, update, delete on public.page_view_counts to service_role;

create or replace function public.count_page_view(p_page text)
returns void
language sql volatile security definer set search_path = '' as $$
  insert into public.page_view_counts (page, day, views)
  select p_page, (now() at time zone 'Europe/Berlin')::date, 1
  where p_page ~ '^(cafe|p/[0-9]{1,4})$'
  on conflict (page, day) do update set views = public.page_view_counts.views + 1;
$$;

revoke all on function public.count_page_view(text) from public;
grant execute on function public.count_page_view(text) to anon, authenticated, service_role;
