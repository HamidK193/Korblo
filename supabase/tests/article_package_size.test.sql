-- Checks for migration 20261210020000_article_package_size: an offer without GTIN shows its own
-- package (10-l crate) instead of the standard size of its product type, and an article with GTIN
-- keeps the product's size. All writes roll back.
-- Built-in assertions only, so it runs without pgTAP, e.g. via psql or MCP execute_sql.
begin;
do $test$
declare
  offer uuid;
  shown text;
begin
  select a.id into offer from public.catalog_articles a
  join public.products p on p.id = a.product_id
  where a.gtin is null and a.review_status = 'verified' and nullif(btrim(p.package_size), '') is not null
  limit 1;
  assert offer is not null, 'catalog has no verified offer without GTIN';
  update public.catalog_articles
  set package = '{"unit": "ml", "count": 1, "total": "10000", "amount": "10000", "original": "10 l"}'::jsonb
  where id = offer;

  set local role anon;
  select c.package_size into shown from public.public_catalog_articles c where c.article_id = offer;
  assert shown = '10 l', format('offer must show its own package, got %s', shown);
  reset role;

  -- Articles with GTIN keep the product size when it is known.
  assert not exists (
    select 1 from public.public_catalog_articles c
    join public.catalog_articles a on a.id = c.article_id
    join public.products p on p.id = a.product_id
    where a.gtin is not null and nullif(btrim(p.package_size), '') is not null
      and p.package_size not ilike 'unbekannt%' and c.package_size is distinct from p.package_size
  ), 'articles with GTIN must keep the product size';
end
$test$;
rollback;
