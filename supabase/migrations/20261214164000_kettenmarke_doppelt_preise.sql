-- Nachtrag zu 20261214163000: Preise, deren Artikel anders heißt (z. B. an einen Barcode-Artikel gehängt),
-- tragen den doppelten Namen noch selbst („Feine Welt Trüffelbutter Rewe Feine Welt“). Gleiche Regel, direkt
-- auf price_observations.

update public.price_observations o
set product_name = btrim(substr(o.product_name, length(b.rest) + 1))
from (
  select po.id, regexp_replace(po.brand_name, '^(rewe|edeka|aldi nord|aldi süd|aldi|lidl|penny|netto|kaufland)\s+', '', 'i')
    as rest
  from public.price_observations po
  where po.brand_name is not null
) b
where o.id = b.id
  and b.rest <> o.brand_name
  and lower(b.rest) <> 'bio'
  and lower(o.product_name) like lower(b.rest) || ' %'
  and lower(o.product_name) like '% ' || lower(o.brand_name);
