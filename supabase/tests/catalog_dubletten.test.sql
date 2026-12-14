-- Dubletten in der Suche (20261214200000): neue catalog_page gegen die Fassung 20261214170000 (pg_temp-Kopie) in
-- derselben Transaktion als anon. Alle Seiten je Suchwort: keine Dublette doppelt, nichts verloren (jede Gruppe der
-- alten Treffer kommt genau einmal vor), genaue Treffer bleiben, Laufzeit je erste Seite. Alles wird zurückgerollt.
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
    where not (select barcode from search) and not (select has_words from search)
    union all
    select s.* from public.catalog_search s
    where not (select barcode from search) and (select has_words from search)
      and s.haystack like (select pattern from search)
    union all
    select s.* from public.catalog_search s
    where (select barcode from search) and s.gtin = (select value from search)
    union all
    select s.* from public.catalog_search s
    where not (select barcode from search) and (select has_words from search)
      and s.product_id = (select value from search) and s.haystack not like (select pattern from search)
    union all
    select s.* from public.catalog_search s
    where not (select barcode from search) and (select has_words from search)
      and s.article_id = (select article_ref from search) and s.product_id is distinct from (select value from search)
      and s.haystack not like (select pattern from search)
  ), candidates as not materialized (
    select f.* from found f
    where (categories is null or f.category = any(categories) or f.extra_categories && categories)
      and (subcategories is null or f.subcategory = any(subcategories))
  ), scored as not materialized (
    -- hit 0: alle Suchwörter am Wortanfang (oder genaue GTIN/ID), 1: mindestens eines nur am Wortende,
    -- 2: kein Treffer (wie bisher).
    select c.article_id, c.name, c.basic_type, c.lower_name, c.price_days, input.value as value,
           case when input.value in (lower(c.gtin), lower(c.product_id), c.article_id::text) then 0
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
    where char_length(input.value) <= 80
  ), hits as not materialized (
    select s.*,
           case when s.value = '' and not coalesce(only_priced, false) then true
                else s.price_days @> now() end as has_price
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
  -- Nur die Artikel der Seite aus der Katalogansicht holen (Bilder, Preise), je Artikel über den Primärschlüssel.
  -- „offset 0“ hält den Planer davon ab, die Unterabfrage in einen Join mit der ganzen Sicht aufzulösen (sonst
  -- baut er alle 28.000 Artikel samt Bildern auf, kalt mehrere Sekunden).
  select c.*
  from page
  cross join lateral (
    select v.* from public.public_catalog_articles v where v.article_id = page.article_id offset 0
  ) c
  order by page.rank, page.no_price, page.name, page.article_id;
$$;

create temp table results(n serial, line text);
grant all on results to anon;
grant usage, select on sequence results_n_seq to anon;
grant execute on function pg_temp.catalog_page_old(text, text[], text, uuid, int, text[], boolean) to anon;
set local role anon;
set local statement_timeout = 0;
do $do$
declare
  terms text[] := array['butter', 'milch', 'cordon bleu', 'filetsteaks', 'butter', 'käse', 'hähnchen', 'cola', 'joghurt'];
  term text; priced boolean; ids uuid[]; old_ids uuid[]; page uuid[]; last_name text; last_id uuid; pages int;
  t0 timestamptz; ms int; doubled int; lost int; groups_old int; extra int;
begin
  foreach term in array terms loop
    foreach priced in array array[false, true] loop
      -- neu: alle Seiten
      ids := '{}'; last_name := null; last_id := null; pages := 0;
      loop
        t0 := clock_timestamp();
        select array_agg(c.article_id order by c.ordinality),
               (array_agg(c.name order by c.ordinality) filter (where c.ordinality <= 100))[100],
               (array_agg(c.article_id order by c.ordinality) filter (where c.ordinality <= 100))[100]
          into page, last_name, last_id
        from public.catalog_page(term, after_name => last_name, after_article => last_id, page_size => 100,
                                 only_priced => priced) with ordinality c;
        if pages = 0 then ms := round(extract(epoch from clock_timestamp() - t0) * 1000); end if;
        exit when page is null;
        ids := ids || page[1:least(cardinality(page), 100)];
        pages := pages + 1;
        exit when cardinality(page) <= 100 or pages >= 80;
      end loop;
      -- alt: alle Treffer auf einmal
      old_ids := '{}'; last_name := null; last_id := null;
      for i in 1..200 loop
        select array_agg(c.article_id order by c.ordinality),
               (array_agg(c.name order by c.ordinality) filter (where c.ordinality <= 100))[100],
               (array_agg(c.article_id order by c.ordinality) filter (where c.ordinality <= 100))[100]
          into page, last_name, last_id
        from pg_temp.catalog_page_old(term, after_name => last_name, after_article => last_id, page_size => 100,
                                      only_priced => priced) with ordinality c;
        exit when page is null;
        old_ids := old_ids || page[1:least(cardinality(page), 100)];
        exit when cardinality(page) <= 100;
      end loop;
      select count(*) - count(distinct coalesce(s.dup_key, s.article_id::text)) into doubled
      from unnest(ids) i join public.catalog_search s on s.article_id = i;
      select count(distinct coalesce(s.dup_key, s.article_id::text)) into groups_old
      from unnest(old_ids) i join public.catalog_search s on s.article_id = i;
      select count(*) into lost from (
        select distinct coalesce(s.dup_key, s.article_id::text) as k
        from unnest(old_ids) i join public.catalog_search s on s.article_id = i
        except
        select coalesce(s.dup_key, s.article_id::text) from unnest(ids) i join public.catalog_search s on s.article_id = i
      ) x;
      select count(*) into extra from unnest(ids) i where not (i = any(old_ids));
      insert into results(line) values (format('%s%s | alt %s Artikel in %s Gruppen | neu %s | doppelt %s | verloren %s | fremd %s | erste Seite %s ms',
        term, case when priced then ' (mit Preis)' else '' end, cardinality(old_ids), groups_old, cardinality(ids),
        doubled, lost, extra, ms));
    end loop;
  end loop;
  -- leere Suche: erste Seite und Zeit
  t0 := clock_timestamp();
  perform count(*) from public.catalog_page('', page_size => 40);
  insert into results(line) values (format('leer | erste Seite %s ms', round(extract(epoch from clock_timestamp() - t0) * 1000)));
  t0 := clock_timestamp();
  perform count(*) from public.catalog_page('', page_size => 40, only_priced => true);
  insert into results(line) values (format('leer mit Preis | erste Seite %s ms', round(extract(epoch from clock_timestamp() - t0) * 1000)));
  -- genauer Barcode-Treffer einer Kopie bleibt sichtbar
  insert into results(line)
  select format('Barcode der Kopie %s | gefunden %s', s.gtin,
                (select count(*) from public.catalog_page(s.gtin) c where c.article_id = s.article_id))
  from public.catalog_search s
  where s.gtin is not null and s.dup_key in (select dup_key from public.catalog_search where dup_key is not null
                                             group by dup_key having count(*) > 1)
  order by s.article_id limit 3;
end
$do$;
reset role;
do $out$ begin raise exception E'RESULTS\n%', (select string_agg(line, E'\n' order by n) from results); end $out$;
rollback;
