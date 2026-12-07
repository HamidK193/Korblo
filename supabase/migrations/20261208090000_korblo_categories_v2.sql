-- Korblo-Kategorien v2 (data/categories.json): 14 Gänge wie im Markt plus Sonstiges,
-- jeweils mit Unterkategorien. Die Zuordnung der Produkte schreibt
-- backend/jobs/recategorize_products.py; diese Migration schafft nur Spalten,
-- Kategorienliste, Ansichten und den Unterkategorie-Filter im Katalog.

alter table public.products add column if not exists subcategory text;

create table if not exists public.catalog_categories (
  id text primary key,
  name text not null,
  parent_id text references public.catalog_categories(id) on delete cascade,
  position int not null default 0,
  unique (parent_id, name)
);

alter table public.catalog_categories enable row level security;
drop policy if exists "Catalog categories are public" on public.catalog_categories;
create policy "Catalog categories are public" on public.catalog_categories
  for select to anon, authenticated using (true);
revoke all on public.catalog_categories from public, anon, authenticated;
grant select on public.catalog_categories to anon, authenticated;
grant all on public.catalog_categories to service_role;

-- Startbestand; spätere Änderungen schreibt der Neuzuordnungs-Job aus data/categories.json.
insert into public.catalog_categories (id, name, parent_id, position) values
  ('obst-gemuese', 'Obst & Gemüse', null, 0),
  ('brot-backwaren', 'Brot & Backwaren', null, 1),
  ('molkerei-eier', 'Milch, Molkerei & Eier', null, 2),
  ('kaese', 'Käse', null, 3),
  ('fleisch-fisch', 'Fleisch, Wurst & Fisch', null, 4),
  ('vegan', 'Vegetarisch & vegan', null, 5),
  ('tiefkuehl', 'Tiefkühl', null, 6),
  ('fertiges-feinkost', 'Fertiges & Feinkost', null, 7),
  ('vorrat', 'Vorratsschrank', null, 8),
  ('fruehstueck', 'Frühstück', null, 9),
  ('suesses-snacks', 'Süßes & Snacks', null, 10),
  ('getraenke', 'Getränke', null, 11),
  ('drogerie-haushalt', 'Drogerie & Haushalt', null, 12),
  ('baby-tier', 'Baby & Tier', null, 13),
  ('sonstiges', 'Sonstiges', null, 14),
  ('obst-gemuese/obst', 'Obst', 'obst-gemuese', 0),
  ('obst-gemuese/gemuese', 'Gemüse', 'obst-gemuese', 1),
  ('obst-gemuese/salat-kraeuter', 'Salat & Kräuter', 'obst-gemuese', 2),
  ('brot-backwaren/brot', 'Brot', 'brot-backwaren', 0),
  ('brot-backwaren/broetchen-toast', 'Brötchen & Toast', 'brot-backwaren', 1),
  ('brot-backwaren/knaeckebrot', 'Knäckebrot & Zwieback', 'brot-backwaren', 2),
  ('brot-backwaren/kuchen-gebaeck', 'Kuchen & Gebäck', 'brot-backwaren', 3),
  ('molkerei-eier/milch', 'Milch & Milchgetränke', 'molkerei-eier', 0),
  ('molkerei-eier/joghurt-quark', 'Joghurt & Quark', 'molkerei-eier', 1),
  ('molkerei-eier/butter-margarine', 'Butter & Margarine', 'molkerei-eier', 2),
  ('molkerei-eier/sahne', 'Sahne & Schmand', 'molkerei-eier', 3),
  ('molkerei-eier/eier', 'Eier', 'molkerei-eier', 4),
  ('molkerei-eier/desserts', 'Pudding & Desserts', 'molkerei-eier', 5),
  ('kaese/schnittkaese', 'Schnittkäse', 'kaese', 0),
  ('kaese/frischkaese', 'Frischkäse', 'kaese', 1),
  ('kaese/weich-hartkaese', 'Weich- & Hartkäse', 'kaese', 2),
  ('kaese/reibekaese', 'Reibekäse', 'kaese', 3),
  ('fleisch-fisch/fleisch', 'Fleisch & Geflügel', 'fleisch-fisch', 0),
  ('fleisch-fisch/wurst-aufschnitt', 'Wurst & Aufschnitt', 'fleisch-fisch', 1),
  ('fleisch-fisch/fisch', 'Fisch & Meeresfrüchte', 'fleisch-fisch', 2),
  ('vegan/fleischersatz', 'Fleisch- & Wurstersatz', 'vegan', 0),
  ('vegan/pflanzendrinks', 'Pflanzendrinks', 'vegan', 1),
  ('vegan/tofu', 'Tofu, Tempeh & Seitan', 'vegan', 2),
  ('vegan/vegane-alternativen', 'Vegane Käse- & Joghurtalternativen', 'vegan', 3),
  ('tiefkuehl/pizza', 'Pizza & Snacks', 'tiefkuehl', 0),
  ('tiefkuehl/gemuese-obst', 'Gemüse & Obst', 'tiefkuehl', 1),
  ('tiefkuehl/fertiggerichte', 'Fertiggerichte', 'tiefkuehl', 2),
  ('tiefkuehl/fisch-fleisch', 'Fisch & Fleisch', 'tiefkuehl', 3),
  ('tiefkuehl/pommes-kartoffel', 'Pommes & Kartoffelprodukte', 'tiefkuehl', 4),
  ('tiefkuehl/eis', 'Eis', 'tiefkuehl', 5),
  ('tiefkuehl/weitere', 'Weitere Tiefkühlware', 'tiefkuehl', 6),
  ('fertiges-feinkost/fertiggerichte', 'Fertiggerichte', 'fertiges-feinkost', 0),
  ('fertiges-feinkost/salate', 'Salate & Snacks to go', 'fertiges-feinkost', 1),
  ('fertiges-feinkost/suppen', 'Suppen & Eintöpfe', 'fertiges-feinkost', 2),
  ('fertiges-feinkost/feinkost', 'Feinkost, Dips & Antipasti', 'fertiges-feinkost', 3),
  ('vorrat/nudeln-reis', 'Nudeln, Reis & Beilagen', 'vorrat', 0),
  ('vorrat/konserven', 'Konserven & Hülsenfrüchte', 'vorrat', 1),
  ('vorrat/backzutaten', 'Backzutaten', 'vorrat', 2),
  ('vorrat/oel-essig', 'Öl & Essig', 'vorrat', 3),
  ('vorrat/gewuerze', 'Gewürze & Brühe', 'vorrat', 4),
  ('vorrat/saucen', 'Saucen, Senf & Ketchup', 'vorrat', 5),
  ('fruehstueck/muesli', 'Müsli & Cerealien', 'fruehstueck', 0),
  ('fruehstueck/aufstriche', 'Aufstriche, Honig & Marmelade', 'fruehstueck', 1),
  ('fruehstueck/kaffee', 'Kaffee', 'fruehstueck', 2),
  ('fruehstueck/tee-kakao', 'Tee & Kakao', 'fruehstueck', 3),
  ('suesses-snacks/schokolade', 'Schokolade & Riegel', 'suesses-snacks', 0),
  ('suesses-snacks/suessigkeiten', 'Bonbons & Fruchtgummi', 'suesses-snacks', 1),
  ('suesses-snacks/kekse', 'Kekse & Waffeln', 'suesses-snacks', 2),
  ('suesses-snacks/chips-nuesse', 'Chips, Nüsse & Trockenobst', 'suesses-snacks', 3),
  ('getraenke/wasser', 'Wasser', 'getraenke', 0),
  ('getraenke/saft', 'Saft & Smoothies', 'getraenke', 1),
  ('getraenke/softdrinks', 'Limonade & Softdrinks', 'getraenke', 2),
  ('getraenke/bier', 'Bier', 'getraenke', 3),
  ('getraenke/wein-sekt', 'Wein & Sekt', 'getraenke', 4),
  ('getraenke/spirituosen', 'Spirituosen', 'getraenke', 5),
  ('drogerie-haushalt/koerperpflege', 'Körperpflege', 'drogerie-haushalt', 0),
  ('drogerie-haushalt/haushalt', 'Putzen & Haushalt', 'drogerie-haushalt', 1),
  ('drogerie-haushalt/gesundheit', 'Nahrungsergänzung', 'drogerie-haushalt', 2),
  ('baby-tier/baby', 'Baby', 'baby-tier', 0),
  ('baby-tier/tier', 'Tierbedarf', 'baby-tier', 1),
  ('sonstiges/sonstiges', 'Sonstiges', 'sonstiges', 0)
on conflict (id) do update set name = excluded.name, parent_id = excluded.parent_id, position = excluded.position;

-- Die Katalogsuche erhält einen Filter nach Unterkategorie; die Ansicht gibt sie mit aus.
drop function if exists public.catalog_page(text, text[], text, uuid, int);

create or replace view public.public_catalog_articles with (security_invoker = true) as
select a.id as article_id, a.product_id, a.gtin, a.name, a.brand_name, a.brand_type,
       p.category, p.package_size,
       approved.image_url,
       case when regexp_replace(approved.image_url, '\.(100|200|400|full)\.[a-z]+$', '')
                 = regexp_replace(approved.image_thumb_url, '\.(100|200|400|full)\.[a-z]+$', '')
            then approved.image_thumb_url end as image_thumb_url,
       approved.source_url as image_source_url, approved.image_license, approved.image_attribution,
       o.source_url, coalesce(o.labels_tags, '{}'::text[]) as labels_tags,
       p.subcategory
from public.catalog_articles a
join public.products p on p.id = a.product_id
left join public.off_products o on o.gtin = a.gtin
left join lateral (
  select o.image_url, o.image_thumb_url, o.source_url, o.image_license, o.image_attribution
  where o.image_reviewed
    and o.image_url like 'https://%'
    and o.source_url like 'https://%'
    and nullif(btrim(o.image_license), '') is not null
    and nullif(btrim(o.image_attribution), '') is not null
) approved on true
where a.review_status = 'verified';

-- Bestehende Spalten bleiben gleich; Kennung und Reihenfolge kommen dazu.
create or replace view public.public_catalog_categories with (security_invoker = true) as
select a.category, count(*) as article_count,
       (select c.id from public.catalog_categories c
        where c.parent_id is null and c.name = a.category order by c.id limit 1) as category_id,
       coalesce((select c.position from public.catalog_categories c
                 where c.parent_id is null and c.name = a.category order by c.id limit 1), 999) as position
from public.public_catalog_articles a
group by a.category;

create or replace view public.public_catalog_subcategories with (security_invoker = true) as
select a.category, a.subcategory, count(*) as article_count,
       (select s.id from public.catalog_categories s
        join public.catalog_categories c on c.id = s.parent_id
        where c.parent_id is null and c.name = a.category and s.name = a.subcategory
        order by s.id limit 1) as subcategory_id,
       coalesce((select s.position from public.catalog_categories s
                 join public.catalog_categories c on c.id = s.parent_id
                 where c.parent_id is null and c.name = a.category and s.name = a.subcategory
                 order by s.id limit 1), 999) as position
from public.public_catalog_articles a
where a.subcategory is not null
group by a.category, a.subcategory;

revoke all on public.public_catalog_subcategories from public, anon, authenticated;
grant select on public.public_catalog_subcategories to anon, authenticated, service_role;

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
