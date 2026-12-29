-- Redaktionell erfasste Artikelidentität aus data/redaktionelle_katalogartikel.json.
-- VEDES belegt GTIN und Herstellernummer, MediaMarkt belegt auf derselben
-- Herstellernummer die deutsche Einzelpackung mit zehn Sammelkarten.
with product as (
  insert into public.products (id, name, category, subcategory, package_size, search_terms, barcodes)
  select 'gtin_0820650455698', 'Pokémon-Sammelkarten Karmesin & Purpur (KP01) – Booster, Deutsch',
         'Sonstiges', 'Sonstiges', '10 Sammelkarten',
         array['Pokémon-Sammelkarten', 'Pokémon Karmesin & Purpur KP01 Booster Deutsch'], array['0820650455698']
  where not exists (
    select from public.products p
    where p.id = 'gtin_0820650455698' or p.barcodes @> array['0820650455698']
  ) and not exists (
    select from public.catalog_articles a
    where a.gtin = '0820650455698' or a.id = 'd8a68a38-29fc-5763-bd1d-cf17a40bbe23'
       or a.product_id = 'gtin_0820650455698' or (a.source = 'Korblo redaktionell' and a.source_product_ref = '0820650455698')
  )
  on conflict (id) do nothing
  returning id, name, package_size
)
insert into public.catalog_articles (
  id, product_id, product_type, source, source_product_ref, gtin, name, brand_name, brand_type,
  attributes, package, comparison_key, review_status, evidence_url, automatic_values
)
select 'd8a68a38-29fc-5763-bd1d-cf17a40bbe23', p.id, 'gtin', 'Korblo redaktionell',
       '0820650455698', '0820650455698', p.name, 'Pokémon', 'manufacturer',
       jsonb_build_object('game', 'Pokémon-Sammelkartenspiel', 'set', 'Karmesin & Purpur',
                          'edition', 'KP01', 'language', 'de', 'sealed', true,
                          'pack_type', 'booster', 'card_count', 10, 'manufacturer_ref', '45569'),
       jsonb_build_object('amount', '10', 'unit', 'each', 'count', 1, 'total', '10', 'original', p.package_size),
       'gtin:0820650455698', 'verified',
       'https://www.vedes.com/p/pokemon-sammelkartenspiel-boosterpack-karmesin-purpur-45569-61152784',
       jsonb_build_object('verified_by', 'korblo_redaktionell', 'market', 'DE', 'reviewed_on', '2026-12-29')
from product p
on conflict do nothing;

-- Exakte Ausdrücke für Sammelkarten und Lutscher, einschließlich Schreibweisen
-- ohne Akzent. Die gewohnte Suche nach Marken und Varianten bleibt erhalten.
create or replace function public.catalog_search_phrase(term text)
returns table(canonical text, remainder text)
language sql immutable strict security invoker
set search_path = ''
as $$
  with aliases(key, canonical, mixed) as (
    values
      ('water', 'wasser', true), ('su', 'wasser', false),
      ('mineral water', 'mineralwasser', true), ('maden suyu', 'mineralwasser', true),
      ('still water', 'stilles wasser', true), ('gazsiz su', 'stilles wasser', true),
      ('sparkling water', 'sprudelwasser', true), ('fizzy water', 'sprudelwasser', true),
      ('carbonated water', 'sprudelwasser', true), ('gazli su', 'sprudelwasser', true),
      ('flavoured water', 'wasser mit geschmack', true), ('flavored water', 'wasser mit geschmack', true),
      ('aromali su', 'wasser mit geschmack', true),
      ('cat food', 'katzenfutter', true), ('kedi mamasi', 'katzenfutter', true),
      ('wet cat food', 'katzen nassfutter', true), ('yas kedi mamasi', 'katzen nassfutter', true),
      ('dry cat food', 'katzen trockenfutter', true), ('kuru kedi mamasi', 'katzen trockenfutter', true),
      ('cat treats', 'katzen snacks', true), ('kedi odul mamasi', 'katzen snacks', true),
      ('cat food supplement', 'katzen ergaenzungsfutter', true),
      ('kedi ek mamasi', 'katzen ergaenzungsfutter', true),
      ('chocolate', 'schokolade', true), ('cikolata', 'schokolade', true),
      ('chocolate bar', 'schokoriegel', true), ('cikolata bari', 'schokoriegel', true),
      ('chocolate tablet', 'tafelschokolade', true), ('tablet cikolata', 'tafelschokolade', true),
      ('pralines', 'pralinen', true), ('pralin', 'pralinen', true),
      ('milk', 'milch', true), ('sut', 'milch', true),
      ('bread', 'brot', false), ('ekmek', 'brot', false),
      ('eggs', 'eier', false), ('yumurta', 'eier', false),
      ('pasta', 'nudeln', false), ('makarna', 'nudeln', false), ('noodles', 'nudeln', false),
      ('rice', 'reis', false), ('pirinc', 'reis', false),
      ('yogurt', 'joghurt', false), ('yoghurt', 'joghurt', false),
      ('apple', 'apfel', false), ('apples', 'apfel', false), ('elma', 'apfel', false),
      ('tereyagi', 'butter', false),
      ('coffee', 'kaffee', false), ('kahve', 'kaffee', false),
      ('cheese', 'käse', false), ('peynir', 'käse', false),
      ('bread and bakery', 'brot & backwaren', false), ('ekmek ve unlu mamuller', 'brot & backwaren', false),
      ('fruit and vegetables', 'obst & gemüse', false), ('meyve ve sebze', 'obst & gemüse', false),
      ('biscuits', 'kekse', false), ('cookies', 'kekse', false), ('biskuvi', 'kekse', false),
      ('sweets', 'süßigkeiten', false), ('sekerleme', 'süßigkeiten', false),
      ('drinks', 'getränke', false), ('beverages', 'getränke', false), ('icecekler', 'getränke', false),
      ('frozen food', 'tiefkühlkost', false), ('dondurulmus gida', 'tiefkühlkost', false),
      ('pokemon', 'pokémon', false),
      ('pokemon-karten', 'pokémon sammelkarten', false), ('pokémon-karten', 'pokémon sammelkarten', false),
      ('pokemon karten', 'pokémon sammelkarten', false), ('pokémon karten', 'pokémon sammelkarten', false),
      ('pokemon sammelkarten', 'pokémon sammelkarten', false), ('pokemon-sammelkarten', 'pokémon sammelkarten', false),
      ('pokemon cards', 'pokémon sammelkarten', false), ('pokémon cards', 'pokémon sammelkarten', false),
      ('pokemon kartlari', 'pokémon sammelkarten', false), ('pokémon kartlari', 'pokémon sammelkarten', false),
      ('trading cards', 'sammelkarten', false), ('koleksiyon kartlari', 'sammelkarten', false),
      ('lolli', 'lutscher', false), ('lollis', 'lutscher', false), ('lolly', 'lutscher', false), ('lollys', 'lutscher', false),
      ('lollipop', 'lutscher', false), ('lollipops', 'lutscher', false),
      ('lolipop', 'lutscher', false), ('cubuk seker', 'lutscher', false)
  ), input as (
    select btrim(regexp_replace(translate(normalize(term), U&'\00A0\202F', '  '), '[[:space:]]+', ' ', 'g')) as value
    where char_length(btrim(term)) <= 80
  ), folded as (
    -- Für den Aliasabgleich Türkisch mit und ohne Diakritika akzeptieren. Die Restwörter behalten ihre Zeichen.
    select value, translate(lower(translate(value, 'İI', 'ii')), 'çğıöşü', 'cgiosu') as key
    from input
  ), best as (
    select a.canonical,
           btrim(left(folded.value, hit.start_at - 1) || ' ' || substr(folded.value, hit.start_at + length(a.key))) as rest,
           btrim(left(folded.key, hit.start_at - 1) || ' ' || substr(folded.key, hit.start_at + length(a.key))) as rest_key
    from folded
    cross join aliases a
    cross join lateral (select strpos(' ' || folded.key || ' ', ' ' || a.key || ' ') as start_at) hit
    where folded.key = a.key or (a.mixed and hit.start_at > 0)
    order by (folded.key = a.key) desc, length(a.key) desc, a.key
    limit 1
  )
  select best.canonical, best.rest
  from best
  -- Widersprüchliche Anfragen („milk chocolate“) bei der Wortsuche belassen.
  where not exists (
    select 1 from aliases a where strpos(' ' || best.rest_key || ' ', ' ' || a.key || ' ') > 0
  )
$$;
