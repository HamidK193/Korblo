-- Neue Suchbegriffe sollen echte Artikel ohne Preis finden und Lebensmittel
-- mit gleichem Wortanfang von Haushaltsware trennen.
begin;
do $test$
declare
  item record;
  expected uuid[];
  found uuid[];
begin
  insert into public.products (id, name, category, subcategory, package_size)
  values ('alltag-sortiment-napkins', 'Beispiel Papierservietten', 'Drogerie & Haushalt', 'Putzen & Haushalt', '20 Stück'),
         ('alltag-sortiment-dumplings', 'Beispiel Serviettenknödel', 'Fertiges & Feinkost', null, '500 g'),
         ('alltag-sortiment-pans', 'Beispiel Bratpfanne', 'Drogerie & Haushalt', 'Putzen & Haushalt', '28 cm'),
         ('alltag-sortiment-vegetables', 'Beispiel Pfannen Gemüse', 'Tiefkühl', null, '500 g'),
         ('alltag-sortiment-paper', 'Beispiel Küchenrollen', 'Drogerie & Haushalt', 'Putzen & Haushalt', '4 Rollen'),
         ('alltag-sortiment-textile', 'Beispiel Geschirrtücher', 'Drogerie & Haushalt', 'Putzen & Haushalt', '2 Stück'),
         ('alltag-sortiment-freezerbags', 'Beispiel Gefrierbeutel', 'Drogerie & Haushalt', 'Putzen & Haushalt', '20 Stück'),
         ('alltag-sortiment-trashbags', 'Beispiel Müllbeutel', 'Drogerie & Haushalt', 'Putzen & Haushalt', '20 Stück'),
         ('alltag-sortiment-wipes', 'Beispiel Baby Feuchttücher', 'Baby', 'Babynahrung & Pflege', '80 Stück'),
         ('alltag-sortiment-litter', 'Beispiel Klumpstreu', 'Tierfutter', 'Weitere Tiere & Zubehör', '10 l'),
         ('alltag-sortiment-dog', 'Beispiel Vollnahrung mit Rind', 'Tierfutter', 'Hund', '400 g'),
         ('alltag-sortiment-cat', 'Beispiel Vollnahrung mit Fisch', 'Tierfutter', 'Katze', '400 g'),
         ('alltag-sortiment-frozen', 'Beispiel Pizza mit Pilzen', 'Tiefkühl', 'Pizza & Snacks', '350 g'),
         ('alltag-sortiment-fresh', 'Beispiel Frische Pizza', 'Fertiges & Feinkost', null, '350 g'),
         ('alltag-sortiment-battery', 'Beispiel Super Alkaline AAA', 'Drogerie & Haushalt', 'Putzen & Haushalt', '4 Stück');

  insert into public.catalog_articles (id, product_id, name, gtin, product_type, source, source_product_ref,
                                       brand_type, package, review_status, evidence_url)
  select gen_random_uuid(), p.id, p.name,
         case when p.id = 'alltag-sortiment-napkins' then '9999999999653' end,
         'test', 'catalog-search-alltag-sortiment', p.id, 'unknown', '{}'::jsonb, 'verified', 'https://example.org/test'
  from public.products p where p.id like 'alltag-sortiment-%';

  set local role anon;
  for item in select * from (values
    ('alltag-sortiment-napkins', 'Servietten', 'Napkins', 'Peçete'),
    ('alltag-sortiment-pans', 'Pfannen', 'Frying pans', 'Tava'),
    ('alltag-sortiment-paper', 'Küchenrolle', 'Paper towels', 'Kağıt havlu'),
    ('alltag-sortiment-textile', 'Geschirrtücher', 'Tea towels', 'Mutfak kurulama bezi'),
    ('alltag-sortiment-freezerbags', 'Gefrierbeutel', 'Freezer bags', 'Buzdolabı poşeti'),
    ('alltag-sortiment-trashbags', 'Müllbeutel', 'Bin bags', 'Çöp poşeti'),
    ('alltag-sortiment-wipes', 'Babyfeuchttücher', 'Baby wipes', 'Bebek ıslak mendili'),
    ('alltag-sortiment-litter', 'Katzenstreu', 'Cat litter', 'Kedi kumu'),
    ('alltag-sortiment-dog', 'Hundefutter', 'Dog food', 'Köpek maması'),
    ('alltag-sortiment-frozen', 'Tiefkühlpizza', 'Frozen pizza', 'Dondurulmuş pizza'),
    ('alltag-sortiment-battery', 'Batterien', 'Batteries', 'Pil')
  ) t(product_id, de, en, tr) loop
    select array_agg(r.article_id order by r.ordinality) into expected
    from public.catalog_page(item.de, only_priced => false, page_size => 100) with ordinality r;
    assert exists (select from public.catalog_page(item.de, page_size => 100)
      where product_id = item.product_id and not has_price), format('Katalogeintrag %s', item.de);
    select array_agg(r.article_id order by r.ordinality) into found
    from public.catalog_page(item.en, only_priced => false, page_size => 100) with ordinality r;
    assert expected = found, format('Englische Treffer %s', item.de);
    select array_agg(r.article_id order by r.ordinality) into found
    from public.catalog_page(item.tr, only_priced => false, page_size => 100) with ordinality r;
    assert expected = found, format('Türkische Treffer %s', item.de);
  end loop;

  assert not exists (select from public.catalog_page('Servietten') where product_id = 'alltag-sortiment-dumplings'),
    'Serviettenknödel bleiben aus der Papiersuche';
  assert not exists (select from public.catalog_page('Pfannen') where product_id = 'alltag-sortiment-vegetables'),
    'Pfannengemüse ist kein Küchenzubehör';
  assert not exists (select from public.catalog_page('Tiefkühlpizza') where product_id = 'alltag-sortiment-fresh'),
    'Frische und tiefgekühlte Pizza sind getrennt';
  assert not exists (select from public.catalog_page('Dog food') where product_id = 'alltag-sortiment-cat'),
    'Hunde- und Katzenfutter sind getrennt';
  assert not exists (select from public.catalog_page('Gefrierbeutel') where product_id = 'alltag-sortiment-trashbags'),
    'Gefrierbeutel und Müllbeutel sind getrennt';
  assert not exists (select from public.catalog_page('tea towels') where product_id = 'alltag-sortiment-paper'),
    'Geschirrtücher und Küchenrollen sind getrennt';
  assert not exists (select from public.catalog_page('Servietten', only_priced => true)
    where product_id = 'alltag-sortiment-napkins'), 'Angebotsfilter bleibt erhalten';
  assert exists (select from public.catalog_page('9999999999653') where product_id = 'alltag-sortiment-napkins'),
    'Die exakte GTIN liefert dieselbe Karte';

  reset role;
end;
$test$;
rollback;
