-- Read-only regression checks against an imported catalog.
begin;
set local role anon;
do $test$
declare
  first_entry public.public_catalog_articles;
begin
  select * into first_entry from public.catalog_page(page_size => 1) limit 1;
  assert first_entry.article_id is not null, 'catalog is empty';
  assert (select count(*) from public.catalog_page(page_size => 1)) = 2,
    'catalog must return an extra row for pagination';
  assert exists (select 1 from public.catalog_page(first_entry.article_id::text) c
    where c.article_id = first_entry.article_id), 'article ID lookup failed';
  assert exists (select 1 from public.catalog_page(first_entry.gtin) c
    where c.article_id = first_entry.article_id), 'GTIN lookup failed';
  assert not exists (
    select 1 from public.catalog_page(after_name => first_entry.name, after_article => first_entry.article_id, page_size => 1) c
    where (c.name, c.article_id) <= (first_entry.name, first_entry.article_id)
  ), 'cursor repeated a row';
  assert not exists (
    select 1 from public.catalog_page('cola', page_size => 100) c
    where lower(concat_ws(' ', c.name, c.brand_name)) !~ '(^|[^[:alnum:]])cola|[[:alnum:]]{3}cola[ns]?([^[:alnum:]]|$)'
  ), 'search matched letters inside a word (Chocolate, Rucola for cola)';
  assert not exists (
    select 1 from public.catalog_page(categories => array[first_entry.category]) c
    where c.category <> first_entry.category
  ), 'category filter leaked other categories';
  assert exists (
    select 1 from public.public_catalog_articles a
    where not exists (select 1 from public.current_price_observations p where p.article_id = a.article_id)
  ), 'articles without prices are missing';
  assert not exists (
    select 1 from public.catalog_page(subcategories => array[first_entry.subcategory]) c
    where first_entry.subcategory is not null and c.subcategory <> first_entry.subcategory
  ), 'subcategory filter leaked other subcategories';
  -- Hauptkategorien kommen aus data/categories.json (recategorize_products.category_rows, Position =
  -- Reihenfolge in der Datei). Statt einer festen Zahl: vorhanden, lückenlos 0..n-1, „sonstiges“ dabei.
  assert (select count(*) from public.catalog_categories where parent_id is null) > 0,
    'Korblo main categories missing';
  assert (select array_agg(position order by position) from public.catalog_categories where parent_id is null)
       = (select array_agg(n) from generate_series(0, (select count(*) - 1 from public.catalog_categories where parent_id is null)::int) n),
    'main category positions are not 0..n-1 as in data/categories.json';
  assert exists (select 1 from public.catalog_categories where id = 'sonstiges' and parent_id is null),
    'main category sonstiges missing';
  assert not exists (
    select 1 from public.public_catalog_categories where category <> 'Sonstiges' and position = 999
  ), 'catalog uses a category outside data/categories.json';
  -- Jedes Bild mit Herkunft; Fotos (nicht image_ai) nur, wenn sie geprüft sind. Seit KI-Bildern
  -- (20261208170000) und verknüpften Fotos (20261211010000) stammt ein Foto nicht immer von der eigenen GTIN.
  assert not exists (
    select 1 from public.public_catalog_articles a
    where a.image_url is not null
      and (a.image_url not like 'https://%' or nullif(btrim(a.image_license), '') is null
           or nullif(btrim(a.image_attribution), '') is null)
  ), 'image lacks provenance';
  -- Seit 20261213150000 zeigt der Katalog statt des Open-Food-Facts-Fotos unsere Kopie (image_mirror_url, nur
  -- solange image_mirror_source = image_url), und Kastenbilder (neutral_packshots.source_gtin, geprüft über
  -- data/kasten_bilder.json) sind echte Fotos ohne image_ai.
  assert not exists (
    select 1 from public.public_catalog_articles a
    where a.image_url is not null and not a.image_ai
      and a.image_url not in (
        select o.image_url from public.off_products o where o.image_reviewed and o.image_url is not null
        union all
        select o.image_mirror_url from public.off_products o
        where o.image_reviewed and o.image_mirror_url is not null and o.image_mirror_source = o.image_url
        union all
        select n.image_url from public.neutral_packshots n where n.source_gtin is not null)
  ), 'photo without review';
  assert not has_table_privilege('anon', 'public.public_catalog_articles', 'insert'),
    'catalog grants write access';
  assert not (select prosecdef from pg_proc where oid = 'public.catalog_page(text,text[],text,uuid,integer,text[],boolean)'::regprocedure),
    'catalog RPC must enforce reader privileges';
end;
$test$;
rollback;
