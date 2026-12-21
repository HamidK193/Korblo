-- Gemeinsame Alias-Suche, geprüft mit den Rechten eines abgemeldeten App-Nutzers.
begin;
do $test$
declare
  pair record;
  expected uuid[];
  actual uuid[];
  cursor_article uuid;
  cursor_name text;
begin
  insert into public.products (id, name, category, subcategory, package_size)
  values ('language-search-water-still', 'Aaa Beispielquelle Naturell', 'Getränke', 'Wasser still', '1 l'),
         ('language-search-water-medium', 'Aaa Beispielquelle Medium', 'Getränke', 'Wasser mit Kohlensäure', '1 l'),
         ('language-search-cat', 'Aaa Beispiel Leckerli', 'Tierfutter', 'Katze', '90 g'),
         ('language-search-milka', 'Aaa Beispiel Tafelschokolade Haselnuss', 'Süßes & Snacks', 'Schokolade & Riegel', '100 g'),
         ('language-search-bar', 'Aaa Beispiel Duplo', 'Süßes & Snacks', 'Schokolade & Riegel', '110 g'),
         ('language-search-milk', 'Aaa Beispiel Vollmilch', 'Milch, Molkerei & Eier', 'Milch & Milchgetränke', '1000 ml'),
         ('language-search-smaller-milk', 'Aaa Beispiel Milch Laktosefrei', 'Milch, Molkerei & Eier', 'Milch & Milchgetränke', '500 ml'),
         ('language-search-oat', 'Aaa Beispiel Haferdrink Milch Alternative', 'Milch, Molkerei & Eier', 'Milch & Milchgetränke', '1 l'),
         ('language-search-chocomilk', 'Aaa Beispiel Schokoladen-Milch', 'Milch, Molkerei & Eier', 'Milch & Milchgetränke', '1 l'),
         ('language-search-unpriced', 'Aaa Beispiel Alpenmilch', 'Milch, Molkerei & Eier', 'Milch & Milchgetränke', '1 l'),
         ('language-search-bread', 'Aaa Beispiel Bauernbrot', 'Brot & Backwaren', 'Brot', '400 g'),
         ('language-search-eggs', 'Aaa Beispiel Freilandeier', 'Milch, Molkerei & Eier', 'Eier', '6 Stück'),
         ('language-search-pasta', 'Aaa Beispiel Nudeln', 'Kochen & Backen', 'Nudeln, Reis & Beilagen', '500 g'),
         ('language-search-rice', 'Aaa Beispiel Reis', 'Kochen & Backen', 'Nudeln, Reis & Beilagen', '500 g'),
         ('language-search-yogurt', 'Aaa Beispiel Joghurt', 'Milch, Molkerei & Eier', 'Joghurt & Quark', '200 g'),
         ('language-search-apple', 'Aaa Beispiel Apfel', 'Obst & Gemüse', 'Obst', '500 g'),
         ('language-search-butter', 'Aaa Beispiel Butter', 'Milch, Molkerei & Eier', 'Butter & Margarine', '250 g'),
         ('language-search-coffee', 'Aaa Beispiel Espresso', 'Frühstück', 'Kaffee', '250 g');

  insert into public.catalog_articles (id, product_id, name, gtin, brand_name, product_type, source, source_product_ref,
                                      brand_type, package, review_status, evidence_url)
  select gen_random_uuid(), p.id, p.name, case when p.id = 'language-search-bar' then '9999999999974' end,
         case when p.id = 'language-search-milka' then 'KatalogSprachtestMarke' end,
         'test', 'catalog-search-sprachen', p.id, 'unknown',
         case when p.id = 'language-search-milka' then '{"original":"80 g"}'::jsonb else '{}'::jsonb end,
         'verified', 'https://example.org/test'
  from public.products p where p.id like 'language-search-%';

  insert into public.price_observations (id, product_id, article_id, product_name, retailer_name, price,
                                         observed_at, source, is_public, price_basis, country_code)
  select gen_random_uuid(), a.product_id, a.id, a.name, 'Aaa Beispielmarkt', 1.99, now(), 'catalog-search-sprachen',
         true, 'pack', 'DE'
  from public.catalog_articles a
  where a.source = 'catalog-search-sprachen' and a.product_id <> 'language-search-unpriced';

  set local role anon;
  for pair in select * from (values
    ('Wasser', 'Water'), ('Wasser', 'SU'), ('Stilles Wasser', 'still  water'), ('Stilles Wasser', 'GAZSIZ SU'),
    ('Stilles Wasser', U&'gazsız\00A0su'),
    ('Katzenfutter', 'cat food'), ('Katzenfutter', 'kedi maması'), ('Schokolade', 'chocolate'),
    ('Schokolade', 'çikolata'), ('Schokolade', 'cikolata'), ('Schokolade', U&'C\0327I\0307KOLATA'),
    ('Milch', 'milk'), ('Milch', 'SÜT'), ('Milch', 'sut'),
    ('Brot', 'bread'), ('Brot', 'ekmek'), ('Eier', 'eggs'), ('Eier', 'yumurta'),
    ('Nudeln', 'pasta'), ('Nudeln', 'makarna'), ('Reis', 'rice'), ('Reis', 'pirinç'),
    ('Joghurt', 'yoghurt'), ('Joghurt', 'yoğurt'), ('Apfel', 'apple'), ('Apfel', 'elma'),
    ('Butter', 'tereyağı'), ('Kaffee', 'coffee'), ('Kaffee', 'kahve')
  ) p(german, foreign_term) loop
    select array_agg(r.article_id order by r.ordinality) into expected
    from public.catalog_page(pair.german, only_priced => true, page_size => 10) with ordinality r;
    select array_agg(r.article_id order by r.ordinality) into actual
    from public.catalog_page(pair.foreign_term, only_priced => true, page_size => 10) with ordinality r;
    assert expected is not null and expected = actual,
      format('Alias %s liefert dieselbe Reihenfolge wie %s', pair.foreign_term, pair.german);
  end loop;

  assert (select array_agg(product_id order by product_id) from public.catalog_page('süt', only_priced => true, page_size => 100)
          where product_id like 'language-search-%') = array['language-search-milk','language-search-smaller-milk'],
    'Milch findet weder Haferdrink, Schokomilch noch Artikel ohne beobachteten Preis';
  assert (select array_agg(product_id) from public.catalog_page(U&'1\202Fl süt', only_priced => true, page_size => 100)
          where product_id like 'language-search-%') = array['language-search-milk'],
    'Gemischte Suche prüft die Menge in der Packung auch bei anderer Einheit';
  assert (select array_agg(product_id) from public.catalog_page('KatalogSprachtestMarke 80 g çikolata', only_priced => true))
     = array['language-search-milka'], 'Gemischte Suche erhält Marke und Packung des konkreten Artikels';
  assert (select array_agg(product_id) from public.catalog_page('çikolata KatalogSprachtestMarke 80 g', only_priced => true))
    = array['language-search-milka'], 'Der Alias kann vor der Marke stehen';
  assert not exists (select from public.catalog_page('KatalogSprachtestMarke 100 g çikolata', only_priced => true)),
    'Die Standardgröße des Produkts ersetzt keine abweichende Angebotspackung';
  assert not exists (select from public.catalog_page('FremdeKatalogSprachtestMarke çikolata', only_priced => true)),
    'Fehlende Marke darf nicht durch den Alias verschwinden';
  assert not exists (select from public.catalog_search_phrase('milk chocolate')),
    'Zwei unabhängige Aliaswörter werden nicht zu einer einzigen Produktart zusammengezogen';
  assert not exists (select from public.catalog_search_phrase('watermelon milkshake')),
    'Alias wird nur als ganzes Wort abgeglichen';
  assert not exists (select from public.catalog_page('chocolate', categories => array['Getränke'])),
    'Kategoriefilter gilt auch bei Aliasen';
  assert (select array_agg(product_id) from public.catalog_page('9999999999974', only_priced => true)) =
    array['language-search-bar'], 'GTIN bleibt exakt';
  assert (select array_agg(product_id) from public.catalog_page('language-search-milka', only_priced => true)) =
    array['language-search-milka'], 'Produkt-ID bleibt exakt';

  select r.article_id, r.name into cursor_article, cursor_name
  from public.catalog_page('Schokolade', only_priced => true, page_size => 1) with ordinality r
  order by r.ordinality limit 1;
  select array_agg(r.article_id order by r.ordinality) into expected
  from public.catalog_page('Schokolade', only_priced => true, page_size => 5,
                           after_name => cursor_name, after_article => cursor_article) with ordinality r;
  select array_agg(r.article_id order by r.ordinality) into actual
  from public.catalog_page('çikolata', only_priced => true, page_size => 5,
                           after_name => cursor_name, after_article => cursor_article) with ordinality r;
  assert actual is not null and actual = expected and not cursor_article = any(actual),
    'Die zweite Seite benutzt den identischen Cursor über beide Suchsprachen hinweg';
  assert (select array_agg(article_id) from public.catalog_page(cursor_article::text)) = array[cursor_article],
    'Artikel-ID bleibt exakt';
  reset role;
end;
$test$;
rollback;
