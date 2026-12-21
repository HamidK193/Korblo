-- Eindeutige EN/TR-Phrasen greifen auf dieselbe Sortierung und Taxonomie wie die deutsche Suche zu.
-- Die Werte hier sind absichtlich kuratiert. Produktnamen, Preise und Katalogdaten bleiben erhalten.
create function public.catalog_search_phrase(term text)
returns table(canonical text, remainder text)
language sql immutable strict security invoker
set search_path = ''
as $$
  with aliases(key, canonical, mixed) as (
    values
      ('water', 'wasser', true), ('su', 'wasser', false),
      ('mineral water', 'mineralwasser', true), ('maden suyu', 'mineralwasser', true),
      ('still water', 'stilles wasser', true), ('gazsiz su', 'stilles wasser', true),
      ('sparkling water', 'sprudelwasser', true), ('fizzy water', 'sprudelwasser', true),
      ('carbonated water', 'sprudelwasser', true), ('gazli su', 'sprudelwasser', true),
      ('flavoured water', 'wasser mit geschmack', true), ('flavored water', 'wasser mit geschmack', true),
      ('aromali su', 'wasser mit geschmack', true),
      ('cat food', 'katzenfutter', true), ('kedi mamasi', 'katzenfutter', true),
      ('wet cat food', 'katzen nassfutter', true), ('yas kedi mamasi', 'katzen nassfutter', true),
      ('dry cat food', 'katzen trockenfutter', true), ('kuru kedi mamasi', 'katzen trockenfutter', true),
      ('cat treats', 'katzen snacks', true), ('kedi odul mamasi', 'katzen snacks', true),
      ('cat food supplement', 'katzen ergaenzungsfutter', true),
      ('kedi ek mamasi', 'katzen ergaenzungsfutter', true),
      ('chocolate', 'schokolade', true), ('cikolata', 'schokolade', true),
      ('chocolate bar', 'schokoriegel', true), ('cikolata bari', 'schokoriegel', true),
      ('chocolate tablet', 'tafelschokolade', true), ('tablet cikolata', 'tafelschokolade', true),
      ('pralines', 'pralinen', true), ('pralin', 'pralinen', true),
      ('milk', 'milch', true), ('sut', 'milch', true),
      ('bread', 'brot', false), ('ekmek', 'brot', false),
      ('eggs', 'eier', false), ('yumurta', 'eier', false),
      ('pasta', 'nudeln', false), ('makarna', 'nudeln', false), ('noodles', 'nudeln', false),
      ('rice', 'reis', false), ('pirinc', 'reis', false),
      ('yogurt', 'joghurt', false), ('yoghurt', 'joghurt', false),
      ('apple', 'apfel', false), ('apples', 'apfel', false), ('elma', 'apfel', false),
      ('tereyagi', 'butter', false),
      ('coffee', 'kaffee', false), ('kahve', 'kaffee', false),
      ('cheese', 'käse', false), ('peynir', 'käse', false),
      ('bread and bakery', 'brot & backwaren', false), ('ekmek ve unlu mamuller', 'brot & backwaren', false),
      ('fruit and vegetables', 'obst & gemüse', false), ('meyve ve sebze', 'obst & gemüse', false),
      ('biscuits', 'kekse', false), ('cookies', 'kekse', false), ('biskuvi', 'kekse', false),
      ('sweets', 'süßigkeiten', false), ('sekerleme', 'süßigkeiten', false),
      ('drinks', 'getränke', false), ('beverages', 'getränke', false), ('icecekler', 'getränke', false),
      ('frozen food', 'tiefkühlkost', false), ('dondurulmus gida', 'tiefkühlkost', false)
  ), input as (
    select btrim(regexp_replace(translate(normalize(term), U&'\00A0\202F', '  '), '[[:space:]]+', ' ', 'g')) as value
    where char_length(btrim(term)) <= 80
  ), folded as (
    -- Für den Aliasabgleich Türkisch mit und ohne Diakritika akzeptieren. Die Restwörter behalten ihre Zeichen.
    select value, translate(lower(translate(value, 'İI', 'ii')), 'çğıöşü', 'cgiosu') as key
    from input
  ), best as (
    select a.canonical,
           btrim(left(folded.value, hit.start_at - 1) || ' ' || substr(folded.value, hit.start_at + length(a.key))) as rest,
           btrim(left(folded.key, hit.start_at - 1) || ' ' || substr(folded.key, hit.start_at + length(a.key))) as rest_key
    from folded
    cross join aliases a
    cross join lateral (select strpos(' ' || folded.key || ' ', ' ' || a.key || ' ') as start_at) hit
    where folded.key = a.key or (a.mixed and hit.start_at > 0)
    order by (folded.key = a.key) desc, length(a.key) desc, a.key
    limit 1
  )
  select best.canonical, best.rest
  from best
  -- Widersprüchliche Anfragen („milk chocolate“) bei der Wortsuche belassen.
  where not exists (
    select 1 from aliases a where strpos(' ' || best.rest_key || ' ', ' ' || a.key || ' ') > 0
  )
$$;

create function public.catalog_search_amount_key(value text)
returns text
language sql immutable strict security invoker
set search_path = ''
as $$
  -- Nur einfache Packungen mit belegter Größe vergleichen. Mischpackungen und Stückzahlen bleiben Wortsuche.
  select (case when m[2] in ('ml', 'l') then 'ml:' else 'g:' end)
         || trim_scale(replace(m[1], ',', '.')::numeric * case when m[2] in ('kg', 'l') then 1000 else 1 end)::text
  from regexp_match(lower(btrim(translate(value, U&'\00A0\202F', '  '))),
                    '^([0-9]{1,6}(?:[.,][0-9]{1,3})?)[[:space:]]*(kg|ml|g|l)$') as t(m)
$$;

revoke all on function public.catalog_search_phrase(text), public.catalog_search_amount_key(text) from public, anon, authenticated;
grant execute on function public.catalog_search_phrase(text), public.catalog_search_amount_key(text) to anon, authenticated, service_role;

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
  with input as materialized (
    select coalesce(alias.canonical, raw.value) as value,
           lower(alias.remainder) as remainder, char_length(raw.value) as term_length
    from (select lower(btrim(coalesce(term, ''))) as value) raw
    left join lateral (
      select proposed.canonical, proposed.remainder
      from public.catalog_search_phrase(term) proposed
      -- Nur beim Alias-Treffer die exakte Produkt-ID absichern, über den Primärschlüssel.
      where case when proposed.canonical is not null then
        not exists (select 1 from public.products p where p.id = raw.value)
      else false end
    ) alias on true
  ), intent as materialized (
    select coalesce(specific.kind, case when taxonomy.category is not null then 'taxonomy' end) as kind,
           taxonomy.category, taxonomy.subcategory,
           coalesce(input.remainder <> '', false) as mixed,
           public.catalog_search_amount_key(amount.match[2]) as amount_key,
           -- Falls das Aliasziel nicht klassifiziert ist, weiterhin nach seinem kanonischen Wort suchen.
           case when specific.kind is null and taxonomy.category is null then input.value
                when amount.match[2] is not null then overlay(input.remainder placing ' '
                  from length(amount.match[1]) + 1 for length(amount.match[2]))
                else input.remainder end as words
    from input
    cross join lateral (
      select case when input.value = 'milch' then 'milk' else public.catalog_search_intent(input.value) end as kind
    ) specific
    left join lateral public.catalog_search_category(input.value) taxonomy on specific.kind is null
    left join lateral (
      select regexp_match(input.remainder, '^(.*?)\m([0-9]{1,6}(?:[.,][0-9]{1,3})?[[:space:]]*(?:kg|ml|g|l))\M') as match
    ) amount on true
  ), words as materialized (
    -- Wie die Namen zerlegt („Coca-Cola“ → coca, cola). Die Teile bestehen nur aus Buchstaben
    -- und Ziffern und sind deshalb ohne Maskierung sicher im regulären Ausdruck und in LIKE.
    select w.word,
           '(^|[^[:alnum:]])' || w.word as word_start,
           '[[:alnum:]]{3}' || w.word || '[ns]?([^[:alnum:]]|$)' as word_end,
           '(^|[^[:alnum:]])' || w.word || '([^[:alnum:]]|$)' as whole_word
    from intent
    cross join lateral regexp_split_to_table(intent.words, '[^[:alnum:]]+') as w(word)
    where w.word <> ''
  ), basic_types as materialized (
    -- Produkttypen (Basics), deren Name zu allen Suchwörtern passt, z. B. „milch“ → Milch 3,5 % und 1,5 %.
    select t.id
    from public.product_types t
    where exists (select 1 from words)
      and not exists (select 1 from words w where lower(t.name) !~ w.word_start)
  ), search as (
    select i.value,
           i.value ~ '^[0-9]{8,14}$' as barcode,
           exists (select 1 from words) as has_words,
           '%' || coalesce((select w.word from words w order by length(w.word) desc, w.word limit 1), '') || '%'
             as pattern,
           case when i.value ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
                then i.value::uuid end as article_ref
    from input i
  ), found as not materialized (
    -- Wie bisher: ohne Suchwort alle Artikel; mit Suchwörtern nur solche, die jedes Wort enthalten (das längste
    -- filtert über den Trigramm-Index vor); ein Barcode (8–14 Ziffern) nur genaue GTIN-Treffer; dazu genaue
    -- Produkt- oder Artikel-ID, auch wenn der Name sie nicht enthält.
    select s.* from public.catalog_search s
    where (select kind from intent) is null and not (select barcode from search) and not (select has_words from search)
    union all
    select s.* from public.catalog_search s
    where (select kind from intent) is null and not (select barcode from search) and (select has_words from search)
      and s.haystack like (select pattern from search)
    union all
    select s.* from public.catalog_search s
    where (select barcode from search) and s.gtin = (select value from search)
    union all
    select s.* from public.catalog_search s
    where (select kind from intent) is null and not (select barcode from search) and (select has_words from search)
      and s.product_id = (select value from search) and s.haystack not like (select pattern from search)
    union all
    select s.* from public.catalog_search s
    where (select kind from intent) is null and not (select barcode from search) and (select has_words from search)
      and s.article_id = (select article_ref from search) and s.product_id is distinct from (select value from search)
      and s.haystack not like (select pattern from search)
    union all
    select s.* from public.catalog_search s
    where (select kind from intent) like 'water%'
      and s.category = 'Getränke'
      and s.subcategory in ('Wasser still', 'Wasser mit Kohlensäure', 'Wasser mit Geschmack', 'Mineralwasser (Sorte offen)')
    union all
    select s.* from public.catalog_search s
    where (select kind from intent) like 'cat%'
      and s.category = 'Tierfutter'
      and s.subcategory in ('Katze', 'Weitere Tiere & Zubehör')
    union all
    select s.* from public.catalog_search s
    where (select kind from intent) like 'chocolate%'
      and s.category = 'Süßes & Snacks' and s.subcategory = 'Schokolade & Riegel'
      -- Eindeutige Fehlzuordnungen wie Schokobrötchen bleiben in spezifischen Wortabfragen erreichbar.
      and s.haystack !~ '(souffl[eé]|\m(whisky|whiskey|pains au chocolat|schoko(laden)?(brötchen|broetchen|pudding|kuchen))\M)'
    union all
    select s.* from public.catalog_search s
    where (select kind from intent) = 'milk'
      and s.category = 'Milch, Molkerei & Eier' and s.subcategory = 'Milch & Milchgetränke'
      and (s.basic_type in ('milk_15', 'milk_35') or s.haystack ~
           '\m(milch|frischmilch|vollmilch|weidemilch|alpenmilch|landmilch|h-milch|kuhmilch|bergmilch|rohmilch|haltbarmilch)\M')
      and s.haystack !~ '\m((hafer|soja|mandel|reis|kokos)(drink|milch)?|buttermilch|kakao|schoko(laden?|milch)?|milchmix|milchshake|kondensmilch)\M'
    union all
    select s.* from public.catalog_search s cross join intent
    where intent.kind = 'taxonomy' and s.category = intent.category
      and (intent.subcategory is null or s.subcategory = intent.subcategory)
    union all
    select s.* from public.catalog_search s cross join intent
    where intent.kind = 'taxonomy' and intent.subcategory is null
      and s.category is distinct from intent.category and s.extra_categories @> array[intent.category]
  ), candidates as not materialized (
    select f.* from found f
    where (categories is null or f.category = any(categories) or f.extra_categories && categories)
      and (subcategories is null or f.subcategory = any(subcategories))
      and (not coalesce(only_priced, false) or f.price_days @> now())
      and ((select amount_key from intent) is null or exists (
        select 1
        from public.catalog_articles a join public.products p on p.id = a.product_id
        where a.id = f.article_id
          -- Dieselbe belegte Größe wie in public_catalog_articles, auch bei Angeboten ohne Barcode.
          and public.catalog_search_amount_key(case
            when a.gtin is null or nullif(btrim(p.package_size), '') is null or p.package_size ilike 'unbekannt%'
              then coalesce(nullif(btrim(a.package->>'original'), ''), p.package_size)
            else p.package_size end) = (select amount_key from intent)
      ))
  ), scored as not materialized (
    -- hit 0: alle Suchwörter am Wortanfang (oder genaue GTIN/ID), 1: mindestens eines nur am Wortende,
    -- 2: kein Treffer (wie bisher).
    select c.article_id, c.name, c.basic_type, c.lower_name, c.price_days, c.gtin, c.dup_key, c.has_image, input.value as value,
           semantic.kind as semantic_kind,
           case when (intent.kind is not null and not intent.mixed)
                     or input.value in (lower(c.gtin), lower(c.product_id), c.article_id::text) then 0
                else coalesce((
                  select max(case when strpos(c.haystack, w.word) = 0 then 2
                                  when c.haystack ~ w.word_start then 0
                                  when c.haystack ~ w.word_end then 1
                                  else 2 end)
                  from words w
                ), 0) end as hit,
           input.value in (lower(c.gtin), lower(c.product_id), c.article_id::text) as exact
    from candidates c
    cross join input
    cross join intent
    cross join lateral (
      select case
        when intent.kind = 'taxonomy' then coalesce(c.subcategory, '')
        when intent.kind = 'milk' then 'milk'
        when intent.kind = 'chocolate' then coalesce(
          public.catalog_search_product_kind(c.category, c.subcategory, c.basic_type, c.haystack), 'chocolate_other')
        when intent.kind is not null then
          public.catalog_search_product_kind(c.category, c.subcategory, c.basic_type, c.haystack)
      end as kind
    ) semantic
    where input.term_length <= 80
      and (intent.kind is null
           or intent.kind = semantic.kind
           or (intent.kind = 'water' and semantic.kind like 'water_%')
           or (intent.kind = 'water_plain' and semantic.kind in ('water_still', 'water_medium', 'water_sparkling', 'water_unspecified'))
           or (intent.kind in ('water_fizzy', 'water_sprudel') and semantic.kind in ('water_medium', 'water_sparkling'))
           or (intent.kind = 'cat' and semantic.kind like 'cat_%')
           or (intent.kind = 'chocolate' and semantic.kind like 'chocolate_%')
           or intent.kind = 'taxonomy')
  ), hits as not materialized (
    select s.*,
           case when s.value = '' and not coalesce(only_priced, false) then true
                else s.price_days @> now() end as has_price
    from scored s
    where s.hit < 2
  ), ranked_all as not materialized (
    select s.article_id, s.name, s.exact, s.has_price, s.has_image, s.semantic_kind,
           coalesce(s.dup_key, s.article_id::text) as dup_key,
           case when s.value = '' then 0
                when s.exact then 0
                when s.semantic_kind is not null then case when strpos(s.lower_name, s.value) = 1 then 0 else 1 end
                when s.basic_type in (select id from basic_types) then 0
                when strpos(s.lower_name, s.value) = 1 then 1
                when not exists (select 1 from words w where s.lower_name !~ w.whole_word) then 2
                else 3 end as rank,
           -- Mit Preis zuerst (0), ohne Suchwort zählt nur der Name.
           case when s.value = '' or s.has_price then 0 else 1 end as no_price
    from hits s
  ), deduplicated as not materialized (
    -- Je Dublette eine Zeile (gleiche Familie, gleiche Zahlen im Namen, gleiche Packung; wie families.ts in den
    -- Apps, aber über alle Seiten): der Artikel mit Preis, dann mit Bild, dann der besser passende, dann nach Name.
    -- Ein genauer Treffer (GTIN, ID) bleibt immer sichtbar. „Mit Bild“ aus catalog_search.has_image.
    select d.article_id, d.name, d.rank, d.no_price, d.semantic_kind
    from (
      select a.*, row_number() over (
               partition by a.dup_key
               order by a.no_price, a.has_image desc, a.rank, a.name, a.article_id) as copy
      from ranked_all a
    ) d
    where d.copy = 1 or d.exact
  ), ranked as materialized (
    -- Cursor und Ergebnisse brauchen dieselbe geordnete Trefferliste. Je Abfrage nur einmal berechnen.
    select d.*, 0 as semantic_no_price, 0 as variant_priority, 0::bigint as variety, 0 as kind_order
    from deduplicated d where (select kind from intent) is null
    union all
    -- Für breite Begriffe zuerst je ein Vertreter der verfügbaren Arten, dann je der zweite usw.
    -- Innerhalb eines Artikelsatzes mit Preis stehen Still / Medium / Sprudel und Nass / Trocken / Snacks vorne.
    select d.*, d.no_price as semantic_no_price,
           case when (select kind from intent) = 'water_sprudel' and d.semantic_kind = 'water_medium'
                then 1 else 0 end as variant_priority,
           row_number() over (partition by d.semantic_kind, d.no_price order by d.rank, d.name, d.article_id) as variety,
           case d.semantic_kind
             when 'water_still' then 0 when 'water_medium' then 1 when 'water_sparkling' then 2
             when 'water_unspecified' then 4
             when 'cat_wet' then 0 when 'cat_dry' then 1 when 'cat_snack' then 2
             when 'chocolate_tablet' then 0 when 'chocolate_praline' then 1 when 'chocolate_bar' then 2
             else 3 end as kind_order
    from deduplicated d where (select kind from intent) is not null
  ), cursor_key as (
    select k.semantic_no_price, k.variant_priority, k.variety, k.kind_order, k.rank, k.no_price
    from ranked k where k.article_id = after_article limit 1
  ), page as materialized (
    select r.*
    from ranked r
    where (after_name is null and after_article is null)
       or (r.semantic_no_price, r.variant_priority, r.variety, r.kind_order, r.rank, r.no_price, r.name, r.article_id) > (
            coalesce((select semantic_no_price from cursor_key), 0),
            coalesce((select variant_priority from cursor_key), 0),
            coalesce((select variety from cursor_key), 0),
            coalesce((select kind_order from cursor_key), 0),
            coalesce((select rank from cursor_key), 0),
            coalesce((select no_price from cursor_key), 0),
            after_name, after_article)
    order by r.semantic_no_price, r.variant_priority, r.variety, r.kind_order, r.rank, r.no_price, r.name, r.article_id
    limit (greatest(1, least(coalesce(page_size, 40), 100)) + 1)
  )
  -- Nur die Artikel der Seite aus der Katalogansicht holen (Bilder, Preise), je Artikel über den Primärschlüssel.
  -- „offset 0“ hält den Planer davon ab, die Unterabfrage in einen Join mit der ganzen Sicht aufzulösen (sonst
  -- baut er alle 28.000 Artikel samt Bildern auf, kalt mehrere Sekunden).
  select c.*
  from page
  cross join lateral (
    select v.* from public.public_catalog_articles v where v.article_id = page.article_id offset 0
  ) c
  order by page.semantic_no_price, page.variant_priority, page.variety, page.kind_order, page.rank, page.no_price, page.name, page.article_id;
$$;

revoke all on function public.catalog_page(text, text[], text, uuid, int, text[], boolean) from public, anon, authenticated;
grant execute on function public.catalog_page(text, text[], text, uuid, int, text[], boolean) to anon, authenticated, service_role;
