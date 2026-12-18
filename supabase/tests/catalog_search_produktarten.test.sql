-- Semantische Produktsuche ohne Worttreffer, mit aktuellen Preisen, Filtern und stabilen Seiten.
begin;
do $test$
declare
  expected text[];
  actual text[] := '{}';
  page_names text[];
  page_ids uuid[];
  after_name text;
  after_article uuid;
  take int;
begin
  insert into public.products (id, name, category, subcategory, package_size)
  values ('sem-test-water-still', 'Semtesten Naturelle', 'Getränke', 'Wasser still', '1 l'),
         ('sem-test-water-plain', 'Semtesten Classic', 'Getränke', 'Wasser mit Kohlensäure', '1 l'),
         ('sem-test-water-medium', 'Semtesten Medium', 'Getränke', 'Wasser mit Kohlensäure', '1 l'),
         ('sem-test-water-open', 'Semtesten Mineralwasser', 'Getränke', 'Mineralwasser (Sorte offen)', '1 l'),
         ('sem-test-water-flavour', 'Semtesten Near Water', 'Getränke', 'Wasser mit Kohlensäure', '1 l'),
         ('sem-test-cola', 'Semtesten Cola', 'Getränke', 'Wasser mit Kohlensäure', '1 l'),
         ('sem-test-tea', 'Semtesten Goldene Teeblumen', 'Getränke', 'Wasser mit Kohlensäure', '1 l'),
         ('sem-test-unpriced', 'Semtesten Quelle', 'Getränke', 'Wasser still', '1 l'),
         ('sem-test-cat-dry', 'Semtesten Whiskas Trockenfutter', 'Tierfutter', 'Weitere Tiere & Zubehör', '400 g'),
         ('sem-test-cat-wet', 'Semtesten Felix Nassfutter', 'Tierfutter', 'Weitere Tiere & Zubehör', '400 g'),
         ('sem-test-cat-snack', 'Semtesten Knuspertaschen', 'Tierfutter', 'Katze', '400 g'),
         ('sem-test-cat-supplement', 'Semtesten Hydralife Katzenfutter', 'Tierfutter', 'Katze', '300 g'),
         ('sem-test-cat-other', 'Semtesten Katzenfutter', 'Tierfutter', 'Katze', '750 g'),
         ('sem-test-cat-litter', 'Semtesten Ultra-Klumpstreu', 'Tierfutter', 'Katze', '400 g'),
         ('sem-test-dog-dry', 'Semtesten Hundefutter', 'Tierfutter', 'Hund', '400 g');

  -- Der bisherige Basic für eine 400-g-Packung darf den klar belegten Produkttyp nicht überschreiben.
  update public.products set basic_type = 'cat_food_400' where id = 'sem-test-cat-supplement';

  insert into public.catalog_articles (id, product_id, name, gtin, product_type, source, source_product_ref,
                                       brand_type, package, review_status, evidence_url)
  select gen_random_uuid(), p.id, p.name, case when p.id = 'sem-test-cola' then '9999999999977' end,
         'test', 'catalog-search-produktarten', p.id, 'unknown', '{}', 'verified', 'https://example.org/test'
  from public.products p where p.id like 'sem-test-%';

  insert into public.price_observations (id, product_id, article_id, product_name, retailer_name, price,
                                          observed_at, source, is_public, price_basis, country_code)
  select gen_random_uuid(), a.product_id, a.id, a.name, 'Semtesten', 1.99, now(), 'catalog-search-produktarten',
         true, 'pack', 'DE'
  from public.catalog_articles a
  where a.source = 'catalog-search-produktarten' and a.product_id <> 'sem-test-unpriced';

  set local role anon;

  assert (select count(*) from public.catalog_page('Wasser', only_priced => true, page_size => 100)
          where name in ('Semtesten Naturelle', 'Semtesten Classic', 'Semtesten Medium', 'Semtesten Near Water', 'Semtesten Mineralwasser')) = 5,
    'Wasser muss alle belegten Arten liefern, auch ohne Wasser im Artikelnamen';
  assert not exists (
    select from public.catalog_page('Wasser', only_priced => true, page_size => 100)
    where name in ('Semtesten Cola', 'Semtesten Goldene Teeblumen', 'Semtesten Quelle') or not has_price
  ), 'Wasser mit Preis darf keine Fremdprodukte oder ungepreisten Artikel liefern';
  assert not exists (
    select from public.catalog_page('Wasser', only_priced => true, categories => array['Tierfutter'])
  ), 'Kategoriefilter gilt auch für semantische Ergebnisse';
  assert exists (
    select from public.catalog_page('Mineralwasser', only_priced => true, page_size => 100)
    where name = 'Semtesten Mineralwasser'
  ), 'Sortenoffenes Mineralwasser bleibt bei allgemeiner Eingabe sichtbar';
  assert (select array_agg(name) from public.catalog_page('stilles Wasser', only_priced => true, page_size => 100)
          where name like 'Semtesten %') = array['Semtesten Naturelle'], 'Still unterscheidet die Wasserarten';
  assert (select array_agg(name order by name)
          from public.catalog_page('Wasser mit Kohlensäure', only_priced => true, page_size => 100)
          where name like 'Semtesten %') = array['Semtesten Classic','Semtesten Medium'],
    'Kohlensäure findet Medium und Classic ohne stilles oder aromatisiertes Wasser';

  assert (select array_agg(name order by ordinality)
          from public.catalog_page('Sprudelwasser', only_priced => true, page_size => 100) with ordinality
          where name like 'Semtesten %') = array['Semtesten Classic','Semtesten Medium'],
    'Bei Sprudelwasser hat kräftiger Sprudel Vorrang vor Medium';
  assert (select array_agg(name order by ordinality)
          from public.catalog_page('Selters', only_priced => true, page_size => 100) with ordinality
          where name like 'Semtesten %') = array['Semtesten Classic','Semtesten Medium'],
    'Selters nutzt dieselbe Reihenfolge wie Sprudelwasser';

  assert (select array_agg(name order by name) from public.catalog_page('Katzenfutter', only_priced => true, page_size => 100)
          where name like 'Semtesten %') = array['Semtesten Felix Nassfutter','Semtesten Hydralife Katzenfutter',
                                                'Semtesten Katzenfutter','Semtesten Knuspertaschen',
                                                'Semtesten Whiskas Trockenfutter'],
    'Katzenfutter findet Nassfutter, Trockenfutter und Snacks ohne Streu und Hundefutter';

  assert (select jsonb_object_agg(product_id, search_kind)
          from public.catalog_page('Katzenfutter', only_priced => true, page_size => 100)
          where product_id like 'sem-test-%') = '{
            "sem-test-cat-wet":"cat_wet",
            "sem-test-cat-dry":"cat_dry",
            "sem-test-cat-snack":"cat_snack",
            "sem-test-cat-supplement":"cat_supplement",
            "sem-test-cat-other":null
          }'::jsonb, 'Die Unterarten der Katzenfutter-Treffer müssen stimmen';
  assert (select array_agg(search_kind)
          from public.catalog_page('Katzen-Nassfutter', only_priced => true, page_size => 100)
          where product_id like 'sem-test-%') = array['cat_wet'],
    'Hydralife gehört auch mit Nassfutter-Basic nicht zum Suchbegriff Katzen-Nassfutter';
  assert (select jsonb_object_agg(product_id, search_kind)
          from public.catalog_page('Wasser', only_priced => true, page_size => 100)
          where product_id like 'sem-test-%') = '{
            "sem-test-water-still":"water_still",
            "sem-test-water-medium":"water_medium",
            "sem-test-water-plain":"water_sparkling",
            "sem-test-water-flavour":"water_flavoured",
            "sem-test-water-open":null
          }'::jsonb, 'Die Unterarten der Wasser-Treffer müssen stimmen';
  assert (select array_agg(name) from public.catalog_page('Katzen-Trockenfutter', only_priced => true, page_size => 100)
          where name like 'Semtesten %') = array['Semtesten Whiskas Trockenfutter'], 'Trockenfutter bleibt gezielt';
  assert (select array_agg(name) from public.catalog_page('9999999999977', only_priced => true)) =
      array['Semtesten Cola'], 'Ein Barcode sucht exakt weiter';
  assert (select array_agg(name) from public.catalog_page('sem-test-cola', only_priced => true)) =
      array['Semtesten Cola'], 'Eine Produkt-ID sucht exakt weiter';

  select array_agg(n.name order by n.ordinality) into expected
  from (select name, ordinality from public.catalog_page('Wasser', only_priced => true, page_size => 9) with ordinality
        order by ordinality limit 9) n;
  for i in 1..3 loop
    select array_agg(r.name order by r.ordinality), array_agg(r.article_id order by r.ordinality)
      into page_names, page_ids
    from public.catalog_page('Wasser', after_name => after_name, after_article => after_article,
                             only_priced => true, page_size => 3) with ordinality r;
    take := least(coalesce(cardinality(page_names), 0), 3);
    exit when take = 0;
    actual := actual || page_names[1:take];
    after_name := page_names[take];
    after_article := page_ids[take];
  end loop;
  assert actual = expected, 'Blättern muss dieselbe Variantenreihenfolge behalten';
  reset role;
end;
$test$;
rollback;
