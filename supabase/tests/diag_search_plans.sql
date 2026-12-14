-- Diagnose 14.12.2026: Abfragepläne als anon (alles wird zurückgerollt).
begin;
create temp table plans(n serial, q text, line text);
grant all on plans to anon;
grant usage, select on sequence plans_n_seq to anon;
set local role anon;
set local statement_timeout = 0;
do $do$
declare r record;
begin
  for r in execute $q$explain (analyze, buffers, format text) with input as (
    select lower(btrim(coalesce('4071800031897'::text, ''))) as value
  ), words as materialized (
    
    
    select w.word,
           '(^|[^[:alnum:]])' || w.word as word_start,
           '[[:alnum:]]{3}' || w.word || '[ns]?([^[:alnum:]]|$)' as word_end,
           '(^|[^[:alnum:]])' || w.word || '([^[:alnum:]]|$)' as whole_word
    from input
    cross join lateral regexp_split_to_table(input.value, '[^[:alnum:]]+') as w(word)
    where w.word <> ''
  ), basic_types as materialized (
    
    select t.id
    from public.product_types t
    where exists (select 1 from words)
      and not exists (select 1 from words w where lower(t.name) !~ w.word_start)
  ), scored as not materialized (
    
    
    select c.article_id, c.name, c.basic_type, c.has_price, input.value as value, n.lower_name,
           case when input.value in (lower(c.gtin), lower(c.product_id), c.article_id::text) then 0
                else coalesce((
                  select max(case when strpos(t.haystack, w.word) = 0 then 2
                                  when t.haystack ~ w.word_start then 0
                                  when t.haystack ~ w.word_end then 1
                                  else 2 end)
                  from words w
                ), 0) end as hit,
           input.value in (lower(c.gtin), lower(c.product_id), c.article_id::text) as exact
    from public.public_catalog_articles c
    cross join input
    cross join lateral (select lower(concat_ws(' ', c.name, c.brand_name)) as haystack) t
    cross join lateral (select lower(c.name) as lower_name) n
    where char_length(input.value) <= 80
      and (null::text[] is null or c.category = any(null::text[]) or c.extra_categories && null::text[])
      and (null::text[] is null or c.subcategory = any(null::text[]))
  ), ranked as not materialized (
    select s.article_id, s.name,
           case when s.value = '' then 0
                when s.exact or s.basic_type in (select id from basic_types) then 0
                when strpos(s.lower_name, s.value) = 1 then 1
                when not exists (select 1 from words w where s.lower_name !~ w.whole_word) then 2
                else 3 end as rank,
           
           case when s.value = '' or s.has_price then 0 else 1 end as no_price
    from scored s
    where s.hit < 2
      and (not coalesce(false, false) or s.has_price)
  ), cursor_key as (
    select k.rank, k.no_price from ranked k where k.article_id = null::uuid limit 1
  ), page as (
    select r.article_id, r.name, r.rank, r.no_price
    from ranked r
    where (null::text is null and null::uuid is null)
       or (r.rank, r.no_price, r.name, r.article_id) > (
            coalesce((select rank from cursor_key), 0),
            coalesce((select no_price from cursor_key), 0),
            null::text, null::uuid)
    order by r.rank, r.no_price, r.name, r.article_id
    limit (greatest(1, least(coalesce(40, 40), 100)) + 1)
  )
  select c.*
  from page
  join public.public_catalog_articles c on c.article_id = page.article_id
  order by page.rank, page.no_price, page.name, page.article_id;$q$ loop
    insert into plans(q, line) values ('barcode', r."QUERY PLAN");
  end loop;
  for r in execute $q$explain (analyze, buffers, format text) with input as (
    select lower(btrim(coalesce('milch'::text, ''))) as value
  ), words as materialized (
    
    
    select w.word,
           '(^|[^[:alnum:]])' || w.word as word_start,
           '[[:alnum:]]{3}' || w.word || '[ns]?([^[:alnum:]]|$)' as word_end,
           '(^|[^[:alnum:]])' || w.word || '([^[:alnum:]]|$)' as whole_word
    from input
    cross join lateral regexp_split_to_table(input.value, '[^[:alnum:]]+') as w(word)
    where w.word <> ''
  ), basic_types as materialized (
    
    select t.id
    from public.product_types t
    where exists (select 1 from words)
      and not exists (select 1 from words w where lower(t.name) !~ w.word_start)
  ), scored as not materialized (
    
    
    select c.article_id, c.name, c.basic_type, c.has_price, input.value as value, n.lower_name,
           case when input.value in (lower(c.gtin), lower(c.product_id), c.article_id::text) then 0
                else coalesce((
                  select max(case when strpos(t.haystack, w.word) = 0 then 2
                                  when t.haystack ~ w.word_start then 0
                                  when t.haystack ~ w.word_end then 1
                                  else 2 end)
                  from words w
                ), 0) end as hit,
           input.value in (lower(c.gtin), lower(c.product_id), c.article_id::text) as exact
    from public.public_catalog_articles c
    cross join input
    cross join lateral (select lower(concat_ws(' ', c.name, c.brand_name)) as haystack) t
    cross join lateral (select lower(c.name) as lower_name) n
    where char_length(input.value) <= 80
      and (null::text[] is null or c.category = any(null::text[]) or c.extra_categories && null::text[])
      and (null::text[] is null or c.subcategory = any(null::text[]))
  ), ranked as not materialized (
    select s.article_id, s.name,
           case when s.value = '' then 0
                when s.exact or s.basic_type in (select id from basic_types) then 0
                when strpos(s.lower_name, s.value) = 1 then 1
                when not exists (select 1 from words w where s.lower_name !~ w.whole_word) then 2
                else 3 end as rank,
           
           case when s.value = '' or s.has_price then 0 else 1 end as no_price
    from scored s
    where s.hit < 2
      and (not coalesce(false, false) or s.has_price)
  ), cursor_key as (
    select k.rank, k.no_price from ranked k where k.article_id = null::uuid limit 1
  ), page as (
    select r.article_id, r.name, r.rank, r.no_price
    from ranked r
    where (null::text is null and null::uuid is null)
       or (r.rank, r.no_price, r.name, r.article_id) > (
            coalesce((select rank from cursor_key), 0),
            coalesce((select no_price from cursor_key), 0),
            null::text, null::uuid)
    order by r.rank, r.no_price, r.name, r.article_id
    limit (greatest(1, least(coalesce(40, 40), 100)) + 1)
  )
  select c.*
  from page
  join public.public_catalog_articles c on c.article_id = page.article_id
  order by page.rank, page.no_price, page.name, page.article_id;$q$ loop
    insert into plans(q, line) values ('milch', r."QUERY PLAN");
  end loop;
  for r in execute $q$explain (analyze, buffers, format text) select * from public.public_catalog_categories$q$ loop
    insert into plans(q, line) values ('categories', r."QUERY PLAN");
  end loop;
end
$do$;
reset role;
do $out$ begin raise exception E'PLANS\n%', (select string_agg(q || ' | ' || line, E'\n' order by n) from plans); end $out$;
rollback;
