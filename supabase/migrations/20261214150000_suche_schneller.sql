-- Schnellere Suche und Kategorien (Auftrag der Koordination 14.12.2026, „SOFORT: catalog_page … 57014“).
-- Abfragepläne (Diagnose als anon, 14.12.): catalog_page baute die ganze Sicht public_catalog_articles (28.000 Artikel
-- mit off_products und Bild-Joins) zweimal auf, einmal für die Treffer und einmal, um die 41 Zeilen der Seite
-- anzureichern; has_price lief für jeden Artikel. public_catalog_categories las die ganze Sicht samt Bildern, um
-- Kategorien zu zählen.
-- 1. Index auf catalog_articles.gtin. Ein Barcode (8–14 Ziffern) sucht nur noch genaue GTIN-Treffer über den Index.
-- 2. Treffer kommen direkt aus catalog_articles + products (gleiche Artikel wie die Sicht: geprüft, mit Produkt);
--    has_price nur für Treffer und nur, wenn er gebraucht wird; die Seite holt ihre Zeilen einzeln aus der Sicht.
-- 3. public_catalog_categories zählt über catalog_articles + products ohne Bild-Joins; Spalten bleiben gleich.
-- Parameter, Reihenfolge, Cursor und Rückgabe wie 20261214130000_suche_nur_mit_preis.sql.

create index if not exists idx_catalog_articles_gtin on public.catalog_articles(gtin) where gtin is not null;

create or replace function public.catalog_page(
  term text default '',
  categories text[] default null,
  after_name text default null,
  after_article uuid default null,
  page_size int default 40,
  subcategories text[] default null,
  only_priced boolean default false
)
returns setof public.public_catalog_articles
language sql stable security invoker
set search_path = ''
as $$
  with input as (
    select lower(btrim(coalesce(term, ''))) as value
  ), words as materialized (
    -- Wie die Namen zerlegt („Coca-Cola“ → coca, cola). Die Teile bestehen nur aus Buchstaben
    -- und Ziffern und sind deshalb ohne Maskierung sicher im regulären Ausdruck.
    select w.word,
           '(^|[^[:alnum:]])' || w.word as word_start,
           '[[:alnum:]]{3}' || w.word || '[ns]?([^[:alnum:]]|$)' as word_end,
           '(^|[^[:alnum:]])' || w.word || '([^[:alnum:]]|$)' as whole_word
    from input
    cross join lateral regexp_split_to_table(input.value, '[^[:alnum:]]+') as w(word)
    where w.word <> ''
  ), basic_types as materialized (
    -- Produkttypen (Basics), deren Name zu allen Suchwörtern passt, z. B. „milch“ → Milch 3,5 % und 1,5 %.
    select t.id
    from public.product_types t
    where exists (select 1 from words)
      and not exists (select 1 from words w where lower(t.name) !~ w.word_start)
  ), candidates as not materialized (
    -- Dieselben Artikel wie public_catalog_articles (geprüfte Katalogartikel mit Produkt), aber ohne Bild-Joins.
    -- Barcode (8–14 Ziffern): nur genaue Treffer über idx_catalog_articles_gtin; sonst alle.
    select a.id as article_id, a.name, a.brand_name, a.gtin, a.product_id, p.basic_type
    from public.catalog_articles a
    join public.products p on p.id = a.product_id
    where a.review_status = 'verified'
      and (select value from input) !~ '^[0-9]{8,14}$'
      and (categories is null or p.category = any(categories) or coalesce(p.extra_categories, '{}'::text[]) && categories)
      and (subcategories is null or p.subcategory = any(subcategories))
    union all
    select a.id, a.name, a.brand_name, a.gtin, a.product_id, p.basic_type
    from public.catalog_articles a
    join public.products p on p.id = a.product_id
    where a.review_status = 'verified'
      and (select value from input) ~ '^[0-9]{8,14}$'
      and a.gtin = (select value from input)
      and (categories is null or p.category = any(categories) or coalesce(p.extra_categories, '{}'::text[]) && categories)
      and (subcategories is null or p.subcategory = any(subcategories))
  ), scored as not materialized (
    -- hit 0: alle Suchwörter am Wortanfang (oder genaue GTIN/ID), 1: mindestens eines nur am Wortende,
    -- 2: kein Treffer (wie bisher).
    select c.article_id, c.name, c.basic_type, input.value as value, lower(c.name) as lower_name,
           case when input.value in (lower(c.gtin), lower(c.product_id), c.article_id::text) then 0
                else coalesce((
                  select max(case when strpos(t.haystack, w.word) = 0 then 2
                                  when t.haystack ~ w.word_start then 0
                                  when t.haystack ~ w.word_end then 1
                                  else 2 end)
                  from words w
                ), 0) end as hit,
           input.value in (lower(c.gtin), lower(c.product_id), c.article_id::text) as exact
    from candidates c
    cross join input
    cross join lateral (select lower(concat_ws(' ', c.name, c.brand_name)) as haystack) t
    where char_length(input.value) <= 80
  ), hits as not materialized (
    -- „Hat Preis“ nur für Treffer und nur, wenn er gebraucht wird (Suchwort oder only_priced); gleiche Regeln
    -- wie public_catalog_articles.has_price.
    select s.*,
           case when s.value = '' and not coalesce(only_priced, false) then true
                else exists (
             select 1 from public.price_observations po
             where po.article_id = s.article_id and po.is_public and po.country_code = 'DE' and po.price_basis = 'pack'
               and po.observed_at <= now()
               and (po.valid_until is not null or po.observed_at >= now() - interval '90 days')
               and (po.offer_type = 'regular' or po.valid_until is not null or po.observed_at >= now() - interval '7 days')
               and (po.valid_from is null or po.valid_from <= current_date)
               and (po.valid_until is null or po.valid_until >= current_date)) end as has_price
    from scored s
    where s.hit < 2
  ), ranked as not materialized (
    select s.article_id, s.name,
           case when s.value = '' then 0
                when s.exact or s.basic_type in (select id from basic_types) then 0
                when strpos(s.lower_name, s.value) = 1 then 1
                when not exists (select 1 from words w where s.lower_name !~ w.whole_word) then 2
                else 3 end as rank,
           -- Mit Preis zuerst (0), ohne Suchwort zählt nur der Name.
           case when s.value = '' or s.has_price then 0 else 1 end as no_price
    from hits s
    where not coalesce(only_priced, false) or s.has_price
  ), cursor_key as (
    select k.rank, k.no_price from ranked k where k.article_id = after_article limit 1
  ), page as (
    select r.article_id, r.name, r.rank, r.no_price
    from ranked r
    where (after_name is null and after_article is null)
       or (r.rank, r.no_price, r.name, r.article_id) > (
            coalesce((select rank from cursor_key), 0),
            coalesce((select no_price from cursor_key), 0),
            after_name, after_article)
    order by r.rank, r.no_price, r.name, r.article_id
    limit (greatest(1, least(coalesce(page_size, 40), 100)) + 1)
  )
  -- Nur die Artikel der Seite aus der Katalogansicht holen (je Artikel über den Primärschlüssel), nicht die ganze
  -- Ansicht mit allen Bild-Joins aufbauen.
  select c.*
  from page
  cross join lateral (
    select v.* from public.public_catalog_articles v where v.article_id = page.article_id
  ) c
  order by page.rank, page.no_price, page.name, page.article_id;
$$;

revoke all on function public.catalog_page(text, text[], text, uuid, int, text[], boolean) from public, anon, authenticated;
grant execute on function public.catalog_page(text, text[], text, uuid, int, text[], boolean) to anon, authenticated, service_role;

create or replace view public.public_catalog_categories with (security_invoker = true) as
with articles as (
  -- Dieselben Artikel wie public_catalog_articles, nur die Kategorie-Spalten.
  select p.category, coalesce(p.extra_categories, '{}'::text[]) as extra_categories
  from public.catalog_articles a
  join public.products p on p.id = a.product_id
  where a.review_status = 'verified'
), memberships as (
  select a.category from articles a
  union all
  select extra.category
  from articles a
  cross join lateral unnest(a.extra_categories) as extra(category)
  where extra.category is distinct from a.category
)
select m.category, count(*) as article_count,
       (select c.id from public.catalog_categories c
        where c.parent_id is null and c.name = m.category order by c.id limit 1) as category_id,
       coalesce((select c.position from public.catalog_categories c
                 where c.parent_id is null and c.name = m.category order by c.id limit 1), 999) as position
from memberships m
group by m.category;
