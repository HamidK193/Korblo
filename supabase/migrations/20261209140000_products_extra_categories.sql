-- Kategorien Dezember 2026 (data/categories.json, docs/KATEGORIEN.md):
-- 1. products.extra_categories: weitere Gänge, in denen ein Artikel zusätzlich erscheint
--    (vegane Käsealternative auch unter „Käse“, Nuss-Nougat-Creme auch unter „Süßes & Snacks“).
--    Werte sind Kategorienamen wie products.category. Genau berechnet werden sie von
--    backend/jobs/recategorize_products.py; hier gibt es nur eine grobe Erstbefüllung.
-- 2. „Vorratsschrank“ heißt „Kochen & Backen“ (Kennung vorrat bleibt).
-- 3. Getränke beginnen mit Wasser: „Wasser still“, „Wasser mit Kohlensäure“, „Wasser mit Geschmack“,
--    dann „Saft & Schorle“ (vorher „Saft & Smoothies“), Limonade & Softdrinks, Bier, Wein & Sekt, Spirituosen.
-- 4. public_catalog_articles bekommt extra_categories als letzte Spalte; der Kategorie-Filter von
--    catalog_page und die Zählung in public_catalog_categories berücksichtigen Haupt- und weitere Gänge.

-- 1. Spalte ------------------------------------------------------------------------------------
alter table public.products add column if not exists extra_categories text[] not null default '{}'::text[];
grant select (extra_categories) on public.products to anon, authenticated;

-- 2./3. Kategorienliste ------------------------------------------------------------------------
update public.catalog_categories set name = 'Kochen & Backen' where id = 'vorrat';

-- Erst die alte Unterkategorie entfernen, damit (parent_id, name) eindeutig bleibt.
delete from public.catalog_categories where id = 'getraenke/wasser';
insert into public.catalog_categories (id, name, parent_id, position) values
  ('getraenke/wasser-still', 'Wasser still', 'getraenke', 0),
  ('getraenke/wasser-sprudel', 'Wasser mit Kohlensäure', 'getraenke', 1),
  ('getraenke/wasser-geschmack', 'Wasser mit Geschmack', 'getraenke', 2),
  ('getraenke/saft', 'Saft & Schorle', 'getraenke', 3),
  ('getraenke/softdrinks', 'Limonade & Softdrinks', 'getraenke', 4),
  ('getraenke/bier', 'Bier', 'getraenke', 5),
  ('getraenke/wein-sekt', 'Wein & Sekt', 'getraenke', 6),
  ('getraenke/spirituosen', 'Spirituosen', 'getraenke', 7)
on conflict (id) do update set name = excluded.name, parent_id = excluded.parent_id, position = excluded.position;

-- Produkte grob umhängen, damit Website und Apps sofort stimmen.
update public.products set category = 'Kochen & Backen' where category = 'Vorratsschrank';
update public.retailer_offers set category = 'Kochen & Backen' where category = 'Vorratsschrank';
update public.products set subcategory = 'Saft & Schorle'
where category = 'Getränke' and subcategory = 'Saft & Smoothies';

update public.products
set subcategory = case
      when name ~* 'kokos ?wasser|coconut water|schorle|saft' then 'Saft & Schorle'
      when name ~* 'geschmack|aroma|fruity|vitamin|zitrone|limette|lemon|apfel|pfirsich|kirsch|beere|grapefruit|mango|orange|ingwer|holunder|h2o|pro ?aqua|boneau|focus'
        then 'Wasser mit Geschmack'
      when name ~* '(^|[^a-zäöüß])(still|stilles|naturell|naturelle|natur)([^a-zäöüß]|$)|ohne kohlens|volvic|evian|vittel'
        then 'Wasser still'
      else 'Wasser mit Kohlensäure'
    end
where category = 'Getränke' and subcategory = 'Wasser';

-- Standardprodukte wie in data/standard_products.json.
update public.products set subcategory = 'Wasser still' where id = 'water_15l';
update public.products set subcategory = 'Wasser mit Kohlensäure' where id = 'water_sparkling_15l';

-- Erstbefüllung der weiteren Gänge (der Neuzuordnungs-Job rechnet sie danach genau).
update public.products set extra_categories = array['Fleisch, Wurst & Fisch']
where category = 'Vegetarisch & vegan' and subcategory = 'Fleisch- & Wurstersatz';
update public.products set extra_categories = array['Milch, Molkerei & Eier']
where category = 'Vegetarisch & vegan' and subcategory = 'Pflanzendrinks';
update public.products
set extra_categories = case
      when name ~* 'käse|kaese|cheese|gouda|cheddar|mozzarella|feta|parmesan|camembert|scheiben|gerieben|reibe|style'
        then array['Käse']
      else array['Milch, Molkerei & Eier']
    end
where category = 'Vegetarisch & vegan' and subcategory = 'Vegane Käse- & Joghurtalternativen';
update public.products set extra_categories = array['Süßes & Snacks']
where category = 'Frühstück' and subcategory = 'Aufstriche, Honig & Marmelade'
  and name ~* 'nutella|nuss-?nougat|nougat ?creme|schoko-?creme|schokoladencreme|nuss-?creme|haselnuss-?creme|kakao-?creme|pistazien ?[ck]reme';

-- 4. Ansichten und Katalogsuche ----------------------------------------------------------------
-- Bestehende Spalten bleiben in Name, Typ und Reihenfolge gleich; extra_categories kommt hinten dazu.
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
       coalesce(p.extra_categories, '{}'::text[]) as extra_categories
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

-- Ein Artikel zählt in seinem Hauptgang und in jedem weiteren Gang, genau wie ihn catalog_page findet.
create or replace view public.public_catalog_categories with (security_invoker = true) as
with memberships as (
  select a.category from public.public_catalog_articles a
  union all
  select extra.category
  from public.public_catalog_articles a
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
  order by c.name, c.article_id
  limit (greatest(1, least(coalesce(page_size, 40), 100)) + 1);
$$;

revoke all on function public.catalog_page(text, text[], text, uuid, int, text[]) from public, anon, authenticated;
grant execute on function public.catalog_page(text, text[], text, uuid, int, text[]) to anon, authenticated, service_role;
