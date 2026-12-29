-- Zwei redaktionell erfasste Packungen aus data/redaktionelle_katalogartikel.json.
with seed(gtin, article_id, name, brand, category, subcategory, package, attributes, evidence_url) as (
  values
    ('4070765012026', 'b9c7e3b0-b371-51c1-85e8-dd8459c2d62e'::uuid,
     'Mikrofaser-Geschirrtücher 40 × 60 cm Profissimo', 'Profissimo', 'Drogerie & Haushalt', 'Putzen & Haushalt',
     '{"amount":"2","unit":"each","count":1,"total":"2","original":"2 Stück"}'::jsonb,
     '{"material":"Mikrofaser","width_cm":40,"length_cm":60}'::jsonb,
     'https://www.dm.de/p/d/1677787/profissimo-geschirr-und-poliertuecher-aus-mikrofaser'),
    ('4066447704402', '5b690346-8ca7-5457-88e9-7990c1e0eca1'::uuid,
     'Hundekotbeutel Dein Bestes', 'Dein Bestes', 'Tierfutter', 'Weitere Tiere & Zubehör',
     '{"amount":"20","unit":"bag","count":4,"total":"80","original":"4 × 20 Beutel"}'::jsonb,
     '{}'::jsonb,
     'https://www.dm.de/p/d/1401444/dein-bestes-hundekotbeutel-4x20-stueck')
), inserted_products as (
  insert into public.products (id, name, category, subcategory, package_size, search_terms, barcodes)
  select 'gtin_' || s.gtin, s.name, s.category, s.subcategory, s.package->>'original', array[s.name], array[s.gtin]
  from seed s
  where not exists (
    select from public.products p where p.id = 'gtin_' || s.gtin or p.barcodes @> array[s.gtin]
  ) and not exists (
    select from public.catalog_articles a
    where a.gtin = s.gtin or a.id = s.article_id or a.product_id = 'gtin_' || s.gtin
       or (a.source = 'Korblo redaktionell' and a.source_product_ref = s.gtin)
  )
  on conflict (id) do nothing
  returning id
)
insert into public.catalog_articles (
  id, product_id, product_type, source, source_product_ref, gtin, name, brand_name, brand_type,
  attributes, package, comparison_key, review_status, evidence_url, automatic_values
)
select s.article_id, p.id, 'gtin', 'Korblo redaktionell', s.gtin, s.gtin, s.name, s.brand, 'private_label',
       s.attributes, s.package, 'gtin:' || s.gtin, 'verified', s.evidence_url,
       jsonb_build_object('verified_by', 'korblo_redaktionell', 'market', 'DE', 'reviewed_on', '2026-12-29')
from seed s
join inserted_products p on p.id = 'gtin_' || s.gtin
on conflict do nothing;
