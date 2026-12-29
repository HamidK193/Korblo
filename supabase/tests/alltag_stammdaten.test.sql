begin;
set local role anon;
do $test$
declare
  item record;
begin
  for item in select * from (values
    ('4311501648483', 'Klopapier', 'Toilet paper', 'Tuvalet kağıdı', '10 Rollen', 'Drogerie & Haushalt'),
    ('4305615764283', 'Küchenrolle', 'Paper towels', 'Kağıt havlu', '4 Rollen', 'Drogerie & Haushalt'),
    ('4061463578761', 'Taschentücher', 'Facial tissues', 'Kağıt mendil', '60 Stück', 'Drogerie & Haushalt'),
    ('4070765024074', 'Handtücher', 'Hand towels', 'Havlu', '1 Stück', 'Drogerie & Haushalt'),
    ('4066447678734', 'Müllbeutel', 'Bin bags', 'Çöp poşeti', '20 Beutel', 'Drogerie & Haushalt'),
    ('4009412321198', 'Putztücher', 'Cleaning cloths', 'Temizlik bezi', '3 Stück', 'Drogerie & Haushalt'),
    ('4070765104646', 'Allzweckreiniger', 'All-purpose cleaner', 'Çok amaçlı temizleyici', '1 l', 'Drogerie & Haushalt'),
    ('4070765072013', 'Windeln', 'Baby nappies', 'Bebek bezi', '84 Stück', 'Baby'),
    ('8006540732175', 'Damenbinden', 'Sanitary pads', 'Hijyenik ped', '26 Stück', 'Drogerie & Haushalt'),
    ('4388840024292', 'Servietten', 'Napkins', 'Peçete', '100 Stück', 'Drogerie & Haushalt'),
    ('3168430237360', 'Pfannen', 'Frying pans', 'Tava', '1 Stück', 'Drogerie & Haushalt'),
    ('4070765085051', 'Wickelunterlagen', 'Changing mats', 'Bebek alt değiştirme örtüsü', '60 Stück', 'Baby'),
    ('4068134148612', 'Zahnseide', 'Dental floss', 'Diş ipi', '40 Stück', 'Drogerie & Haushalt'),
    ('4335619127418', 'Katzenstreu', 'Cat litter', 'Kedi kumu', '8 l', 'Tierfutter'),
    ('4056489017103', 'Hundefutter', 'Dog food', 'Köpek maması', '1,5 kg', 'Tierfutter')
  ) as cases(gtin, de, en, tr, package_size, category) loop
    assert (select count(*) from public.catalog_page(item.gtin) c
      where c.gtin = item.gtin and c.product_id = 'gtin_' || item.gtin
        and c.category = item.category and c.package_size = item.package_size and not c.has_price) = 1,
      format('Eindeutiger Artikel ohne Preis %s', item.gtin);
    assert exists (select from public.catalog_page(item.de, page_size => 100) c where c.gtin = item.gtin),
      format('Deutsche Suche %s', item.de);
    assert exists (select from public.catalog_page(item.en, page_size => 100) c where c.gtin = item.gtin),
      format('Englische Suche %s', item.en);
    assert exists (select from public.catalog_page(item.tr, page_size => 100) c where c.gtin = item.gtin),
      format('Türkische Suche %s', item.tr);
    assert exists (select from public.off_products o where o.gtin = item.gtin
      and o.data_license = 'ODbL 1.0' and o.source_url like 'https://world.open%facts.org/product/' || item.gtin),
      format('Quellenangabe für %s', item.gtin);
  end loop;

  assert not exists (select from public.catalog_page('kağıt havlu') where gtin = '4070765024074'),
    'Küchenpapier und textile Handtücher bleiben getrennt';
  assert not exists (select from public.catalog_page('Handtücher') where gtin = '4305615764283'),
    'Küchenpapier erscheint nicht bei textilen Handtüchern';
  assert not exists (select from public.catalog_page('Klopapier', only_priced => true) where gtin = '4311501648483'),
    'Ohne Beobachtung gilt der Artikel nicht als Angebot';
  assert exists (select from public.catalog_page('4014400930085')
    where gtin = '4014400930085' and category = 'Süßes & Snacks' and package_size = '10 g'),
    'Der einzeln belegte Lutscher bleibt eine eigene Packung';
end;
$test$;
rollback;
