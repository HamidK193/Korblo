-- KI-Produktbilder (Packshots): je GTIN höchstens ein freigegebenes Bild.
-- Erzeugt mit einem offenen Bildmodell aus dem Open-Food-Facts-Foto des Artikels
-- (CC BY-SA 3.0, bearbeitet bleibt es CC BY-SA), vom Betreiber einzeln freigegeben.
-- In App und Website mit „KI-Bild“ gekennzeichnet (Transparenzpflicht, EU AI Act Art. 50).
-- Geschrieben wird nur mit service_role (Freigabe-Workflow); lesen dürfen alle, weil die
-- öffentliche Katalog-View mit security_invoker läuft.
create table public.ai_packshots (
  gtin text primary key check (gtin ~ '^[0-9]{8,14}$'),
  image_url text not null check (image_url like 'https://%'),
  thumb_url text not null check (thumb_url like 'https://%'),
  reference_url text not null check (reference_url like 'https://%'),
  model text not null check (nullif(btrim(model), '') is not null),
  approved_at timestamptz not null default now()
);

comment on table public.ai_packshots is
  'Freigegebene KI-Packshots je GTIN. reference_url: Open-Food-Facts-Foto, aus dem das Bild entstand.';

alter table public.ai_packshots enable row level security;
create policy "approved packshots are readable" on public.ai_packshots
  for select to anon, authenticated using (true);
revoke all on public.ai_packshots from public, anon, authenticated, service_role;
grant select on public.ai_packshots to anon, authenticated;
grant select, insert, update, delete on public.ai_packshots to service_role;

-- Öffentlicher Speicher für die Bilddateien; Uploads nur mit service_role.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('packshots', 'packshots', true, 1048576, array['image/jpeg'])
on conflict (id) do nothing;

-- Katalog-View: ein freigegebenes KI-Bild hat Vorrang vor dem geprüften Kundenfoto.
-- Bestehende Spalten bleiben in Name, Typ und Reihenfolge gleich; image_ai kommt hinten dazu.
drop function if exists public.catalog_page(text, text[], text, uuid, int, text[]);

create or replace view public.public_catalog_articles with (security_invoker = true) as
select a.id as article_id, a.product_id, a.gtin, a.name, a.brand_name, a.brand_type,
       p.category, p.package_size,
       coalesce(ai.image_url, approved.image_url) as image_url,
       case when ai.gtin is not null then ai.thumb_url
            when regexp_replace(approved.image_url, '\.(100|200|400|full)\.[a-z]+$', '')
                 = regexp_replace(approved.image_thumb_url, '\.(100|200|400|full)\.[a-z]+$', '')
            then approved.image_thumb_url end as image_thumb_url,
       case when ai.gtin is not null
            then coalesce(o.source_url, 'https://world.openfoodfacts.org/product/' || a.gtin)
            else approved.source_url end as image_source_url,
       case when ai.gtin is not null then 'CC BY-SA 3.0' else approved.image_license end as image_license,
       -- Urheber der Vorlage; dass das Bild mit KI bearbeitet ist, sagt image_ai.
       case when ai.gtin is not null then 'Open Food Facts contributors'
            else approved.image_attribution end as image_attribution,
       o.source_url, coalesce(o.labels_tags, '{}'::text[]) as labels_tags,
       p.subcategory,
       ai.gtin is not null as image_ai
from public.catalog_articles a
join public.products p on p.id = a.product_id
left join public.off_products o on o.gtin = a.gtin
left join public.ai_packshots ai on ai.gtin = a.gtin
left join lateral (
  select o.image_url, o.image_thumb_url, o.source_url, o.image_license, o.image_attribution
  where o.image_reviewed
    and o.image_url like 'https://%'
    and o.source_url like 'https://%'
    and nullif(btrim(o.image_license), '') is not null
    and nullif(btrim(o.image_attribution), '') is not null
) approved on true
where a.review_status = 'verified';

create function public.catalog_page(
  term text default '',
  categories text[] default null,
  after_name text default null,
  after_article uuid default null,
  page_size int default 40,
  subcategories text[] default null
)
returns setof public.public_catalog_articles
language sql stable security invoker
set search_path = ''
as $$
  with input as (
    select lower(btrim(coalesce(term, ''))) as value
  ), words as (
    select w.word from input
    cross join lateral regexp_split_to_table(input.value, '[[:space:]]+') as w(word)
    where w.word <> ''
  )
  select c.*
  from public.public_catalog_articles c, input
  where char_length(input.value) <= 80
    and (categories is null or c.category = any(categories))
    and (subcategories is null or c.subcategory = any(subcategories))
    and ((after_name is null and after_article is null)
         or (c.name, c.article_id) > (after_name, after_article))
    and (input.value in (lower(c.gtin), lower(c.product_id), c.article_id::text)
         or not exists (
           select 1 from words
           where strpos(lower(concat_ws(' ', c.name, c.brand_name)), words.word) = 0
         ))
  order by c.name, c.article_id
  limit (greatest(1, least(coalesce(page_size, 40), 100)) + 1);
$$;

revoke all on function public.catalog_page(text, text[], text, uuid, int, text[]) from public, anon, authenticated;
grant execute on function public.catalog_page(text, text[], text, uuid, int, text[]) to anon, authenticated, service_role;
