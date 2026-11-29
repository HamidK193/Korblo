-- 2026-11-29: Typo fallback for search_articles. The indexed <% operator uses the
-- default word-similarity threshold 0.6 (not changeable on Supabase), which misses one
-- dropped letter in short words (~0.5). Only when the indexed search finds nothing, a
-- sequential word_similarity >= 0.5 pass runs (~175 ms on 28k articles).
create or replace function public.search_articles(q text, max_results int default 30)
returns table (
  article_id uuid,
  product_id text,
  gtin text,
  name text,
  brand_name text,
  best_price numeric,
  best_price_observed_at timestamptz,
  offer_count int,
  image_url text,
  rank real
)
language sql stable security invoker
set search_path = ''
as $$
  with params as (
    select pg_catalog.lower(pg_catalog.btrim(q)) as term,
           pg_catalog.websearch_to_tsquery('pg_catalog.german'::regconfig, pg_catalog.btrim(q)) as query,
           greatest(1, least(coalesce(max_results, 30), 50)) as result_limit
    where pg_catalog.char_length(pg_catalog.btrim(q)) between 2 and 80
  ), strict_hits as (
    select a.id, a.product_id, a.gtin, a.name, a.brand_name
    from public.catalog_articles a, params p
    where a.review_status = 'verified'
      and ((pg_catalog.setweight(pg_catalog.to_tsvector('pg_catalog.german'::regconfig, coalesce(a.name, '')), 'A')
            || pg_catalog.setweight(pg_catalog.to_tsvector('pg_catalog.german'::regconfig, coalesce(a.brand_name, '')), 'B'))
             OPERATOR(pg_catalog.@@) p.query
           or p.term OPERATOR(extensions.<%) pg_catalog.lower(a.name))
  ), fuzzy_hits as (
    select a.id, a.product_id, a.gtin, a.name, a.brand_name
    from public.catalog_articles a, params p
    where not exists (select 1 from strict_hits)
      and a.review_status = 'verified'
      and extensions.word_similarity(p.term, pg_catalog.lower(a.name)) >= 0.5
  ), hits as (
    select * from strict_hits
    union all
    select * from fuzzy_hits
  )
  select h.id, h.product_id, h.gtin, h.name, h.brand_name,
         best.price, best.observed_at, coalesce(best.offer_count, 0),
         case when o.image_reviewed then o.image_url end,
         (pg_catalog.ts_rank(
            pg_catalog.setweight(pg_catalog.to_tsvector('pg_catalog.german'::regconfig, coalesce(h.name, '')), 'A')
            || pg_catalog.setweight(pg_catalog.to_tsvector('pg_catalog.german'::regconfig, coalesce(h.brand_name, '')), 'B'),
            p.query)
          + extensions.word_similarity(p.term, pg_catalog.lower(h.name))
          + case when best.price is not null then 0.05 else 0 end)::real as rank
  from hits h
  cross join params p
  left join public.off_products o on o.gtin = h.gtin
  left join lateral (
    -- Cheapest current offer; offer_count counts all current offers of the article.
    select c.price, c.observed_at, (pg_catalog.count(*) over ())::int as offer_count
    from public.current_price_observations c
    where c.article_id = h.id
    order by c.price, c.observed_at desc, c.id
    limit 1
  ) best on true
  order by rank desc, h.name, h.id
  limit (select result_limit from params);
$$;
