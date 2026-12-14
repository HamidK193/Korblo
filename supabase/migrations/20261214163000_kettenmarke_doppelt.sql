-- Handelsmarke mit Kettennamen doppelt im Namen (Teil von „Preise und Angebote richtig zuordnen“, 14.12.2026).
--
-- kaufDA schreibt „REWE Feine Welt“ / „REWE Beste Wahl“ über das Angebot und lässt den Kettennamen im Titel weg.
-- Daraus wurde „Feine Welt Trüffelbutter Rewe Feine Welt“. product_names.clean_product_name entfernt den Teil ohne
-- Kettennamen jetzt vorn im Namen; hier werden gespeicherte Artikel, Produkte und Preise genauso bereinigt
-- („Trüffelbutter Rewe Feine Welt“). Nur wenn der Name mit dem Markenrest beginnt und mit der ganzen Marke endet;
-- „Bio“ allein bleibt („Bio-Steak Aldi Bio“).

create temporary table chain_brand_fix as
select a.id as article_id, a.product_id, a.name as old_name,
       btrim(substr(a.name, length(b.rest) + 1)) as new_name
from public.catalog_articles a
cross join lateral (
  select regexp_replace(a.brand_name, '^(rewe|edeka|aldi nord|aldi süd|aldi|lidl|penny|netto|kaufland)\s+', '', 'i')
    as rest
) b
where a.brand_name is not null
  and b.rest <> a.brand_name
  and lower(b.rest) <> 'bio'
  and lower(a.name) like lower(b.rest) || ' %'
  and lower(a.name) like '% ' || lower(a.brand_name);

update public.catalog_articles a set name = f.new_name
from chain_brand_fix f where a.id = f.article_id;

update public.price_observations o set product_name = f.new_name
from chain_brand_fix f where o.article_id = f.article_id and o.product_name = f.old_name;

update public.products p set name = f.new_name
from chain_brand_fix f where p.id = f.product_id and p.name = f.old_name and p.id like 'offer\_%';
