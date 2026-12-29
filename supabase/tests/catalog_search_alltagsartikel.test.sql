-- Haushaltsartikel sind in allen drei Sprachen dieselbe Warengruppe, mit und ohne Preis.
begin;
do $test$
declare
  item record;
  expected uuid[];
  found uuid[];
  first_id uuid;
  first_name text;
begin
  insert into public.products (id, name, category, subcategory, package_size)
  values ('alltag-test-toilet-priced', 'Aaa Beispiel Klopapier', 'Drogerie & Haushalt', 'Putzen & Haushalt', '8 Rollen'),
         ('alltag-test-toilet-unpriced', 'Aaa Beispiel WC-Papier', 'Drogerie & Haushalt', 'Putzen & Haushalt', '10 Rollen'),
         ('alltag-test-toilet-wrong', 'Aaa Beispiel Toilettenpapier', 'Milch, Molkerei & Eier', 'Pudding & Desserts', '12 × 40 g'),
         ('alltag-test-tissues', 'Aaa Beispiel Tempo Taschentücher', 'Drogerie & Haushalt', 'Putzen & Haushalt', '30 Stück'),
         ('alltag-test-tissues-wrong', 'Aaa Beispiel Mucci Taschentücher', 'Tiefkühl', 'Eis', '6 × 71 g'),
         ('alltag-test-roll', 'Aaa Beispiel Haushaltsrollen', 'Drogerie & Haushalt', 'Putzen & Haushalt', '4 Rollen'),
         ('alltag-test-towels', 'Aaa Beispiel Handtücher', 'Drogerie & Haushalt', 'Putzen & Haushalt', '2 Stück'),
         ('alltag-test-detergent', 'Aaa Beispiel Feinwaschmittel', 'Drogerie & Haushalt', 'Putzen & Haushalt', '20 WL'),
         ('alltag-test-speegel', 'Aaa Beispiel Spee Color Gel', 'Drogerie & Haushalt', 'Putzen & Haushalt', '900 ml'),
         ('alltag-test-soap', 'Aaa Beispiel Spülmittel', 'Drogerie & Haushalt', 'Putzen & Haushalt', '500 ml'),
         ('alltag-test-tabs', 'Aaa Beispiel Geschirrspültabs', 'Drogerie & Haushalt', 'Putzen & Haushalt', '40 Stück'),
         ('alltag-test-trash', 'Aaa Beispiel Müllsäcke', 'Drogerie & Haushalt', 'Putzen & Haushalt', '20 Stück'),
         ('alltag-test-cloths', 'Aaa Beispiel Mikrofasertücher', 'Drogerie & Haushalt', 'Putzen & Haushalt', '3 Stück'),
         ('alltag-test-cleaner', 'Aaa Beispiel Universalreiniger', 'Drogerie & Haushalt', 'Putzen & Haushalt', '500 ml'),
         ('alltag-test-diapers', 'Aaa Beispiel Windeln', 'Baby', 'Babynahrung & Pflege', '26 Stück'),
         ('alltag-test-pads', 'Aaa Beispiel Hygienebinden', 'Drogerie & Haushalt', 'Körperpflege', '10 Stück'),
         ('alltag-test-toothpaste', 'Aaa Beispiel Zahncreme', 'Drogerie & Haushalt', 'Körperpflege', '75 ml'),
         ('alltag-test-shower', 'Aaa Beispiel Cremedusche', 'Drogerie & Haushalt', 'Körperpflege', '250 ml'),
         ('alltag-test-shampoo', 'Aaa Beispiel Haarshampoo', 'Drogerie & Haushalt', 'Körperpflege', '300 ml');

  insert into public.catalog_articles (id, product_id, name, gtin, product_type, source, source_product_ref,
                                       brand_type, package, review_status, evidence_url)
  select gen_random_uuid(), p.id, p.name, case when p.id = 'alltag-test-tissues-wrong' then '9999999999608' end,
         'test', 'catalog-search-alltag', p.id, 'unknown', '{}'::jsonb, 'verified', 'https://example.org/test'
  from public.products p where p.id like 'alltag-test-%';

  insert into public.price_observations (id, product_id, article_id, product_name, retailer_name, price,
                                         observed_at, source, is_public, price_basis, country_code)
  select gen_random_uuid(), a.product_id, a.id, a.name, 'Aaa Beispielmarkt', 1.99, now(),
         'catalog-search-alltag', true, 'pack', 'DE'
  from public.catalog_articles a where a.product_id in ('alltag-test-toilet-priced', 'alltag-test-speegel');

  set local role anon;
  for item in select * from (values
    ('alltag-test-toilet-priced', 'Toilettenpapier', 'Toilet paper', 'TUVALET KAĞIDI'),
    ('alltag-test-tissues', 'Taschentücher', 'facial tissues', 'kağıt mendil'),
    ('alltag-test-roll', 'Küchenrolle', 'paper towels', U&'KAĞIT\00A0HAVLU'),
    ('alltag-test-towels', 'Handtücher', 'hand towels', 'havlu'),
    ('alltag-test-detergent', 'Waschmittel', 'laundry detergent', 'çamaşır deterjanı'),
    ('alltag-test-soap', 'Spülmittel', 'dish soap', 'elde bulaşık deterjanı'),
    ('alltag-test-tabs', 'Geschirrspültabs', 'dishwasher tablets', 'bulaşık makinesi tableti'),
    ('alltag-test-trash', 'Müllbeutel', 'bin bags', 'çöp poşeti'),
    ('alltag-test-cloths', 'Putztücher', 'cleaning cloths', 'temizlik bezi'),
    ('alltag-test-cleaner', 'Universalreiniger', 'all-purpose cleaner', 'çok amaçlı temizleyici'),
    ('alltag-test-diapers', 'Windeln', 'baby nappies', 'bebek bezi'),
    ('alltag-test-pads', 'Damenbinden', 'sanitary pads', 'hijyenik ped'),
    ('alltag-test-toothpaste', 'Zahnpasta', 'toothpaste', 'diş macunu'),
    ('alltag-test-shower', 'Duschgel', 'shower gel', 'duş jeli'),
    ('alltag-test-shampoo', 'Shampoo', 'Shampoo', 'şampuan')
  ) t(product_id, de, en, tr) loop
    select array_agg(r.article_id order by r.ordinality) into expected
    from public.catalog_page(item.de, only_priced => false, page_size => 100) with ordinality r;
    assert exists (select from public.catalog_page(item.de, page_size => 100) p where p.product_id = item.product_id),
      format('Der passende Artikel ist bei %s vorhanden', item.de);
    select array_agg(r.article_id order by r.ordinality) into found
    from public.catalog_page(item.en, only_priced => false, page_size => 100) with ordinality r;
    assert expected = found, format('Englische Ergebnisse für %s', item.de);
    select array_agg(r.article_id order by r.ordinality) into found
    from public.catalog_page(item.tr, only_priced => false, page_size => 100) with ordinality r;
    assert expected = found, format('Türkische Ergebnisse für %s', item.de);
  end loop;

  assert (select array_agg(product_id order by product_id)
    from public.catalog_page('Klopapier', only_priced => true, page_size => 100)
    where product_id like 'alltag-test-%') = array['alltag-test-toilet-priced'],
    'Unbepreiste Artikel und falsche Kategorie bleiben aus der Preissuche';
  assert (select array_agg(product_id order by product_id)
    from public.catalog_page('Klopapier', only_priced => false, page_size => 100)
    where product_id like 'alltag-test-%') = array['alltag-test-toilet-priced','alltag-test-toilet-unpriced'],
    'Die Katalogsuche liefert geprüfte bepreiste und unbepreiste Artikel, keine Puddingtreffer';
  assert not exists (select from public.catalog_page('tissues', page_size => 100)
    where product_id = 'alltag-test-tissues-wrong'),
    'Ein Eis mit widersprüchlichem Namen wird nicht als Taschentuch ausgegeben';
  assert exists (select from public.catalog_page('9999999999608') where product_id = 'alltag-test-tissues-wrong'),
    'Ein gezielter Scan liefert weiter den exakten existierenden Datensatz';
  assert not exists (select from public.catalog_page('tuvalet kağıdı', categories => array['Tiefkühl'])),
    'Kategorie begrenzt die Haushaltssuche';
  assert not exists (select from public.catalog_page('Spülmittel', page_size => 100)
    where product_id = 'alltag-test-tabs'),
    'Handspülmittel und Maschinentabs bleiben getrennt';
  assert exists (select from public.catalog_page('çamaşır deterjanı', only_priced => true, page_size => 100)
    where product_id = 'alltag-test-speegel'),
    'Ein belegtes Waschmittel ist auch ohne das Suchwort im Artikelnamen auffindbar';
  assert not exists (select from public.catalog_page('Vollwaschmittel', page_size => 100)
    where product_id = 'alltag-test-speegel'),
    'Ein Colorwaschmittel ersetzt keinen spezialisierteren Vollwaschmittel-Treffer';
  assert not exists (select from public.catalog_page('Handtücher', page_size => 100)
    where product_id = 'alltag-test-roll'),
    'Textile Handtücher und Küchenpapier bleiben getrennt';

  select article_id, name into first_id, first_name
  from public.catalog_page('Klopapier', page_size => 1) with ordinality r
  order by r.ordinality limit 1;
  select array_agg(r.article_id order by r.ordinality) into expected
  from public.catalog_page('Klopapier', after_name => first_name, after_article => first_id, page_size => 10)
       with ordinality r;
  select array_agg(r.article_id order by r.ordinality) into found
  from public.catalog_page('tuvalet kağıdı', after_name => first_name, after_article => first_id, page_size => 10)
       with ordinality r;
  assert expected is not null and expected = found and not first_id = any(found),
    'Der Cursor bleibt zwischen deutschen und türkischen Aliasen identisch';

  assert (select id from public.catalog_household_items('Klopapier')) = 'toilet-paper',
    'Der redaktionelle Vorschlag hat eine sprachunabhängige ID';
  assert (select name_tr from public.catalog_household_items('toilet roll')) = 'Tuvalet kağıdı',
    'Der redaktionelle Vorschlag enthält den türkischen Namen';
  assert not exists (select from public.catalog_household_items('9999999999608')),
    'Eine GTIN löst keinen Listenvorschlag aus';
  assert not exists (select from public.catalog_household_items('milk')),
    'Allgemeine Produktsuche löst keinen Haushaltsvorschlag aus';
  reset role;
end;
$test$;
rollback;
