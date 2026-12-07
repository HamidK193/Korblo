-- Normalpreis und App-Hinweis für Angebote je Produkttyp (Anzeige „statt 3,29 €“).
-- Neue Spalten stehen am Ende, damit create or replace view erlaubt ist.
create or replace view public.public_basic_prices with (security_invoker = true) as
select t.id as basic_type, t.name as basic_name, t.reference_amount, t.reference_unit, t.position,
       round(o.price / nullif((o.package ->> 'total')::numeric, 0) * t.reference_amount, 2) as comparable_price,
       o.id as observation_id, o.article_id, o.product_id, o.product_name, o.brand_name, o.retailer_name,
       o.store_id, o.price, o.unit_price, o.unit, o.package, o.observed_at, o.valid_until, o.offer_type,
       o.source, o.source_url, o.location_label, o.region,
       o.regular_price, o.requires_app, o.app_name, o.retailer_id
from public.current_price_observations o
join public.products p on p.id = o.product_id
join public.product_types t on t.id = p.basic_type
where (o.package ->> 'total') is not null
  and (o.package ->> 'total') ~ '^[0-9.Ee+-]+$';
