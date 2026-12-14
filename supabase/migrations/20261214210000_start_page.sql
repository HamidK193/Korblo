-- Start-RPC public.start_page nach docs/START_RPC.md (Plan der Website, Auftrag der Koordination 14.12.2026).
--
-- Eine Abfrage für die Startseite statt etwa 20 mit 2 MB Preisdaten. Liefert die Ketten in der Nähe und die Reihen
-- offers, observed, basics, reduced und vier Kategorie-Reihen; nur Artikel mit Preis und Bild, je Reihe höchstens
-- p_limit, jeder Artikel (und jede Dublette, catalog_search.dup_key) nur einmal.
--
-- Datenschutz: Die Clients schicken nur die gerundete Mitte der gewählten PLZ, nie die Geräteposition. Die
-- Funktion liest nur (stable, security invoker) und speichert oder protokolliert nichts.
--
-- 1. retailers.chain_id: Kennung der Kette wie in data/chains.json (Aldi Süd = aldi, beide Netto = netto).
-- 2. catalog_package_label: Packung wie sizeLabel in web/src/families.ts („1,25 l“, „4 × 120 g“).
-- 3. start_page.

alter table public.retailers add column if not exists chain_id text;
comment on column public.retailers.chain_id is
  'Kennung der Kette wie data/chains.json (aldi = Aldi Süd, netto = beide Netto-Händler); leer bei Online-Shops.';
update public.retailers set chain_id = case id when 'aldi_sued' then 'aldi'
                                               when 'netto_md' then 'netto'
                                               when 'netto_dansk' then 'netto'
                                               else id end
where channel is distinct from 'online' and chain_id is null;
grant select (chain_id) on public.retailers to anon, authenticated;

create or replace function public.catalog_package_label(package jsonb)
returns text
language sql immutable
set search_path = ''
as $$
  with p as (
    select case when (package ->> 'total') ~ '^[0-9.]+([Ee][+-]?[0-9]+)?$' then (package ->> 'total')::numeric end as total,
           case when (package ->> 'amount') ~ '^[0-9.]+([Ee][+-]?[0-9]+)?$' then (package ->> 'amount')::numeric end as amount,
           case when (package ->> 'count') ~ '^[0-9.]+([Ee][+-]?[0-9]+)?$' then (package ->> 'count')::numeric end as count,
           lower(btrim(package ->> 'unit')) as unit,
           nullif(btrim(package ->> 'original'), '') as original
  ), label as (
    select p.*,
           (select case when p.unit = 'ml' and v >= 1000 then replace(trim_scale(round(v / 1000, 3))::text, '.', ',') || ' l'
                        when p.unit = 'ml' then replace(trim_scale(round(v, 3))::text, '.', ',') || ' ml'
                        when p.unit = 'g' and v >= 1000 then replace(trim_scale(round(v / 1000, 3))::text, '.', ',') || ' kg'
                        when p.unit = 'g' then replace(trim_scale(round(v, 3))::text, '.', ',') || ' g'
                        when p.unit = 'each' then replace(trim_scale(round(v, 3))::text, '.', ',') || ' Stück'
                        else replace(trim_scale(round(v, 3))::text, '.', ',') || ' ' || p.unit end
            from (select case when p.count > 1 and p.amount > 0 then p.amount else p.total end as v) x) as amount_label
    from p
  )
  select case when total > 0 and unit <> '' and count > 1 and amount > 0
              then replace(trim_scale(round(count, 3))::text, '.', ',') || ' × ' || amount_label
              when total > 0 and unit <> '' then amount_label
              else original end
  from label
$$;

grant execute on function public.catalog_package_label(jsonb) to anon, authenticated, service_role;

create or replace function public.start_page(
  p_lat double precision,
  p_lon double precision,
  p_radius_km integer default 5,
  p_chains text[] default null,
  p_include_app boolean default false,
  p_limit integer default 16
)
returns jsonb
language sql stable security invoker
set search_path = ''
as $$
  with params as (
    select least(greatest(coalesce(p_radius_km, 5), 1), 50)::double precision as radius,
           least(greatest(coalesce(p_limit, 16), 1), 24) as lim,
           coalesce(p_include_app, false) as include_app
  ), box as (
    -- Grob über Breite/Länge eingrenzen (Index idx_stores_active_location), dann genau nach Haversine.
    select pr.radius, pr.lim, pr.include_app,
           pr.radius / 111.0 as dlat,
           pr.radius / (111.0 * greatest(cos(radians(p_lat)), 0.01)) as dlon
    from params pr
  ), near_stores as materialized (
    select s.id, s.retailer_id, r.chain_id, coalesce(r.chain_name, r.name) as chain_name,
           2 * 6371 * asin(sqrt(power(sin(radians(s.latitude - p_lat) / 2), 2)
             + cos(radians(p_lat)) * cos(radians(s.latitude)) * power(sin(radians(s.longitude - p_lon) / 2), 2)))
             as km
    from public.stores s
    join public.retailers r on r.id = s.retailer_id
    cross join box b
    where p_lat between -90 and 90 and p_lon between -180 and 180
      and s.is_active
      and s.latitude between p_lat - b.dlat and p_lat + b.dlat
      and s.longitude between p_lon - b.dlon and p_lon + b.dlon
      and r.chain_id is not null
      and (p_chains is null or r.chain_id = any(p_chains))
  ), stores_in as materialized (
    select n.* from near_stores n cross join box b where n.km <= b.radius
  ), retailers_in as materialized (
    select distinct retailer_id from stores_in
  ), chains as (
    select chain_id, min(chain_name) as chain_name, round(min(km)::numeric, 1) as nearest_km, count(*) as stores
    from stores_in group by chain_id
  ), prices as materialized (
    -- Preise in der Nähe: Händler mit Filiale im Umkreis; mit store_id genau diese Filiale. Persönliche Coupons
    -- nie, App-Preise nur mit p_include_app. Nur Artikel mit Bild (Suchtabelle), Dubletten über dup_key.
    select o.id, o.article_id, o.product_id, o.price, o.regular_price, o.offer_type, o.requires_app, o.app_name,
           o.unit_price, o.unit, o.valid_until, o.observed_at, r.chain_id, coalesce(r.chain_name, r.name) as chain_name,
           s.category, coalesce(s.dup_key, s.article_id::text) as dup_key,
           (o.offer_type is distinct from 'regular' or o.regular_price > o.price) as is_offer,
           case when o.regular_price > o.price
                then round((o.regular_price - o.price) / o.regular_price * 100)::int end as discount_percent
    from public.current_price_observations o
    join public.retailers r on r.id = o.retailer_id
    join public.catalog_search s on s.article_id = o.article_id
    cross join box b
    where o.retailer_id in (select retailer_id from retailers_in)
      and (o.store_id is null or o.store_id in (select id from stores_in))
      and not coalesce(o.is_personalized, false)
      and (b.include_app or not coalesce(o.requires_app, false))
      and s.has_image
  ), best_any as materialized (
    -- Je Dublette der günstigste Preis in der Nähe, je Dublette der günstigste Angebotspreis.
    select distinct on (dup_key) * from prices order by dup_key, price, observed_at desc, id
  ), best_offer as materialized (
    select distinct on (dup_key) * from prices where is_offer order by dup_key, price, observed_at desc, id
  ), offers_row as materialized (
    select o.*, row_number() over (order by o.observed_at desc, o.price, o.article_id) as pos
    from best_offer o
    order by o.observed_at desc, o.price, o.article_id
    limit (select lim from box)
  ), observed_row as materialized (
    select a.*, row_number() over (order by a.observed_at::date desc, (not a.is_offer), a.price, a.article_id) as pos
    from best_any a
    where not exists (select 1 from offers_row)
    order by a.observed_at::date desc, (not a.is_offer), a.price, a.article_id
    limit least(6, (select lim from box))
  ), reduced_row as materialized (
    select o.*, row_number() over (order by o.discount_percent desc, o.observed_at desc, o.price, o.article_id) as pos
    from best_offer o
    where o.discount_percent > 0
      and o.dup_key not in (select dup_key from offers_row)
      and o.dup_key not in (select dup_key from observed_row)
    order by o.discount_percent desc, o.observed_at desc, o.price, o.article_id
    limit (select lim from box)
  ), category_rows as (
    select * from (values (1, 'Obst & Gemüse', 'Obst & Gemüse'),
                          (2, 'Milch, Molkerei & Eier', 'Molkerei'),
                          (3, 'Fleisch, Wurst & Fisch', 'Fleisch & Wurst'),
                          (4, 'Getränke', 'Getränke')) as c(n, category, title)
  ), category_candidates as materialized (
    -- Je Kategorie erst Angebote, dann übrige Preise; ohne Artikel aus den Reihen darüber. Die vier Kategorien
    -- überschneiden sich nicht (eine Hauptkategorie je Artikel).
    select c.n, x.*, row_number() over (partition by c.n order by x.kind, x.observed_at desc, x.price, x.article_id) as pos
    from category_rows c
    join lateral (
      select distinct on (u.dup_key) u.*
      from (
        select 0 as kind, o.* from best_offer o where o.category = c.category
        union all
        select 1 as kind, a.* from best_any a where a.category = c.category
      ) u
      where u.dup_key not in (select dup_key from offers_row)
        and u.dup_key not in (select dup_key from observed_row)
        and u.dup_key not in (select dup_key from reduced_row)
      order by u.dup_key, u.kind
    ) x on true
  ), category_items as materialized (
    select * from category_candidates where pos <= (select lim from box)
  ), shown as materialized (
    select 'offers' as row_name, null::int as n, pos, id, article_id, product_id, price, regular_price, offer_type,
           requires_app, app_name, unit_price, unit, valid_until, observed_at, chain_id, chain_name, category,
           discount_percent
    from offers_row
    union all
    select 'observed', null, pos, id, article_id, product_id, price, regular_price, offer_type, requires_app, app_name,
           unit_price, unit, valid_until, observed_at, chain_id, chain_name, category, discount_percent
    from observed_row
    union all
    select 'reduced', null, pos, id, article_id, product_id, price, regular_price, offer_type, requires_app, app_name,
           unit_price, unit, valid_until, observed_at, chain_id, chain_name, category, discount_percent
    from reduced_row
    union all
    select 'category', n, pos, id, article_id, product_id, price, regular_price, offer_type, requires_app, app_name,
           unit_price, unit, valid_until, observed_at, chain_id, chain_name, category, discount_percent
    from category_items
  ), items as materialized (
    -- Bild und Anzeigefelder nur für die gezeigten Artikel, je Artikel über den Primärschlüssel aus der Sicht.
    select sh.row_name, sh.n, sh.pos,
           jsonb_build_object(
             'article_id', sh.article_id, 'product_id', sh.product_id, 'name', v.name, 'brand_name', v.brand_name,
             'package_label', coalesce(public.catalog_package_label(v.package), v.package_size),
             'category', sh.category, 'image_thumb_url', coalesce(v.image_thumb_url, v.image_url),
             'image_url', v.image_url,
             'image_kind', case when v.image_ai then 'ai_packshot' else 'packshot' end,
             'price', sh.price,
             'regular_price', case when sh.regular_price > sh.price then sh.regular_price end,
             'discount_percent', sh.discount_percent,
             'offer_type', sh.offer_type, 'requires_app', coalesce(sh.requires_app, false), 'app_name', sh.app_name,
             'unit_price', sh.unit_price, 'unit', sh.unit, 'valid_until', sh.valid_until,
             'observed_at', sh.observed_at, 'chain_id', sh.chain_id, 'chain_name', sh.chain_name) as item
    from shown sh
    cross join lateral (
      select x.name, x.brand_name, x.package, x.package_size, x.image_url, x.image_thumb_url, x.image_ai
      from public.public_catalog_articles x where x.article_id = sh.article_id offset 0
    ) v
    where v.image_url is not null
  ), basic_near as materialized (
    select bp.*, r.chain_id
    from public.public_basic_prices bp
    join public.retailers r on r.id = bp.retailer_id
    cross join box b
    where bp.retailer_id in (select retailer_id from retailers_in)
      and (bp.store_id is null or bp.store_id in (select id from stores_in))
      and (b.include_app or not coalesce(bp.requires_app, false))
  ), basic_best as (
    -- Je Basic und Kette das günstigste Angebot, davon das günstigste; dazu die Zahl der Ketten.
    select distinct on (bn.basic_type) bn.*, count(*) over (partition by bn.basic_type) as chain_count
    from (
      select distinct on (basic_type, chain_name) *
      from basic_near
      order by basic_type, chain_name, comparable_price, observed_at desc, observation_id
    ) bn
    order by bn.basic_type, bn.comparable_price, bn.observed_at desc, bn.observation_id
  ), basics as (
    select bb.position,
           jsonb_build_object(
             'basic_type', bb.basic_type, 'basic_name', bb.basic_name,
             'reference_amount', bb.reference_amount, 'reference_unit', bb.reference_unit,
             'thumb_url', coalesce(bi.thumb_url, bi.image_url), 'image_url', bi.image_url,
             'comparable_price', bb.comparable_price, 'price', bb.price,
             'package_label', public.catalog_package_label(bb.package),
             'converted', not (lower(coalesce(bb.package ->> 'unit', '')) = lower(bb.reference_unit)
                               and (bb.package ->> 'total') ~ '^[0-9.]+([Ee][+-]?[0-9]+)?$'
                               and (bb.package ->> 'total')::numeric = bb.reference_amount),
             'observed_at', bb.observed_at, 'chain_id', bb.chain_id, 'chain_name', bb.chain_name,
             'chain_count', bb.chain_count, 'position', bb.position) as item
    from basic_best bb
    join public.basic_images bi on bi.basic_type = bb.basic_type
    order by bb.position
    limit (select lim from box)
  )
  select jsonb_build_object(
    'generated_at', now(),
    'chains', coalesce((select jsonb_agg(jsonb_build_object('chain_id', c.chain_id, 'chain_name', c.chain_name,
                                                            'nearest_km', c.nearest_km, 'stores', c.stores)
                                         order by c.nearest_km, c.chain_id) from chains c), '[]'::jsonb),
    'rows', jsonb_build_object(
      'offers', coalesce((select jsonb_agg(i.item order by i.pos) from items i where i.row_name = 'offers'), '[]'::jsonb),
      'observed', coalesce((select jsonb_agg(i.item order by i.pos) from items i where i.row_name = 'observed'), '[]'::jsonb),
      'basics', coalesce((select jsonb_agg(b.item order by b.position) from basics b), '[]'::jsonb),
      'reduced', coalesce((select jsonb_agg(i.item order by i.pos) from items i where i.row_name = 'reduced'), '[]'::jsonb),
      'categories', (select jsonb_agg(jsonb_build_object(
                       'category', c.category, 'title', c.title,
                       'items', coalesce((select jsonb_agg(i.item order by i.pos) from items i
                                          where i.row_name = 'category' and i.n = c.n), '[]'::jsonb))
                     order by c.n) from category_rows c)
    )
  )
$$;

revoke all on function public.start_page(double precision, double precision, integer, text[], boolean, integer)
  from public, anon, authenticated;
grant execute on function public.start_page(double precision, double precision, integer, text[], boolean, integer)
  to anon, authenticated, service_role;
