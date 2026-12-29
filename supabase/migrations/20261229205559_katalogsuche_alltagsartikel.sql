-- Redaktionsbegriffe für Haushaltsartikel und markenlose Listenvorschläge.
-- Ein Vorschlag enthält ausschließlich einen Namen. Markt, Preis und Verfügbarkeit
-- ergeben sich weiterhin nur aus überprüften Artikeln und Beobachtungen.
create function public.catalog_household_items(term text)
returns table (
  id text, name_de text, name_en text, name_tr text, category text, article_pattern text, basic_type text
)
language sql immutable strict security invoker
set search_path = ''
as $$
  with input as (
    select btrim(regexp_replace(
      translate(lower(translate(normalize(term), 'İI', 'ii')), 'çğıöşüâîûä', 'cgiosuaiua'),
      '[[:space:][:punct:]  ]+', ' ', 'g')) as key
    where char_length(btrim(term)) between 1 and 80
  ), items(id, name_de, name_en, name_tr, category, article_pattern, basic_type, keys) as (
    values
      ('toilet-paper', 'Toilettenpapier', 'Toilet paper', 'Tuvalet kağıdı', 'Drogerie & Haushalt',
       '\m(toiletten[ -]?papier|klo[ -]?papier|wc[ -]?papier)\M',
       'toilet_paper_10', array['toilettenpapier', 'toiletten papier', 'klopapier', 'klo papier', 'wc papier', 'toilet paper', 'toilet tissue', 'toilet roll', 'toilet rolls', 'tuvalet kagidi']),
      ('facial-tissues', 'Papiertaschentücher', 'Facial tissues', 'Kağıt mendil', 'Drogerie & Haushalt',
       '\m((papier[ -]?)?taschent(ü|ue)ch(er|lein)?|kosmetikt(ü|ue)ch(er|lein)?)\M',
       null, array['papiertaschentucher', 'papiertaschentuecher', 'taschentucher', 'taschentuecher', 'taschentuch', 'kosmetiktucher', 'kosmetiktuecher', 'facial tissue', 'facial tissues', 'paper tissues', 'tissues', 'kagit mendil', 'mendil']),
      ('kitchen-roll', 'Küchenrolle', 'Kitchen roll', 'Kağıt havlu', 'Drogerie & Haushalt',
       '\m((k(ü|ue)chen|haushalts)[ -]?rollen?|k(ü|ue)chen[ -]?papier|k(ü|ue)chen[ -]?papiert(ü|ue)cher)\M',
       'kitchen_towels_4', array['kuchenrolle', 'kuechenrolle', 'kuchenrollen', 'kuechenrollen', 'kuchenpapier', 'kuechenpapier', 'haushaltsrolle', 'haushaltsrollen', 'kitchen roll', 'paper towel', 'paper towels', 'kagit havlu']),
      ('towels', 'Handtücher', 'Towels', 'Havlu', 'Drogerie & Haushalt',
       '\m((hand[ -]?t|bade[ -]?t)(uch|ücher|uecher)|duscht(uch|ücher|uecher)|frottiert(uch|ücher|uecher))\M',
       null, array['handtuch', 'handtucher', 'handtuecher', 'towel', 'towels', 'hand towel', 'hand towels', 'havlu', 'el havlusu']),
      -- Spee Color Gel ist als Waschmittel beim Hersteller belegt. Die Schreibweise steht so im Katalog.
      -- https://www.allyoucare-byhenkel.com/de/de/marken/wasch-und-reinigungsmittel/spee/produkte/color/color-gel.html
      ('laundry-detergent', 'Waschmittel', 'Laundry detergent', 'Çamaşır deterjanı', 'Drogerie & Haushalt',
       '\m((voll|universal[ -]?|color[ -]?|fein[ -]?|fl(ü|ue)ssig[ -]?)?waschmittel|waschpulver|waschgel|waschkapseln|waschpods|spee color gel)\M',
       'detergent_20', array['waschmittel', 'laundry detergent', 'camasir deterjani']),
      ('dish-soap', 'Handspülmittel', 'Dishwashing liquid', 'Elde bulaşık deterjanı', 'Drogerie & Haushalt',
       '\m((hand|geschirr[ -]?)?sp(ü|ue)lmittel)\M',
       'dish_soap_500', array['spulmittel', 'spuelmittel', 'handspulmittel', 'handspuelmittel', 'geschirrspulmittel', 'geschirrspuelmittel', 'dish soap', 'dishwashing liquid', 'washing up liquid', 'elde bulasik deterjani', 'bulasik deterjani']),
      ('dishwasher-tabs', 'Spülmaschinentabs', 'Dishwasher tablets', 'Bulaşık makinesi tableti', 'Drogerie & Haushalt',
       '\m((sp(ü|ue)lmaschinen|geschirrsp(ü|ue)l)[ -]?(tabs|tabletten|kapseln))\M',
       'dishwasher_tabs_40', array['spulmaschinentabs', 'spuelmaschinentabs', 'geschirrspultabs', 'geschirrspueltabs', 'dishwasher tablets', 'dishwasher tabs', 'bulasik makinesi tableti', 'bulasik tableti']),
      ('trash-bags', 'Müllbeutel', 'Bin bags', 'Çöp poşeti', 'Drogerie & Haushalt',
       '\m((m(ü|ue)ll|abfall)[ -]?(beutel|sack|säcke|saecke))\M',
       null, array['mullbeutel', 'muellbeutel', 'mullsack', 'muellsack', 'mullsacke', 'muellsaecke', 'abfallbeutel', 'bin bags', 'trash bags', 'garbage bags', 'cop poseti']),
      ('cleaning-cloths', 'Putztücher', 'Cleaning cloths', 'Temizlik bezi', 'Drogerie & Haushalt',
       '\m((putz|reinigungs|mikrofaser|sp(ü|ue)l)[ -]?t(uch|ücher|uecher)|sp(ü|ue)llappen)\M',
       null, array['putztuch', 'putztucher', 'putztuecher', 'reinigungstucher', 'reinigungstuecher', 'mikrofasertucher', 'mikrofasertuecher', 'spullappen', 'spuellappen', 'cleaning cloth', 'cleaning cloths', 'microfiber cloth', 'microfibre cloth', 'temizlik bezi', 'mikrofiber bez']),
      ('all-purpose-cleaner', 'Allzweckreiniger', 'All-purpose cleaner', 'Çok amaçlı temizleyici', 'Drogerie & Haushalt',
       '\m((allzweck|universal)[ -]?reiniger)\M',
       null, array['allzweckreiniger', 'universalreiniger', 'all purpose cleaner', 'multi surface cleaner', 'cok amacli temizleyici']),
      ('diapers', 'Babywindeln', 'Baby nappies', 'Bebek bezi', 'Baby',
       '\m((baby[ -]?)?windeln?|h(ö|oe)schenwindeln)\M',
       null, array['babywindeln', 'babywindel', 'windeln', 'windel', 'diaper', 'diapers', 'baby diapers', 'nappy', 'nappies', 'baby nappies', 'bebek bezi']),
      ('sanitary-pads', 'Damenbinden', 'Sanitary pads', 'Hijyenik ped', 'Drogerie & Haushalt',
       '\m((damen|hygiene)[ -]?binden|monatsbinden)\M',
       null, array['damenbinden', 'hygienebinden', 'monatsbinden', 'sanitary pads', 'menstrual pads', 'hijyenik ped']),
      ('toothpaste', 'Zahnpasta', 'Toothpaste', 'Diş macunu', 'Drogerie & Haushalt',
       '\m(zahn[ -]?(pasta|creme|gel))\M',
       'toothpaste_75', array['zahnpasta', 'zahncreme', 'zahngel', 'toothpaste', 'dis macunu']),
      ('shower-gel', 'Duschgel', 'Shower gel', 'Duş jeli', 'Drogerie & Haushalt',
       '\m(dusch[ -]?(gel|creme|schaum)|cremedusche|pflegedusche)\M',
       'shower_gel_250', array['duschgel', 'duschcreme', 'cremedusche', 'shower gel', 'body wash', 'dus jeli']),
      ('shampoo', 'Shampoo', 'Shampoo', 'Şampuan', 'Drogerie & Haushalt',
       '\m(haar[ -]?)?shampoos?\M',
       'shampoo_300', array['shampoo', 'haarshampoo', 'sampuan'])
  )
  select items.id, items.name_de, items.name_en, items.name_tr, items.category, items.article_pattern, items.basic_type
  from items cross join input
  where input.key = any(items.keys)
$$;

revoke all on function public.catalog_household_items(text) from public, anon, authenticated;
grant execute on function public.catalog_household_items(text) to anon, authenticated, service_role;

-- Die Preissuche bleibt der Standard. Wird only_priced = false ausdrücklich angefragt,
-- erscheinen auch verifizierte Haushaltspackungen ohne Angebot. Der Listenvorschlag
-- selbst bleibt eine redaktionelle Bezeichnung und wird nicht zum Katalogartikel.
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
    select coalesce(lower(household.name_de), alias.canonical, raw.value) as value,
           lower(alias.remainder) as remainder, char_length(raw.value) as term_length,
           household.category as household_category, household.article_pattern, household.basic_type as household_basic
    from (select lower(btrim(coalesce(term, ''))) as value) raw
    left join lateral (
      select household.*
      from public.catalog_household_items(term) household
      where not exists (select 1 from public.products p where p.id = raw.value)
    ) household on true
    left join lateral (
      select proposed.canonical, proposed.remainder
      from public.catalog_search_phrase(term) proposed
      -- Nur beim Alias-Treffer die exakte Produkt-ID absichern, über den Primärschlüssel.
      where case when household.id is null and proposed.canonical is not null then
        not exists (select 1 from public.products p where p.id = raw.value)
      else false end
    ) alias on true
  ), intent as materialized (
    select coalesce(specific.kind, case when taxonomy.category is not null then 'taxonomy' end) as kind,
           taxonomy.category, taxonomy.subcategory,
           input.household_category, input.article_pattern, input.household_basic,
           coalesce(input.remainder <> '', false) as mixed,
           public.catalog_search_amount_key(amount.match[2]) as amount_key,
           -- Falls das Aliasziel nicht klassifiziert ist, weiterhin nach seinem kanonischen Wort suchen.
           case when specific.kind is null and taxonomy.category is null then input.value
                when amount.match[2] is not null then overlay(input.remainder placing ' '
                  from length(amount.match[1]) + 1 for length(amount.match[2]))
                else input.remainder end as words
    from input
    cross join lateral (
      select case
        when input.household_category is not null then 'household'
        when input.value = 'milch' then 'milk'
        else public.catalog_search_intent(input.value)
      end as kind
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
    where intent.kind = 'household' and s.category = intent.household_category
      and (s.basic_type = intent.household_basic or s.haystack ~ intent.article_pattern)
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
        when intent.kind = 'household' then 'household'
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
