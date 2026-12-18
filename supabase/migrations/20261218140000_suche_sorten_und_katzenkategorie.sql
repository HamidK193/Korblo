-- Zwei Gerolsteiner-Angebote der KW 51 (12 × 1 l) sind ausdrücklich „versch. Sorten“.
-- Kaufland 6,99 EUR: https://content-media.bonial.biz/c868c084-a967-489b-b356-d95f077117ec/0b2aba5e-11b7-4868-99a9-756af06f4023.jpg
-- Netto 5,99 EUR: https://content-media.bonial.biz/e84ab332-8946-456b-bea2-6512bb58aa4f/c3994a4f-cc41-41a2-b18b-6cdab4eed87c.jpg
-- Die Abbildungen einer Sorte beweisen keinen sortengenauen Preis. Die Produkte bleiben allgemeine
-- Mineralwasser-Treffer. Spätere Kategorie- und Preisimporte können dieselbe Unterkategorie setzen.
update public.products
set subcategory = 'Mineralwasser (Sorte offen)'
where category = 'Getränke' and subcategory = 'Wasser mit Kohlensäure'
  and id in (
    select a.product_id from public.catalog_articles a
    where a.id in ('33879917-c4de-562f-b8bb-c50dd40fbb70', 'af113f1f-1dfd-5056-ae01-7d2fc2552223')
      and a.gtin is null
  );

-- Bereits erfasste Katzenfutter der Marken Whiskas, Felix und Sheba bleiben auch im Gang „Katze“ auffindbar.
update public.products
set subcategory = 'Katze'
where category = 'Tierfutter' and subcategory = 'Weitere Tiere & Zubehör'
  and exists (
    select 1 from public.catalog_articles a
    where a.product_id = products.id and a.review_status = 'verified'
      and (a.name || ' ' || coalesce(a.brand_name, '')) ~* '\m(whiskas|felix|sheba)\M'
  );

create or replace function public.catalog_search_product_kind(category text, subcategory text, basic_type text, haystack text)
returns text
language sql immutable
set search_path = ''
as $$
  select case
    when category = 'Getränke'
      and subcategory in ('Wasser still', 'Wasser mit Kohlensäure', 'Wasser mit Geschmack', 'Mineralwasser (Sorte offen)')
      and haystack !~ '(cola|limonade|kokoswasser|teeblumen|(^|[^[:alnum:]])(tee|saft|soda[ -]?stream|tonic|bitter lemon|schorle|wasserfilter|sirup)([^[:alnum:]]|$))'
      then case
        when subcategory = 'Wasser mit Geschmack' or haystack ~ '(near water|vitamin ?wasser)' then 'water_flavoured'
        when subcategory = 'Mineralwasser (Sorte offen)' then 'water_unspecified'
        when subcategory = 'Wasser still' then 'water_still'
        when haystack ~ '(^|[^[:alnum:]])medium([^[:alnum:]]|$)' then 'water_medium'
        else 'water_sparkling' end
    when category = 'Tierfutter'
      and (subcategory = 'Katze'
           or (subcategory = 'Weitere Tiere & Zubehör'
               and (basic_type = 'cat_food_400'
                    or haystack ~ '(katzen[- ]?(futter|nahrung|snack|nassfutter|trockenfutter)|(^|[^[:alnum:]])(whiskas|felix|sheba|gourmet)([^[:alnum:]]|$))')))
      and basic_type is distinct from 'cat_litter_10l'
      and haystack !~ '(streu|katzenklo|katzentoilette|spielzeug|kratzbaum|kratzbrett|kratzmöbel|trinkbrunnen|futternapf|hundefutter|hundenahrung|hundesnack)'
      then case
        when haystack ~ '(trocken(futter|nahrung)|kroketten|knuspermix|perfect fit indoor)' then 'cat_dry'
        when haystack ~ '(snack|knuspertasche|leckerli|kaustange)' then 'cat_snack'
        when haystack ~ '(nassfutter|feuchtfutter|hydralife|portionsbeutel|in (gelee|sauce|soße)|gourmet|felix|sheba)'
          or basic_type = 'cat_food_400' then 'cat_wet'
        else 'cat_other' end
  end
$$;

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
  ), intent as materialized (
    select public.catalog_search_intent(input.value) as kind
    from input
  ), words as materialized (
    -- Wie die Namen zerlegt („Coca-Cola“ → coca, cola). Die Teile bestehen nur aus Buchstaben
    -- und Ziffern und sind deshalb ohne Maskierung sicher im regulären Ausdruck und in LIKE.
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
  ), candidates as not materialized (
    select f.* from found f
    where (categories is null or f.category = any(categories) or f.extra_categories && categories)
      and (subcategories is null or f.subcategory = any(subcategories))
      and (not coalesce(only_priced, false) or f.price_days @> now())
  ), scored as not materialized (
    -- hit 0: alle Suchwörter am Wortanfang (oder genaue GTIN/ID), 1: mindestens eines nur am Wortende,
    -- 2: kein Treffer (wie bisher).
    select c.article_id, c.name, c.basic_type, c.lower_name, c.price_days, c.gtin, c.dup_key, c.has_image, input.value as value,
           semantic.kind as semantic_kind,
           case when intent.kind is not null or input.value in (lower(c.gtin), lower(c.product_id), c.article_id::text) then 0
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
      select case when intent.kind is not null then
        public.catalog_search_product_kind(c.category, c.subcategory, c.basic_type, c.haystack)
      end as kind
    ) semantic
    where char_length(input.value) <= 80
      and (intent.kind is null
           or intent.kind = semantic.kind
           or (intent.kind = 'water' and semantic.kind like 'water_%')
           or (intent.kind = 'water_plain' and semantic.kind in ('water_still', 'water_medium', 'water_sparkling', 'water_unspecified'))
           or (intent.kind = 'water_fizzy' and semantic.kind in ('water_medium', 'water_sparkling'))
           or (intent.kind = 'cat' and semantic.kind like 'cat_%'))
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
    select d.*, 0 as semantic_no_price, 0::bigint as variety, 0 as kind_order
    from deduplicated d where (select kind from intent) is null
    union all
    -- Für breite Begriffe zuerst je ein Vertreter der verfügbaren Arten, dann je der zweite usw.
    -- Innerhalb eines Artikelsatzes mit Preis stehen Still / Medium / Sprudel und Nass / Trocken / Snacks vorne.
    select d.*, d.no_price as semantic_no_price,
           row_number() over (partition by d.semantic_kind, d.no_price order by d.rank, d.name, d.article_id) as variety,
           case d.semantic_kind
             when 'water_still' then 0 when 'water_medium' then 1 when 'water_sparkling' then 2
             when 'water_unspecified' then 4
             when 'cat_wet' then 0 when 'cat_dry' then 1 when 'cat_snack' then 2
             else 3 end as kind_order
    from deduplicated d where (select kind from intent) is not null
  ), cursor_key as (
    select k.semantic_no_price, k.variety, k.kind_order, k.rank, k.no_price
    from ranked k where k.article_id = after_article limit 1
  ), page as materialized (
    select r.*
    from ranked r
    where (after_name is null and after_article is null)
       or (r.semantic_no_price, r.variety, r.kind_order, r.rank, r.no_price, r.name, r.article_id) > (
            coalesce((select semantic_no_price from cursor_key), 0),
            coalesce((select variety from cursor_key), 0),
            coalesce((select kind_order from cursor_key), 0),
            coalesce((select rank from cursor_key), 0),
            coalesce((select no_price from cursor_key), 0),
            after_name, after_article)
    order by r.semantic_no_price, r.variety, r.kind_order, r.rank, r.no_price, r.name, r.article_id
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
  order by page.semantic_no_price, page.variety, page.kind_order, page.rank, page.no_price, page.name, page.article_id;
$$;

revoke all on function public.catalog_page(text, text[], text, uuid, int, text[], boolean) from public, anon, authenticated;
grant execute on function public.catalog_page(text, text[], text, uuid, int, text[], boolean) to anon, authenticated, service_role;
