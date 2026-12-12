-- Markt-Logos nur noch aus der Datenbank (Betreiberentscheidung 12.12.2026): Website, Android- und
-- iPhone-App bringen keine Logos mehr mit. Je Kette ein quadratisches Logo im öffentlichen Bucket logos.
-- Quelle der Wahrheit: data/chain_logos/<kette>.png; geschrieben nur vom Workflow „Publish chain logos“
-- (publish_chain_logos.py, service_role). Ohne Eintrag zeigen die Apps das Kürzel in Kettenfarbe.
create table if not exists public.chain_logos (
  chain_id text primary key check (chain_id ~ '^[a-z0-9_]+$'),
  logo_url text not null check (logo_url like 'https://%'),
  updated_at timestamptz not null default now()
);

comment on table public.chain_logos is
  'Logo je Marktkette (Kennung wie in data/chains.json); Apps und Website laden Markt-Logos nur von hier.';

alter table public.chain_logos enable row level security;
drop policy if exists "chain logos are readable" on public.chain_logos;
create policy "chain logos are readable" on public.chain_logos
  for select to anon, authenticated using (true);
revoke all on public.chain_logos from public, anon, authenticated, service_role;
grant select on public.chain_logos to anon, authenticated;
grant select, insert, update, delete on public.chain_logos to service_role;

-- Öffentlicher Bucket für die Logos; schreiben darf nur die service_role (keine Policy für Clients).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('logos', 'logos', true, 262144, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update
  set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
