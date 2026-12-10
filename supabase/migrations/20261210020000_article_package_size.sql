-- Angezeigte Packungsgröße im Katalog (10.12.2026): Angebote ohne Barcode zeigten die Standardgröße
-- ihres Produkttyps statt der angebotenen Packung (Beck's-Kasten als „0,5 l“, Coca-Cola 2 l als „1,25 l“).
-- Nur die Spalte package_size ändert sich; sonst gleich wie 20261210010000_neutral_packshots.sql.

create or replace view public.public_catalog_articles with (security_invoker = true) as
select a.id as article_id, a.product_id, a.gtin, a.name, a.brand_name, a.brand_type,
       p.category,
       -- Angebote ohne Barcode hängen an einem Produkttyp (Pils je 0,5 l, Cola je Liter): dessen
       -- Standardgröße ist nicht die angebotene Packung (10-l-Kasten). Dann gilt die Packung des
       -- Artikels, ebenso wenn das Produkt keine Größe kennt.
       case when a.gtin is null or nullif(btrim(p.package_size), '') is null or p.package_size ilike 'unbekannt%'
            then coalesce(nullif(btrim(a.package->>'original'), ''), p.package_size)
            else p.package_size end as package_size,
       coalesce(ai.image_url, approved.image_url, neutral.image_url) as image_url,
       case when ai.gtin is not null then ai.thumb_url
            when regexp_replace(approved.image_url, '\.(100|200|400|full)\.[a-z]+$', '')
                 = regexp_replace(approved.image_thumb_url, '\.(100|200|400|full)\.[a-z]+$', '')
            then approved.image_thumb_url
            when approved.image_url is null and neutral.key is not null then neutral.thumb_url end as image_thumb_url,
       case when ai.gtin is distinct from a.gtin and ai.gtin is not null
            then 'https://world.openfoodfacts.org/product/' || ai.gtin  -- verknüpftes Bild: Vorlage-Produkt
            when ai.gtin is not null
            then coalesce(o.source_url, 'https://world.openfoodfacts.org/product/' || a.gtin)
            when approved.image_url is not null then approved.source_url
            when neutral.key is not null then 'https://korblo.de/#datenquellen' end as image_source_url,
       case when ai.gtin is not null then 'CC BY-SA 3.0'
            when approved.image_url is not null then approved.image_license
            when neutral.key is not null then 'Eigenes Bild' end as image_license,
       -- Urheber der Vorlage; dass das Bild mit KI bearbeitet ist, sagt image_ai.
       -- Neutrale Bilder entstehen ohne Vorlage, Urheber ist Korblo.
       case when ai.gtin is not null then 'Open Food Facts contributors'
            when approved.image_url is not null then approved.image_attribution
            when neutral.key is not null then 'Korblo' end as image_attribution,
       o.source_url, coalesce(o.labels_tags, '{}'::text[]) as labels_tags,
       p.subcategory,
       ai.gtin is not null or (approved.image_url is null and neutral.key is not null) as image_ai,
       coalesce(p.extra_categories, '{}'::text[]) as extra_categories,
       -- Produkttyp für „vergleichbar ab …“ bei Artikeln ohne eigenen Preis.
       p.basic_type,
       -- Gibt es gerade einen öffentlichen Preis? Gleiche Regeln wie current_price_observations.
       exists (
         select 1 from public.price_observations po
         where po.article_id = a.id and po.is_public and po.country_code = 'DE' and po.price_basis = 'pack'
           and po.observed_at <= now()
           and (po.valid_until is not null or po.observed_at >= now() - interval '90 days')
           and (po.offer_type = 'regular' or po.valid_until is not null or po.observed_at >= now() - interval '7 days')
           and (po.valid_from is null or po.valid_from <= current_date)
           and (po.valid_until is null or po.valid_until >= current_date)
       ) as has_price,
       -- Gleiches Produkt (andere Barcodes, andere Größen) hat denselben family_key.
       a.family_key,
       a.package
from public.catalog_articles a
join public.products p on p.id = a.product_id
left join public.off_products o on o.gtin = a.gtin
left join public.ai_packshots own on own.gtin = a.gtin
left join public.article_packshot_links link on own.gtin is null and link.article_id = a.id
left join public.ai_packshots ai on ai.gtin = coalesce(own.gtin, link.gtin)
left join public.neutral_packshots neutral on neutral.key = link.neutral_key
left join lateral (
  select o.image_url, o.image_thumb_url, o.source_url, o.image_license, o.image_attribution
  where o.image_reviewed
    and o.image_url like 'https://%'
    and o.source_url like 'https://%'
    and nullif(btrim(o.image_license), '') is not null
    and nullif(btrim(o.image_attribution), '') is not null
) approved on true
where a.review_status = 'verified';
