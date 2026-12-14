-- Reihenfolge der Suchtreffer nach Treffergüte (Migration 20261213120000_search_relevance.sql).
-- Eigene Testdaten mit einem Kunstwort, damit echte Artikel nicht stören; alles wird zurückgerollt.
begin;
do $test$
declare
  product_plain text := 'qxtest_plain';
  product_basic text := 'qxtest_basic';
  type_id text := 'qxtest_type';
  category text;
  expected text[] := array[
    'Zeta Qxkorb Bio',        -- 0: Basic, dessen Typ „Qxkorb frisch“ heißt
    'Qxkorb Omega',           -- 1: Name beginnt mit dem Suchwort, mit Preis
    'Qxkorb Alpha',           -- 1: ohne Preis
    'Qxkorbsuppe',            -- 1: ohne Preis
    'Hof Qxkorb Landfrisch',  -- 2: ganzes Wort im Namen
    'Bergqxkorb',             -- 3: nur Wortende
    'Nudeln Delta'            -- 3: nur über die Marke
  ];
  names text[] := '{}';
  page_names text[];
  page_ids uuid[];
  take int;
  probe text;
  started timestamptz;
  elapsed_ms numeric;
  last_name text;
  last_article uuid;
  pages int := 0;
  rows_seen int;
  omega uuid := gen_random_uuid();
begin
  select p.category into strict category from public.products p order by p.id limit 1;
  insert into public.products (id, name, category, package_size) values
    (product_plain, 'Qxkorb Testprodukt', category, '1 Stück'),
    (product_basic, 'Qxkorb Basic', category, '1 Stück');
  insert into public.product_types (id, name, reference_amount, reference_unit, position)
  values (type_id, 'Qxkorb frisch · 1 Stück', 1, 'Stück', 999);
  update public.products set basic_type = type_id where id = product_basic;

  insert into public.catalog_articles (id, product_id, product_type, source, source_product_ref, name, brand_name,
    brand_type, package, review_status, evidence_url)
  select coalesce(fixture.id, gen_random_uuid()), fixture.product_id, 'test', 'search-relevance-test', fixture.name,
         fixture.name, fixture.brand, 'unknown', '{"amount":"1","unit":"Stück","count":1,"total":"1","original":"1 Stück"}',
         'verified', 'https://example.org/test'
  from (values
    (null::uuid, product_basic, 'Zeta Qxkorb Bio', null::text),
    (omega, product_plain, 'Qxkorb Omega', null),
    (null, product_plain, 'Qxkorb Alpha', null),
    (null, product_plain, 'Qxkorbsuppe', null),
    (null, product_plain, 'Hof Qxkorb Landfrisch', null),
    (null, product_plain, 'Bergqxkorb', null),
    (null, product_plain, 'Nudeln Delta', 'Qxkorb Marke'),
    (null, product_plain, 'Ganz anders', null)
  ) as fixture(id, product_id, name, brand);

  insert into public.price_observations (id, product_id, article_id, product_name, retailer_name, price,
    observed_at, source, is_public, price_basis, country_code)
  values (gen_random_uuid(), product_plain, omega, 'Qxkorb Omega', 'Testmarkt', 1.99, now(), 'search-relevance-test',
          true, 'pack', 'DE');

  set local role anon;

  -- Eine Seite mit allem: genau die erwartete Reihenfolge, kein Nicht-Treffer.
  select array_agg(c.name order by c.ordinality) into page_names
  from public.catalog_page('qxkorb', page_size => 100) with ordinality c;
  assert page_names = expected, format('Reihenfolge falsch: %s', page_names);

  -- Blättern mit page_size 2 (die Funktion liefert eine Zeile mehr als Vorschau): mindestens drei Seiten,
  -- keine Lücke, nichts doppelt.
  loop
    select array_agg(c.name order by c.ordinality), array_agg(c.article_id order by c.ordinality)
      into page_names, page_ids
    from public.catalog_page('qxkorb', after_name => last_name, after_article => last_article, page_size => 2)
         with ordinality c;
    rows_seen := coalesce(array_length(page_names, 1), 0);
    exit when rows_seen = 0;
    pages := pages + 1;
    take := least(2, rows_seen);
    names := names || page_names[1:take];
    last_name := page_names[take];
    last_article := page_ids[take];
    exit when rows_seen <= 2;
    assert pages < 10, 'Blättern endet nicht';
  end loop;
  assert pages >= 3, format('nur %s Seiten', pages);
  assert names = expected, format('Blättern lückenhaft oder doppelt: %s', names);

  -- Ohne Suchwort weiter nach Namen.
  assert not exists (
    select 1 from (
      select c.name, lag(c.name) over (order by c.ordinality) as previous
      from public.catalog_page(page_size => 50) with ordinality c
    ) ordered where ordered.previous > ordered.name
  ), 'ohne Suchwort nicht nach Namen sortiert';

  -- Laufzeit mit dem echten Katalog: erste Seite „milch“ und „butter“ als anon.
  foreach probe in array array['milch', 'butter'] loop
    started := clock_timestamp();
    perform count(*) from public.catalog_page(probe, page_size => 40);
    elapsed_ms := extract(epoch from clock_timestamp() - started) * 1000;
    assert elapsed_ms < 1500, format('Suche „%s“ zu langsam: %s ms', probe, round(elapsed_ms));
  end loop;

  reset role;
  assert not (select prosecdef from pg_proc where oid = 'public.catalog_page(text,text[],text,uuid,integer,text[],boolean)'::regprocedure),
    'catalog RPC must enforce reader privileges';
  assert has_function_privilege('anon', 'public.catalog_page(text,text[],text,uuid,integer,text[],boolean)', 'execute'),
    'anon darf nicht suchen';
  assert has_function_privilege('authenticated', 'public.catalog_page(text,text[],text,uuid,integer,text[],boolean)', 'execute'),
    'authenticated darf nicht suchen';
end;
$test$;
rollback;
