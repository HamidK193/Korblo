-- Produkte ohne Preis: Die Katalogansicht sagt, ob ein Artikel gerade einen öffentlichen Preis hat (has_price),
-- und nennt seinen Produkttyp (basic_type), damit die Apps „vergleichbar ab …“ aus den Basics zeigen können.
-- Bestehende Spalten bleiben gleich; die neuen kommen hinten dazu.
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
       ) as has_price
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
