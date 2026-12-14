-- Diagnose 14.12.2026: Ergebnisse (md5 der Artikel-IDs in Reihenfolge) und Laufzeit von catalog_page und
-- public_catalog_categories als anon, je zweimal. Alles wird zurückgerollt; Ausgabe über die Fehlermeldung.
begin;
create temp table results(n serial, call text, run int, rows int, digest text, ms numeric);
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
    ['coca cola', '{"term":"coca-cola"}'],
    ['barcode 4071800031897', '{"term":"4071800031897"}'],
    ['barcode priced', '{"term":"4071800031897","only_priced":true}'],
    ['barcode 4337256279086', '{"term":"4337256279086"}'],
    ['getraenke', '{"term":"","categories":["Getränke"]}'],
    ['getraenke priced', '{"term":"","categories":["Getränke"],"only_priced":true}'],
    ['kaese sub', '{"term":"gouda","categories":["Käse"]}']
  ];
  i int; run int; args jsonb; t0 timestamptz; ids text; cnt int;
  last_name text; last_id uuid;
begin
  for run in 1..2 loop
    for i in 1..array_length(calls, 1) loop
      args := calls[i][2]::jsonb;
      t0 := clock_timestamp();
      select string_agg(c.article_id::text, ',' order by o), count(*) into ids, cnt
      from public.catalog_page(
             term => coalesce(args->>'term', ''),
             categories => case when args ? 'categories' then array(select jsonb_array_elements_text(args->'categories')) end,
             only_priced => coalesce((args->>'only_priced')::boolean, false)) with ordinality as c(article_id, product_id, gtin, name, brand_name, brand_type, category, package_size, image_url, image_thumb_url, image_source_url, image_license, image_attribution, source_url, labels_tags, subcategory, image_ai, extra_categories, basic_type, has_price, family_key, package, o);
      insert into results(call, run, rows, digest, ms)
      values (calls[i][1], run, cnt, md5(coalesce(ids, '')), round(extract(epoch from clock_timestamp() - t0) * 1000));
    end loop;
    -- Zweite Seite von „milch“ (Cursor).
    select c.name, c.article_id into last_name, last_id
    from public.catalog_page(term => 'milch', page_size => 40) with ordinality as c(article_id, product_id, gtin, name, brand_name, brand_type, category, package_size, image_url, image_thumb_url, image_source_url, image_license, image_attribution, source_url, labels_tags, subcategory, image_ai, extra_categories, basic_type, has_price, family_key, package, o)
    where o = 40;
    t0 := clock_timestamp();
    select string_agg(c.article_id::text, ',' order by o), count(*) into ids, cnt
    from public.catalog_page(term => 'milch', after_name => last_name, after_article => last_id) with ordinality as c(article_id, product_id, gtin, name, brand_name, brand_type, category, package_size, image_url, image_thumb_url, image_source_url, image_license, image_attribution, source_url, labels_tags, subcategory, image_ai, extra_categories, basic_type, has_price, family_key, package, o);
    insert into results(call, run, rows, digest, ms)
    values ('milch page 2', run, cnt, md5(coalesce(ids, '')), round(extract(epoch from clock_timestamp() - t0) * 1000));
    t0 := clock_timestamp();
    select string_agg(category || ':' || article_count || ':' || coalesce(category_id, '') || ':' || position, ',' order by category), count(*)
      into ids, cnt from public.public_catalog_categories;
    insert into results(call, run, rows, digest, ms)
    values ('categories', run, cnt, md5(coalesce(ids, '')), round(extract(epoch from clock_timestamp() - t0) * 1000));
  end loop;
end
$do$;
reset role;
do $out$ begin raise exception E'RESULTS\n%', (select string_agg(call || ' | run ' || run || ' | ' || rows || ' | ' || digest || ' | ' || ms || ' ms', E'\n' order by n) from results); end $out$;
rollback;
