-- Produkttypen (Basics, data/product_types.json): ein Typ wie „Butter · 250 g“ fasst
-- vergleichbare Artikel verschiedener Marken und Ketten zusammen. Die Zuordnung schreibt
-- backend/jobs/recategorize_products.py in products.basic_type.

alter table public.products add column if not exists basic_type text;
-- products ist für Leser nur spaltenweise freigegeben.
grant select (basic_type) on public.products to anon, authenticated;
create index if not exists products_basic_type_idx on public.products (basic_type) where basic_type is not null;

create table if not exists public.product_types (
  id text primary key,
  name text not null,
  reference_amount numeric not null check (reference_amount > 0),
  reference_unit text not null,
  position int not null default 0
);

alter table public.product_types enable row level security;
drop policy if exists "Product types are public" on public.product_types;
create policy "Product types are public" on public.product_types
  for select to anon, authenticated using (true);
revoke all on public.product_types from public, anon, authenticated;
grant select on public.product_types to anon, authenticated;
grant all on public.product_types to service_role;

insert into public.product_types (id, name, reference_amount, reference_unit, position) values
  ('milk_35', 'Milch 3,5 % · 1 l', 1000, 'ml', 0),
  ('milk_15', 'Milch 1,5 % · 1 l', 1000, 'ml', 1),
  ('butter_250', 'Butter · 250 g', 250, 'g', 2),
  ('eggs_10', 'Eier Bodenhaltung · 10 Stück', 10, 'Stück', 3),
  ('yogurt_500', 'Naturjoghurt · 500 g', 500, 'g', 4),
  ('quark_500', 'Magerquark · 500 g', 500, 'g', 5),
  ('cream_200', 'Schlagsahne · 200 g', 200, 'g', 6),
  ('cheese_slices_400', 'Gouda in Scheiben (je 400 g)', 400, 'g', 7),
  ('mozzarella_125', 'Mozzarella · 125 g', 125, 'g', 8),
  ('bananas_1kg', 'Bananen (je kg)', 1000, 'g', 9),
  ('apples_1kg', 'Äpfel (je kg)', 1000, 'g', 10),
  ('oranges_1kg', 'Orangen (je kg)', 1000, 'g', 11),
  ('strawberries_500', 'Erdbeeren (je 500 g)', 500, 'g', 12),
  ('grapes_500', 'Tafeltrauben (je 500 g)', 500, 'g', 13),
  ('pears_1kg', 'Birnen (je kg)', 1000, 'g', 14),
  ('lemons_500', 'Zitronen (je 500 g)', 500, 'g', 15),
  ('tomatoes_500', 'Tomaten (je 500 g)', 500, 'g', 16),
  ('cucumber_each', 'Salatgurke · Stück', 1, 'Stück', 17),
  ('carrots_1kg', 'Möhren (je kg)', 1000, 'g', 18),
  ('potatoes_25kg', 'Speisekartoffeln (je 2,5 kg)', 2500, 'g', 19),
  ('onions_1kg', 'Zwiebeln (je kg)', 1000, 'g', 20),
  ('bell_peppers_500', 'Paprika (je 500 g)', 500, 'g', 21),
  ('salad_each', 'Kopfsalat · Stück', 1, 'Stück', 22),
  ('broccoli_500', 'Brokkoli (je 500 g)', 500, 'g', 23),
  ('pasta_500', 'Nudeln Hartweizen · 500 g', 500, 'g', 24),
  ('rice_1kg', 'Langkorn- oder Basmatireis (je kg)', 1000, 'g', 25),
  ('oats_500', 'Haferflocken · 500 g', 500, 'g', 26),
  ('lentils_500', 'Linsen (trocken) · 500 g', 500, 'g', 27),
  ('canned_tomatoes_400', 'Gehackte Tomaten · 400 g', 400, 'g', 28),
  ('tuna_195', 'Thunfisch (Dose)', 185, 'g', 29),
  ('flour_1kg', 'Weizenmehl Type 405 · 1 kg', 1000, 'g', 30),
  ('sugar_1kg', 'Zucker · 1 kg', 1000, 'g', 31),
  ('oil_1l', 'Sonnenblumenöl · 1 l', 1000, 'ml', 32),
  ('cocoa_250', 'Backkakao · 250 g', 250, 'g', 33),
  ('coffee_500', 'Röstkaffee gemahlen · 500 g', 500, 'g', 34),
  ('water_15l', 'Mineralwasser · 1,5 l', 1500, 'ml', 35),
  ('orange_juice_1l', 'Orangensaft · 1 l', 1000, 'ml', 36),
  ('cola_125l', 'Cola (je Liter)', 1000, 'ml', 37),
  ('beer_05', 'Pils (je 0,5 l)', 500, 'ml', 38),
  ('chocolate_100', 'Vollmilchschokolade · 100 g', 100, 'g', 39),
  ('gummy_bears_200', 'Fruchtgummi (je 200 g)', 200, 'g', 40),
  ('cookies_200', 'Butterkekse · 200 g', 200, 'g', 41),
  ('chips_175', 'Kartoffelchips Paprika (je 175 g)', 175, 'g', 42),
  ('nuts_200', 'Studentenfutter (je 200 g)', 200, 'g', 43),
  ('frozen_pizza_each', 'Tiefkühlpizza Salami', 350, 'g', 44),
  ('fries_750', 'Pommes frites (je 750 g)', 750, 'g', 45),
  ('icecream_500', 'Eiscreme (je 500 ml)', 500, 'ml', 46),
  ('fish_sticks_450', 'Fischstäbchen (je 450 g)', 450, 'g', 47),
  ('toast_500', 'Toastbrot · 500 g', 500, 'g', 48),
  ('wholegrain_bread_500', 'Vollkornbrot (je 500 g)', 500, 'g', 49),
  ('muesli_500', 'Früchtemüsli (je 500 g)', 500, 'g', 50),
  ('cornflakes_500', 'Cornflakes (je 500 g)', 500, 'g', 51),
  ('jam_450', 'Erdbeerkonfitüre (je 450 g)', 450, 'g', 52),
  ('honey_500', 'Blütenhonig (je 500 g)', 500, 'g', 53),
  ('ketchup_500', 'Tomatenketchup (je 500 ml)', 500, 'g', 54),
  ('mayonnaise_500', 'Mayonnaise (je 500 ml)', 500, 'g', 55),
  ('mustard_250', 'Senf mittelscharf (je 250 ml)', 250, 'g', 56),
  ('chicken_breast_400', 'Hähnchenbrustfilet (je 400 g)', 400, 'g', 57),
  ('minced_meat_500', 'Rinderhackfleisch (je 500 g)', 500, 'g', 58),
  ('salami_200', 'Salami in Scheiben (je 200 g)', 200, 'g', 59),
  ('ham_200', 'Kochschinken (je 200 g)', 200, 'g', 60),
  ('sausages_400', 'Wiener Würstchen (je 400 g)', 400, 'g', 61),
  ('toilet_paper_10', 'Toilettenpapier (je 10 Rollen)', 10, 'Rollen', 62),
  ('detergent_20', 'Vollwaschmittel (je 20 Waschgänge)', 20, 'Waschgänge', 63),
  ('dish_soap_500', 'Handspülmittel (je 500 ml)', 500, 'ml', 64),
  ('kitchen_towels_4', 'Küchenrollen (je 4 Rollen)', 4, 'Rollen', 65),
  ('wet_wipes_80', 'Feuchttücher (je 80 Stück)', 80, 'Stück', 66),
  ('cat_food_400', 'Katzen-Nassfutter (je 400 g)', 400, 'g', 67),
  ('dog_food_1kg', 'Hunde-Trockenfutter (je kg)', 1000, 'g', 68),
  ('cat_litter_10l', 'Katzenstreu (je 10 l)', 10000, 'ml', 69)
on conflict (id) do update set name = excluded.name, reference_amount = excluded.reference_amount,
  reference_unit = excluded.reference_unit, position = excluded.position;

-- Aktuelle öffentliche Preise je Produkttyp. comparable_price = Preis umgerechnet auf
-- die Referenzmenge des Typs (z. B. je 500 g), damit 450-g- und 500-g-Packungen vergleichbar sind.
create or replace view public.public_basic_prices with (security_invoker = true) as
select t.id as basic_type, t.name as basic_name, t.reference_amount, t.reference_unit, t.position,
       round(o.price / nullif((o.package ->> 'total')::numeric, 0) * t.reference_amount, 2) as comparable_price,
       o.id as observation_id, o.article_id, o.product_id, o.product_name, o.brand_name, o.retailer_name,
       o.store_id, o.price, o.unit_price, o.unit, o.package, o.observed_at, o.valid_until, o.offer_type,
       o.source, o.source_url, o.location_label, o.region
from public.current_price_observations o
join public.products p on p.id = o.product_id
join public.product_types t on t.id = p.basic_type
where (o.package ->> 'total') is not null
  and (o.package ->> 'total') ~ '^[0-9.Ee+-]+$';

revoke all on public.public_basic_prices from public, anon, authenticated;
grant select on public.public_basic_prices to anon, authenticated, service_role;

-- Je Produkttyp: günstigster Vergleichspreis, Zahl der Angebote und Ketten, neueste Beobachtung.
create or replace view public.public_basic_summary with (security_invoker = true) as
select basic_type, basic_name, position, reference_amount, reference_unit,
       count(*) as offer_count,
       count(distinct retailer_name) as retailer_count,
       min(comparable_price) as min_comparable_price,
       max(observed_at) as newest_observed_at
from public.public_basic_prices
group by basic_type, basic_name, position, reference_amount, reference_unit;

revoke all on public.public_basic_summary from public, anon, authenticated;
grant select on public.public_basic_summary to anon, authenticated, service_role;
