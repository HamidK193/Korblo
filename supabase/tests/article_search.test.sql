-- Checks for migration 20261129192136_article_search (+ 20261129192317 typo fallback) (public.search_articles).
-- Read-only against real catalog data; run as postgres (psql or dashboard SQL editor).
begin;
do $test$
declare
  art record;
  typo text;
  n bigint;
begin
  assert has_function_privilege('anon', 'public.search_articles(text,integer)', 'execute'), 'anon cannot execute';
  assert not (select prosecdef from pg_proc where oid = 'public.search_articles(text,integer)'::regprocedure), 'RPC is definer';

  select a.id, lower(a.name) as name into art from public.catalog_articles a
   where a.review_status = 'verified' and a.name ~ '^[A-Za-z]{6,}( |$)' order by a.id limit 1;
  assert art.id is not null, 'fixture article missing';
  -- Drop one letter of the first word (the common typo; word_similarity threshold stays 0.6).
  typo := overlay(split_part(art.name, ' ', 1) placing '' from 4 for 1);

  set local role anon;
  assert (select count(*) from public.search_articles(null)) = 0, 'NULL query accepted';
  assert (select count(*) from public.search_articles(' x ')) = 0, 'one-character query accepted';
  assert (select count(*) from public.search_articles(repeat('x', 81))) = 0, '81 characters accepted';
  assert (select count(*) from public.search_articles('milch', 7)) <= 7, 'max_results ignored';
  assert (select count(*) from public.search_articles('milch', 500)) <= 50, 'max_results not capped';
  assert exists (select 1 from public.search_articles(split_part(art.name, ' ', 1), 50) s where s.article_id = art.id)
      or (select count(*) from public.search_articles(split_part(art.name, ' ', 1), 50)) = 50, 'exact word not found';
  select count(*) into n from public.search_articles(typo, 50);
  assert n > 0, 'typo finds nothing';
  assert not exists (
    select 1 from public.search_articles('milch', 50) s
      join public.catalog_articles a on a.id = s.article_id where a.review_status <> 'verified'), 'unverified article returned';
  assert not exists (
    select 1 from public.search_articles('milch', 50) s
      join public.off_products o on o.gtin = s.gtin where s.image_url is not null and not o.image_reviewed), 'unreviewed image returned';
  reset role;
  raise notice 'article search tests passed';
end;
$test$;
rollback;
