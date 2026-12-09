-- Gleiche Produkte zusammenführen: catalog_articles.family_key (Marke + Produkt ohne Größe, siehe
-- backend/jobs/product_names.py family_key). Gleiche Größe = Dublette (anderer Barcode), andere Größe = Variante.
-- Die Katalogansicht zeigt family_key und package hinten an; apply_article_names schreibt den Schlüssel
-- und sichert die Originalmarke (automatic_values.source_brand).
alter table public.catalog_articles add column if not exists family_key text;
create index if not exists idx_catalog_articles_family on public.catalog_articles(family_key) where family_key is not null;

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
       ai.gtin is not null as image_ai,
       coalesce(p.extra_categories, '{}'::text[]) as extra_categories,
       -- Produkttyp für „vergleichbar ab …“ bei Artikeln ohne eigenen Preis.
       p.basic_type,
       -- Gibt es gerade einen öffentlichen Preis? Gleiche Regeln wie current_price_observations.
       exists (
         select 1 from public.price_observations po
         where po.article_id = a.id and po.is_public and po.country_code = 'DE' and po.price_basis = 'pack'
           and po.observed_at <= now()
           and (po.valid_until is not null or po.observed_at >= now() - interval '90 days')
           and (po.offer_type = 'regular' or po.valid_until is not null or po.observed_at >= now() - interval '7 days')
           and (po.valid_from is null or po.valid_from <= current_date)
           and (po.valid_until is null or po.valid_until >= current_date)
       ) as has_price,
       -- Gleiches Produkt (andere Barcodes, andere Größen) hat denselben family_key.
       a.family_key,
       a.package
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


-- public_catalog_categories zählt weiter über die Ansicht und bleibt unverändert.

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
    and (categories is null or c.category = any(categories) or c.extra_categories && categories)
    and (subcategories is null or c.subcategory = any(subcategories))
    and ((after_name is null and after_article is null)
         or (c.name, c.article_id) > (after_name, after_article))
    and (input.value in (lower(c.gtin), lower(c.product_id), c.article_id::text)
         or not exists (
           select 1 from words
           where strpos(lower(concat_ws(' ', c.name, c.brand_name)), words.word) = 0
         ))
  -- Alphabetisch wegen des Cursors (name, article_id); „mit Preis zuerst“ sortieren die Apps je Seite.
  order by c.name, c.article_id
  limit (greatest(1, least(coalesce(page_size, 40), 100)) + 1);
$$;

revoke all on function public.catalog_page(text, text[], text, uuid, int, text[]) from public, anon, authenticated;
grant execute on function public.catalog_page(text, text[], text, uuid, int, text[]) to anon, authenticated, service_role;


create or replace function public.apply_article_names(payload jsonb)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  changed integer;
begin
  if jsonb_typeof(payload) <> 'array' or jsonb_array_length(payload) > 500 then
    raise exception 'payload must be an array of at most 500 articles';
  end if;

  with items as (
    select (item->>'id')::uuid as id, item->>'name' as name, nullif(item->>'brand', '') as brand,
           item->>'source_name' as source_name, item->>'source_brand' as source_brand,
           nullif(item->>'family_key', '') as family_key
    from jsonb_array_elements(payload) as item
    where nullif(trim(item->>'name'), '') is not null
  ), updated as (
    update public.catalog_articles a
    set name = left(i.name, 240),
        brand_name = i.brand,
        family_key = i.family_key,
        automatic_values = a.automatic_values || jsonb_strip_nulls(jsonb_build_object(
          'source_name', coalesce(a.automatic_values->>'source_name', i.source_name),
          'source_brand', coalesce(a.automatic_values->>'source_brand', i.source_brand)))
    from items i
    where a.id = i.id
      and (a.name is distinct from left(i.name, 240) or a.brand_name is distinct from i.brand
           or a.family_key is distinct from i.family_key)
    returning a.id, a.product_id, a.name, a.brand_name
  ), observations as (
    update public.price_observations p
    set product_name = u.name, brand_name = u.brand_name
    from updated u
    where p.article_id = u.id and (p.product_name is distinct from u.name or p.brand_name is distinct from u.brand_name)
    returning p.id
  ), products as (
    update public.products pr
    set name = u.name
    from updated u
    where pr.id = u.product_id and pr.id like 'gtin\_%' and pr.name is distinct from u.name
    returning pr.id
  )
  select count(*) into changed from updated;
  return changed;
end;
$$;

revoke all on function public.apply_article_names(jsonb) from public, anon, authenticated;
grant execute on function public.apply_article_names(jsonb) to service_role;
