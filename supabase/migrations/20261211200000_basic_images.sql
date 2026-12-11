-- KI-Bilder der Basics-Typen nur noch aus der Datenbank (Betreiberentscheidung 11.12.2026): keine
-- eingebauten Bilder mehr in Website, Android- und iPhone-App. Je Basics-Typ ein freigegebenes Bild im
-- öffentlichen Bucket packshots (ki/basic-<typ>-r<lauf>.jpg mit 800 px, -400.jpg für Karten).
-- Quelle der Wahrheit: data/basic_images.json; geschrieben nur vom Freigabe-Workflow
-- (publish_packshots.py, service_role).
create table if not exists public.basic_images (
  basic_type text primary key references public.product_types(id) on delete cascade,
  image_url text not null check (image_url like 'https://%'),
  thumb_url text not null check (thumb_url like 'https://%'),
  model text not null check (nullif(btrim(model), '') is not null),
  approved_at timestamptz not null default now()
);

comment on table public.basic_images is
  'Freigegebenes KI-Bild je Basics-Typ (ohne Marke, wie im Laden); die Apps laden Basics-Bilder nur von hier.';

alter table public.basic_images enable row level security;
drop policy if exists "basic images are readable" on public.basic_images;
create policy "basic images are readable" on public.basic_images
  for select to anon, authenticated using (true);
revoke all on public.basic_images from public, anon, authenticated, service_role;
grant select on public.basic_images to anon, authenticated;
grant select, insert, update, delete on public.basic_images to service_role;
