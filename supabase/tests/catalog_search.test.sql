-- Suchtabelle (20261214170000): catalog_page und public_catalog_categories vor der Migration (Fassung
-- 20261214150000 als pg_temp-Kopie) gegen die neue Fassung, in derselben Transaktion als anon; ganze Zeilen samt
-- Reihenfolge, auch Seite 2. Dazu: Tabelle = Artikel der Katalogsicht, price_days = has_price der Sicht, und die
-- Trigger schreiben Preis- und Kategorieänderungen nach. Alles wird zurückgerollt; Ausgabe über die Fehlermeldung.
begin;
create function pg_temp.catalog_page_old(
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

create temp view old_categories as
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
grant select on old_categories to anon;
create temp table results(n serial, call text, rows_old int, rows_new int, same boolean, ms_old numeric, ms_new numeric);
grant all on results to anon;
grant usage, select on sequence results_n_seq to anon;
set local role anon;
set local statement_timeout = 0;
do $do$
declare
  calls text[][] := array[
    ['milch', '{"term":"milch"}'],
    ['milch priced', '{"term":"milch","only_priced":true}'],
    ['butter', '{"term":"butter"}'],
    ['spaghetti', '{"term":"spaghetti"}'],
    ['pinot grigio', '{"term":"pinot grigio"}'],
    ['vollmilch', '{"term":"vollmilch"}'],
    ['coca-cola', '{"term":"coca-cola"}'],
    ['3,5 milch', '{"term":"milch 3,5"}'],
    ['barcode 4071800031897', '{"term":"4071800031897"}'],
    ['barcode priced', '{"term":"4071800031897","only_priced":true}'],
    ['barcode 4337256279086', '{"term":"4337256279086"}'],
    ['leer', '{"term":""}'],
    ['leer priced', '{"term":"","only_priced":true}'],
    ['getraenke', '{"term":"","categories":["Getränke"]}'],
    ['getraenke priced', '{"term":"","categories":["Getränke"],"only_priced":true}'],
    ['gouda kaese', '{"term":"gouda","categories":["Käse"]}'],
    ['sub', '{"term":"","subcategories":["Butter & Margarine"]}'],
    ['milch 100', '{"term":"milch","page_size":100}'],
    ['ei', '{"term":"ei"}'],
    ['x', '{"term":"x"}'],
    ['nur zeichen', '{"term":" - "}'],
    ['bio milch', '{"term":"bio milch"}'],
    ['tomaten obst', '{"term":"tomaten","categories":["Obst & Gemüse"]}'],
    ['produkt-id', '{"term":"gtin_4063367635113"}'],
    ['artikel-id', '{"term":"2762e1cd-7958-5882-b392-01832dff5cfa"}'],
    ['rewe bio', '{"term":"rewe bio"}'],
    ['kaese priced', '{"term":"käse","only_priced":true}']
  ];
  i int; a jsonb; t0 timestamptz; t1 timestamptz; d_old text; d_new text; n_old int; n_new int; ms_old numeric;
  last_name text; last_id uuid;
begin
  for i in 1..array_length(calls, 1) loop
    a := calls[i][2]::jsonb;
    t0 := clock_timestamp();
    select md5(coalesce(string_agg(row_to_json(c)::text, '|' order by c.ordinality), '')), count(*) into d_old, n_old
    from pg_temp.catalog_page_old(term => coalesce(a->>'term', ''),
           categories => case when a ? 'categories' then array(select jsonb_array_elements_text(a->'categories')) end,
           subcategories => case when a ? 'subcategories' then array(select jsonb_array_elements_text(a->'subcategories')) end,
           page_size => coalesce((a->>'page_size')::int, 40),
           only_priced => coalesce((a->>'only_priced')::boolean, false)) with ordinality as c;
    ms_old := round(extract(epoch from clock_timestamp() - t0) * 1000);
    t1 := clock_timestamp();
    select md5(coalesce(string_agg(row_to_json(c)::text, '|' order by c.ordinality), '')), count(*) into d_new, n_new
    from public.catalog_page(term => coalesce(a->>'term', ''),
           categories => case when a ? 'categories' then array(select jsonb_array_elements_text(a->'categories')) end,
           subcategories => case when a ? 'subcategories' then array(select jsonb_array_elements_text(a->'subcategories')) end,
           page_size => coalesce((a->>'page_size')::int, 40),
           only_priced => coalesce((a->>'only_priced')::boolean, false)) with ordinality as c;
    insert into results(call, rows_old, rows_new, same, ms_old, ms_new)
    values (calls[i][1], n_old, n_new, d_old = d_new, ms_old, round(extract(epoch from clock_timestamp() - t1) * 1000));
  end loop;
  -- Seite 2 von „milch“ und „milch“ mit only_priced (Cursor = 40. Zeile der ersten Seite).
  for i in 0..1 loop
    select c.name, c.article_id into last_name, last_id
    from public.catalog_page(term => 'milch', only_priced => i = 1) with ordinality as c where c.ordinality = 40;
    select md5(coalesce(string_agg(row_to_json(c)::text, '|' order by c.ordinality), '')), count(*) into d_old, n_old
    from pg_temp.catalog_page_old(term => 'milch', after_name => last_name, after_article => last_id, only_priced => i = 1)
         with ordinality as c;
    select md5(coalesce(string_agg(row_to_json(c)::text, '|' order by c.ordinality), '')), count(*) into d_new, n_new
    from public.catalog_page(term => 'milch', after_name => last_name, after_article => last_id, only_priced => i = 1)
         with ordinality as c;
    insert into results(call, rows_old, rows_new, same) values ('milch Seite 2' || case when i = 1 then ' priced' else '' end, n_old, n_new, d_old = d_new);
  end loop;
  select md5(string_agg(row_to_json(c)::text, '|' order by category)), count(*) into d_old, n_old from old_categories c;
  select md5(string_agg(row_to_json(c)::text, '|' order by category)), count(*) into d_new, n_new from public.public_catalog_categories c;
  insert into results(call, rows_old, rows_new, same) values ('Kategorien', n_old, n_new, d_old = d_new);
end
$do$;
reset role;

-- Gleiche Artikel und gleiches „hat Preis“ wie die Katalogsicht.
do $chk$
declare missing int; extra int; price_diff int;
begin
  select count(*) into missing from public.catalog_articles a join public.products p on p.id = a.product_id
  where a.review_status = 'verified' and not exists (select 1 from public.catalog_search s where s.article_id = a.id);
  select count(*) into extra from public.catalog_search s
  where not exists (select 1 from public.catalog_articles a join public.products p on p.id = a.product_id
                    where a.id = s.article_id and a.review_status = 'verified');
  select count(*) into price_diff from public.public_catalog_articles v
  join public.catalog_search s on s.article_id = v.article_id
  where v.has_price is distinct from (s.price_days @> now());
  assert missing = 0 and extra = 0 and price_diff = 0,
    format('Suchtabelle weicht ab: fehlend %s, zu viel %s, has_price anders %s', missing, extra, price_diff);
end
$chk$;

-- Trigger: Preis läuft ab → kein Preis mehr; Kategorie ändert sich → Tabelle folgt; neuer Name → Suchtext folgt.
do $trg$
declare art uuid; prod text; obs text;
begin
  select s.article_id, s.product_id into art, prod from public.catalog_search s
  where s.price_days @> now()
    and (select count(*) from public.price_observations po where po.article_id = s.article_id) = 1
  limit 1;
  select po.id into obs from public.price_observations po where po.article_id = art;
  update public.price_observations set valid_until = current_date - 1, valid_from = null where id = obs;
  assert not (select price_days @> now() from public.catalog_search where article_id = art), 'Preis-Trigger';
  update public.products set category = 'Testkategorie' where id = prod;
  assert (select category from public.catalog_search where article_id = art) = 'Testkategorie', 'Produkt-Trigger';
  update public.catalog_articles set name = 'Zzqtest Artikel' where id = art;
  assert (select haystack from public.catalog_search where article_id = art) like 'zzqtest artikel%', 'Artikel-Trigger';
  update public.catalog_articles set review_status = 'needs_review' where id = art;
  assert not exists (select 1 from public.catalog_search where article_id = art), 'Prüfstatus-Trigger';
end
$trg$;
do $out$ begin raise exception E'RESULTS\n%', (select string_agg(call || ' | ' || rows_old || '/' || rows_new || ' | ' || case when same then 'gleich' else 'ANDERS' end || ' | ' || coalesce(ms_old::text, '-') || ' / ' || coalesce(ms_new::text, '-') || ' ms', E'\n' order by n) from results); end $out$;
rollback;
