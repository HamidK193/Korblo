-- Die Unterart wird aus derselben Klassifikation wie das Suchranking abgeleitet.
-- Purina bezeichnet Hydralife ausdrücklich als Ergänzungsfuttermittel zur Flüssigkeitsversorgung:
-- https://www.purina.de/katze/katzenfutter/produkt-one-hydralife-lachs
-- catalog_page behält Parameter und Rückgabetyp. Die neue optionale Spalte steht am Ende der Katalogansicht.
create or replace function public.catalog_search_product_kind(category text, subcategory text, basic_type text, haystack text)
returns text
language sql immutable
set search_path = ''
as $$
  select case
    when category = 'Getränke'
      and subcategory in ('Wasser still', 'Wasser mit Kohlensäure', 'Wasser mit Geschmack', 'Mineralwasser (Sorte offen)')
      and haystack !~ '(cola|limonade|kokoswasser|teeblumen|(^|[^[:alnum:]])(tee|saft|soda[ -]?stream|tonic|bitter lemon|schorle|wasserfilter|sirup)([^[:alnum:]]|$))'
      then case
        when subcategory = 'Wasser mit Geschmack' or haystack ~ '(near water|vitamin ?wasser)' then 'water_flavoured'
        when subcategory = 'Mineralwasser (Sorte offen)' then 'water_unspecified'
        when subcategory = 'Wasser still' then 'water_still'
        when haystack ~ '(^|[^[:alnum:]])medium([^[:alnum:]]|$)' then 'water_medium'
        else 'water_sparkling' end
    when category = 'Tierfutter'
      and (subcategory = 'Katze'
           or (subcategory = 'Weitere Tiere & Zubehör'
               and (basic_type = 'cat_food_400'
                    or haystack ~ '(katzen[- ]?(futter|nahrung|snack|nassfutter|trockenfutter)|(^|[^[:alnum:]])(whiskas|felix|sheba|gourmet)([^[:alnum:]]|$))')))
      and basic_type is distinct from 'cat_litter_10l'
      and haystack !~ '(streu|katzenklo|katzentoilette|spielzeug|kratzbaum|kratzbrett|kratzmöbel|trinkbrunnen|futternapf|hundefutter|hundenahrung|hundesnack)'
      then case
        when haystack ~ '\mhydralife\M' then 'cat_supplement'
        when haystack ~ '(trocken(futter|nahrung)|kroketten|knuspermix|perfect fit indoor)' then 'cat_dry'
        when haystack ~ '(snack|knuspertasche|leckerli|kaustange)' then 'cat_snack'
        when haystack ~ '(nassfutter|feuchtfutter|portionsbeutel|in (gelee|sauce|soße)|gourmet|felix|sheba)'
          or basic_type = 'cat_food_400' then 'cat_wet'
        else 'cat_other' end
  end
$$;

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
            when approved.mirrored then approved.image_thumb_url
            when regexp_replace(approved.image_url, '\.(100|200|400|full)\.[a-z]+$', '')
                 = regexp_replace(approved.image_thumb_url, '\.(100|200|400|full)\.[a-z]+$', '')
            then approved.image_thumb_url
            when approved.image_url is null and neutral.key is not null then neutral.thumb_url end as image_thumb_url,
       -- KI-Bild (neu gerendert, Vorlage nur Referenz): eigenes Bild, Quelle ist die Seite „Datenquellen“.
       case when ai.gtin is not null then 'https://korblo.de/#datenquellen'
            when approved.image_url is not null then approved.source_url
            when neutral.source_gtin is not null
            then 'https://world.openfoodfacts.org/product/' || neutral.source_gtin  -- Kastenbild: Vorlage
            when neutral.key is not null then 'https://korblo.de/#datenquellen' end as image_source_url,
       case when ai.gtin is not null then 'Eigenes Bild'
            when approved.image_url is not null then approved.image_license
            when neutral.source_gtin is not null then 'CC BY-SA 3.0'
            when neutral.key is not null then 'Eigenes Bild' end as image_license,
       -- KI-Bilder und neutrale Bilder: Urheber ist Korblo. Echte Fotos und Kastenbilder (echte Flasche aus dem
       -- Foto) behalten Urheber und Lizenz der Vorlage.
       case when ai.gtin is not null then 'Korblo'
            when approved.image_url is not null then approved.image_attribution
            when neutral.source_gtin is not null then 'Open Food Facts contributors'
            when neutral.key is not null then 'Korblo' end as image_attribution,
       o.source_url, coalesce(o.labels_tags, '{}'::text[]) as labels_tags,
       p.subcategory,
       ai.gtin is not null or (approved.image_url is null and neutral.key is not null and neutral.source_gtin is null)
         as image_ai,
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
       a.package,
       -- Die Such-RPC gibt denselben Zeilentyp zurück. Unklare Arten sind keine Hinweise auf der Produktkarte.
       nullif(nullif(public.catalog_search_product_kind(
         p.category, p.subcategory, p.basic_type, lower(concat_ws(' ', a.name, a.brand_name))
       ), 'cat_other'), 'water_unspecified') as search_kind
from public.catalog_articles a
join public.products p on p.id = a.product_id
left join public.off_products o on o.gtin = a.gtin
left join public.ai_packshots own on own.gtin = a.gtin
left join public.article_packshot_links link on own.gtin is null and link.article_id = a.id
left join public.ai_packshots ai on ai.gtin = coalesce(own.gtin, link.gtin)
left join public.neutral_packshots neutral on neutral.key = link.neutral_key
left join public.off_products linked on linked.gtin = link.photo_gtin
-- Geprüftes Foto: das eigene vor dem verknüpften; unsere Kopie vor dem Original.
left join lateral (
  select case when x.mirror_source = x.image_url then x.mirror_url else x.image_url end as image_url,
         case when x.mirror_source = x.image_url then x.mirror_thumb_url else x.image_thumb_url end as image_thumb_url,
         coalesce(x.mirror_source = x.image_url, false) as mirrored,
         x.source_url, x.image_license, x.image_attribution
  from (values (1, o.image_reviewed, o.image_url, o.image_thumb_url, o.source_url, o.image_license, o.image_attribution,
                o.image_mirror_url, o.image_mirror_thumb_url, o.image_mirror_source),
               (2, linked.image_reviewed, linked.image_url, linked.image_thumb_url, linked.source_url,
                linked.image_license, linked.image_attribution,
                linked.image_mirror_url, linked.image_mirror_thumb_url, linked.image_mirror_source))
       as x(rank, image_reviewed, image_url, image_thumb_url, source_url, image_license, image_attribution,
            mirror_url, mirror_thumb_url, mirror_source)
  where x.image_reviewed
    and x.image_url like 'https://%'
    and x.source_url like 'https://%'
    and nullif(btrim(x.image_license), '') is not null
    and nullif(btrim(x.image_attribution), '') is not null
  order by x.rank
  limit 1
) approved on true
where a.review_status = 'verified';
