begin;
do $test$
declare
  term text;
begin
  assert (select count(*) from public.catalog_articles a where a.gtin = '0820650455698'
    and a.source = 'Korblo redaktionell' and a.review_status = 'verified'
    and a.attributes @> '{"edition":"KP01","language":"de","pack_type":"booster","card_count":10}'::jsonb
    and a.evidence_url = 'https://www.vedes.com/p/pokemon-sammelkartenspiel-boosterpack-karmesin-purpur-45569-61152784') = 1,
    'Ein belegter deutscher KP01-Einzelbooster mit zehn Sammelkarten';
  assert not exists (select from public.off_products where gtin = '0820650455698'),
    'Redaktionelle Erfassung ist separat vom offenen Produktbestand';

  set local role anon;
  foreach term in array array['Pokémon', 'Pokemon', 'Pokemon-Karten', 'Pokémon Karten', 'Sammelkarten',
    'Pokémon cards', 'Trading cards', 'Pokémon kartları', 'Koleksiyon kartları', '0820650455698'] loop
    assert (select count(*) from public.catalog_page(term) p where p.gtin = '0820650455698'
      and p.name like 'Pokémon-Sammelkarten%Deutsch' and p.category = 'Sonstiges'
      and p.package_size = '10 Sammelkarten' and not p.has_price and p.image_url is null) = 1,
      format('Direkt auffindbarer Einzelbooster: %s', term);
  end loop;

  foreach term in array array['Lutscher', 'Lolli', 'Lollis', 'Lollipop', 'Lollipops', 'Lolipop', 'Çubuk şeker', '4014400930085'] loop
    assert exists (select from public.catalog_page(term) p where p.gtin = '4014400930085'
      and p.category = 'Süßes & Snacks' and p.package_size = '10 g'),
      format('Echter Einzel-Lutscher in allen Sprachen: %s', term);
  end loop;

  assert not exists (select from public.catalog_page('Pokémon', only_priced => true) where gtin = '0820650455698'),
    'Ein erfasster Booster allein ist kein Preisangebot';
  assert not exists (select from public.catalog_page('Pokémon', categories => array['Drogerie & Haushalt'])
    where gtin = '0820650455698'), 'Die Kategorie begrenzt die Suche weiterhin';
  reset role;
end;
$test$;
rollback;
