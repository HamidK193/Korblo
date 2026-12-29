begin;
do $test$
declare
  term text;
begin
  assert (select count(*) from public.catalog_articles a
    where a.gtin in ('4070765012026', '4066447704402')
      and a.source = 'Korblo redaktionell' and a.evidence_url like 'https://www.dm.de/p/d/%'
      and a.review_status = 'verified') = 2, 'Zwei redaktionell erfasste Artikel mit Einzelbelegen';
  assert not exists (select from public.off_products where gtin in ('4070765012026', '4066447704402')),
    'Einzelbelege bleiben separat vom offenen Produktbestand';

  set local role anon;
  foreach term in array array['Geschirrtücher', 'Tea towels', 'Mutfak kurulama bezi', '4070765012026'] loop
    assert (select count(*) from public.catalog_page(term) p
      where p.gtin = '4070765012026' and p.package_size = '2 Stück'
        and p.category = 'Drogerie & Haushalt' and not p.has_price and p.image_url is null) = 1,
      format('Echtes Geschirrtuchprodukt: %s', term);
    assert not exists (select from public.catalog_page(term) where gtin = '4305615764283'),
      'Küchenrolle ist ein anderer Artikel';
  end loop;

  foreach term in array array['Hundekotbeutel', 'Dog waste bags', 'Köpek dışkı poşeti', '4066447704402'] loop
    assert (select count(*) from public.catalog_page(term) p
      where p.gtin = '4066447704402' and p.package_size = '4 × 20 Beutel'
        and p.subcategory = 'Weitere Tiere & Zubehör' and p.package->>'total' = '80'
        and not p.has_price and p.image_url is null) = 1,
      format('Echte Hundekotbeutelpackung: %s', term);
    assert not exists (select from public.catalog_page(term) where gtin = '4056489017103'),
      'Hundefutter ist ein anderes Sortiment';
  end loop;

  assert not exists (select from public.catalog_page('Küchenrolle') where gtin = '4070765012026'),
    'Geschirrtücher sind kein Küchenpapier';
  assert not exists (select from public.catalog_page('Hundefutter') where gtin = '4066447704402'),
    'Kotbeutel sind Zubehör';
  reset role;
end;
$test$;
rollback;
