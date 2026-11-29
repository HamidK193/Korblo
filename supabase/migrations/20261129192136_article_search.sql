-- 2026-11-29: Public article search (German full text + trigram word similarity for typos).
-- No new columns: anon/authenticated only read whitelisted columns, so the search
-- vector is an expression index over name/brand_name. RLS and grants stay unchanged.
create extension if not exists pg_trgm with schema extensions;

create index if not exists idx_catalog_articles_search_expression
  on public.catalog_articles using gin ((
    pg_catalog.setweight(pg_catalog.to_tsvector('pg_catalog.german'::regconfig, coalesce(name, '')), 'A')
    || pg_catalog.setweight(pg_catalog.to_tsvector('pg_catalog.german'::regconfig, coalesce(brand_name, '')), 'B')
  ));
create index if not exists idx_catalog_articles_name_trgm
  on public.catalog_articles using gin (pg_catalog.lower(name) extensions.gin_trgm_ops);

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
  ), hits as (
    select a.id, a.product_id, a.gtin, a.name, a.brand_name,
           pg_catalog.setweight(pg_catalog.to_tsvector('pg_catalog.german'::regconfig, coalesce(a.name, '')), 'A')
           || pg_catalog.setweight(pg_catalog.to_tsvector('pg_catalog.german'::regconfig, coalesce(a.brand_name, '')), 'B')
             as vector
    from public.catalog_articles a, params p
    where a.review_status = 'verified'
      and ((pg_catalog.setweight(pg_catalog.to_tsvector('pg_catalog.german'::regconfig, coalesce(a.name, '')), 'A')
            || pg_catalog.setweight(pg_catalog.to_tsvector('pg_catalog.german'::regconfig, coalesce(a.brand_name, '')), 'B'))
             OPERATOR(pg_catalog.@@) p.query
           or p.term OPERATOR(extensions.<%) pg_catalog.lower(a.name))
  )
  select h.id, h.product_id, h.gtin, h.name, h.brand_name,
         best.price, best.observed_at, coalesce(best.offer_count, 0),
         case when o.image_reviewed then o.image_url end,
         (pg_catalog.ts_rank(h.vector, p.query)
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

comment on function public.search_articles(text, int) is
  'Verified catalog articles by name/brand (German stemming, typo-tolerant), cheapest current price, reviewed image only.';
revoke all on function public.search_articles(text, int) from public;
grant execute on function public.search_articles(text, int) to anon, authenticated, service_role;
