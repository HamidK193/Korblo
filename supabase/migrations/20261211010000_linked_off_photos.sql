-- Verknüpfte echte Fotos (11.12.2026): Angebote ohne Barcode oder über mehrere Sorten zeigen auch das
-- geprüfte Open-Food-Facts-Foto eines passenden Produkts, wenn es dafür (noch) kein fehlerfreies KI-Bild
-- gibt (Betreiberentscheidung 11.12.2026: Markenbild als KI-Nachbau, sonst ein gutes echtes Foto).
-- Die Verknüpfung nennt dann photo_gtin statt gtin. Reihenfolge der Bilder: eigenes KI-Bild,
-- verknüpftes KI-Bild, eigenes geprüftes Foto, verknüpftes geprüftes Foto, neutrales Bild.
-- Quelle der Wahrheit bleibt data/ai_packshot_links.json; publish_packshots.py entscheidet, ob eine
-- GTIN als KI-Bild oder als Foto verknüpft wird. Die View-Spalten bleiben gleich.

alter table public.article_packshot_links
  add column photo_gtin text references public.off_products(gtin) on delete cascade,
  drop constraint article_packshot_links_target_check,
  add constraint article_packshot_links_target_check check (
    (reason = 'neutral' and neutral_key is not null and gtin is null and photo_gtin is null)
    or (reason <> 'neutral' and neutral_key is null and num_nonnulls(gtin, photo_gtin) = 1));
create index idx_article_packshot_links_photo on public.article_packshot_links(photo_gtin);

comment on column public.article_packshot_links.photo_gtin is
  'Zeigt das geprüfte Open-Food-Facts-Foto dieser GTIN (off_products.image_reviewed), wenn kein KI-Bild da ist.';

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
left join public.off_products linked on linked.gtin = link.photo_gtin
-- Geprüftes Foto: das eigene vor dem verknüpften.
left join lateral (
  select x.image_url, x.image_thumb_url, x.source_url, x.image_license, x.image_attribution
  from (values (1, o.image_reviewed, o.image_url, o.image_thumb_url, o.source_url, o.image_license, o.image_attribution),
               (2, linked.image_reviewed, linked.image_url, linked.image_thumb_url, linked.source_url,
                linked.image_license, linked.image_attribution))
       as x(rank, image_reviewed, image_url, image_thumb_url, source_url, image_license, image_attribution)
  where x.image_reviewed
    and x.image_url like 'https://%'
    and x.source_url like 'https://%'
    and nullif(btrim(x.image_license), '') is not null
    and nullif(btrim(x.image_attribution), '') is not null
  order by x.rank
  limit 1
) approved on true
where a.review_status = 'verified';
