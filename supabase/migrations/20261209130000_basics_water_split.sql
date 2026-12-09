-- Basics: Mineralwasser getrennt in „still“ und „mit Kohlensäure“ (Medium zählt dazu) und
-- elf neue Alltags-Basics (data/product_types.json, docs/BASICS.md).
--
-- water_15l bleibt die ID und heißt jetzt „Mineralwasser still · 1,5 l“: Listen und Favoriten in
-- App, Website, iPhone und Cloud speichern die Typ-ID und zeigen danach stilles Wasser.
-- 1. Standardprodukte der neuen Typen anlegen (Preisbeobachtungen und Artikel verweisen auf sie).
-- 2. product_types mit neuen Namen und Positionen (wie recategorize_products.type_rows()).
-- 3. Bisherige Zuordnungen zu water_15l nach den neuen Regeln aufteilen; ohne erkennbare Sorte
--    fällt der Typ weg (kaufDA-Angebote werden ausgeblendet, der nächste Lauf ordnet neu zu).

-- 1. Standardprodukte ---------------------------------------------------------------------------
insert into public.products (id, name, category, subcategory, package_size, search_terms, barcodes, basic_type) values
  ('water_15l', 'Mineralwasser still', 'Getränke', 'Wasser', '1,5 l', array['mineralwasser still 1.5l', 'stilles wasser', 'mineralwasser naturell']::text[], '{}'::text[], 'water_15l'),
  ('margarine_500', 'Margarine', 'Milch, Molkerei & Eier', 'Butter & Margarine', '500 g', array['Margarine 500 g', 'Pflanzenmargarine 500 g']::text[], '{}'::text[], 'margarine_500'),
  ('cheese_block_400', 'Gouda am Stück', 'Käse', 'Schnittkäse', '400 g', array['Gouda jung am Stück 400 g', 'Gouda Stück']::text[], '{}'::text[], 'cheese_block_400'),
  ('cream_cheese_200', 'Frischkäse natur', 'Käse', 'Frischkäse', '200 g', array['Frischkäse Doppelrahmstufe 200 g', 'Frischkäse natur']::text[], '{}'::text[], 'cream_cheese_200'),
  ('coffee_beans_1kg', 'Kaffee ganze Bohne', 'Frühstück', 'Kaffee', '1 kg', array['Kaffee ganze Bohne 1 kg', 'Caffè Crema Bohnen 1 kg']::text[], '{}'::text[], 'coffee_beans_1kg'),
  ('water_sparkling_15l', 'Mineralwasser mit Kohlensäure', 'Getränke', 'Wasser', '1,5 l', array['mineralwasser classic 1.5l', 'mineralwasser medium 1.5l', 'sprudel']::text[], '{}'::text[], 'water_sparkling_15l'),
  ('apple_juice_1l', 'Apfelsaft', 'Getränke', 'Saft & Smoothies', '1 l', array['Apfelsaft 1 l', 'Apfelsaft naturtrüb 1 l']::text[], '{}'::text[], 'apple_juice_1l'),
  ('cola_zero_125l', 'Cola zero', 'Getränke', 'Limonade & Softdrinks', '1,25 l', array['cola zero 1.25l', 'cola light']::text[], '{}'::text[], 'cola_zero_125l'),
  ('dishwasher_tabs_40', 'Spülmaschinentabs', 'Drogerie & Haushalt', 'Putzen & Haushalt', '40 Stück', array['Spülmaschinentabs 40 Stück', 'Geschirrspültabs']::text[], '{}'::text[], 'dishwasher_tabs_40'),
  ('toothpaste_75', 'Zahnpasta', 'Drogerie & Haushalt', 'Körperpflege', '75 ml', array['Zahnpasta 75 ml', 'Zahncreme']::text[], '{}'::text[], 'toothpaste_75'),
  ('shower_gel_250', 'Duschgel', 'Drogerie & Haushalt', 'Körperpflege', '250 ml', array['Duschgel 250 ml', 'Pflegedusche']::text[], '{}'::text[], 'shower_gel_250'),
  ('shampoo_300', 'Shampoo', 'Drogerie & Haushalt', 'Körperpflege', '300 ml', array['Shampoo 300 ml', 'Haarshampoo']::text[], '{}'::text[], 'shampoo_300')
on conflict (id) do update set name = excluded.name, category = excluded.category,
  subcategory = excluded.subcategory, package_size = excluded.package_size,
  search_terms = excluded.search_terms, basic_type = excluded.basic_type, updated_at = now();

-- 2. Produkttypen -----------------------------------------------------------------------------
insert into public.product_types (id, name, reference_amount, reference_unit, position) values
  ('milk_35', 'Milch 3,5 % · 1 l', 1000, 'ml', 0),
  ('milk_15', 'Milch 1,5 % · 1 l', 1000, 'ml', 1),
  ('butter_250', 'Butter · 250 g', 250, 'g', 2),
  ('margarine_500', 'Margarine · 500 g', 500, 'g', 3),
  ('eggs_10', 'Eier Bodenhaltung · 10 Stück', 10, 'Stück', 4),
  ('yogurt_500', 'Naturjoghurt · 500 g', 500, 'g', 5),
  ('quark_500', 'Magerquark · 500 g', 500, 'g', 6),
  ('cream_200', 'Schlagsahne · 200 g', 200, 'g', 7),
  ('cheese_slices_400', 'Gouda in Scheiben (je 400 g)', 400, 'g', 8),
  ('cheese_block_400', 'Gouda am Stück (je 400 g)', 400, 'g', 9),
  ('mozzarella_125', 'Mozzarella · 125 g', 125, 'g', 10),
  ('cream_cheese_200', 'Frischkäse natur (je 200 g)', 200, 'g', 11),
  ('bananas_1kg', 'Bananen (je kg)', 1000, 'g', 12),
  ('apples_1kg', 'Äpfel (je kg)', 1000, 'g', 13),
  ('oranges_1kg', 'Orangen (je kg)', 1000, 'g', 14),
  ('strawberries_500', 'Erdbeeren (je 500 g)', 500, 'g', 15),
  ('grapes_500', 'Tafeltrauben (je 500 g)', 500, 'g', 16),
  ('pears_1kg', 'Birnen (je kg)', 1000, 'g', 17),
  ('lemons_500', 'Zitronen (je 500 g)', 500, 'g', 18),
  ('tomatoes_500', 'Tomaten (je 500 g)', 500, 'g', 19),
  ('cucumber_each', 'Salatgurke · Stück', 1, 'Stück', 20),
  ('carrots_1kg', 'Möhren (je kg)', 1000, 'g', 21),
  ('potatoes_25kg', 'Speisekartoffeln (je 2,5 kg)', 2500, 'g', 22),
  ('onions_1kg', 'Zwiebeln (je kg)', 1000, 'g', 23),
  ('bell_peppers_500', 'Paprika (je 500 g)', 500, 'g', 24),
  ('salad_each', 'Kopfsalat · Stück', 1, 'Stück', 25),
  ('broccoli_500', 'Brokkoli (je 500 g)', 500, 'g', 26),
  ('pasta_500', 'Nudeln Hartweizen · 500 g', 500, 'g', 27),
  ('rice_1kg', 'Langkorn- oder Basmatireis (je kg)', 1000, 'g', 28),
  ('oats_500', 'Haferflocken · 500 g', 500, 'g', 29),
  ('lentils_500', 'Linsen (trocken) · 500 g', 500, 'g', 30),
  ('canned_tomatoes_400', 'Gehackte Tomaten · 400 g', 400, 'g', 31),
  ('tuna_195', 'Thunfisch (Dose)', 185, 'g', 32),
  ('flour_1kg', 'Weizenmehl Type 405 · 1 kg', 1000, 'g', 33),
  ('sugar_1kg', 'Zucker · 1 kg', 1000, 'g', 34),
  ('oil_1l', 'Sonnenblumenöl · 1 l', 1000, 'ml', 35),
  ('cocoa_250', 'Backkakao · 250 g', 250, 'g', 36),
  ('coffee_500', 'Röstkaffee gemahlen · 500 g', 500, 'g', 37),
  ('coffee_beans_1kg', 'Kaffee ganze Bohne (je kg)', 1000, 'g', 38),
  ('water_15l', 'Mineralwasser still · 1,5 l', 1500, 'ml', 39),
  ('water_sparkling_15l', 'Mineralwasser mit Kohlensäure · 1,5 l', 1500, 'ml', 40),
  ('orange_juice_1l', 'Orangensaft · 1 l', 1000, 'ml', 41),
  ('apple_juice_1l', 'Apfelsaft · 1 l', 1000, 'ml', 42),
  ('cola_125l', 'Cola (je Liter)', 1000, 'ml', 43),
  ('cola_zero_125l', 'Cola zero oder light (je Liter)', 1000, 'ml', 44),
  ('beer_05', 'Pils (je 0,5 l)', 500, 'ml', 45),
  ('chocolate_100', 'Vollmilchschokolade · 100 g', 100, 'g', 46),
  ('gummy_bears_200', 'Fruchtgummi (je 200 g)', 200, 'g', 47),
  ('cookies_200', 'Butterkekse · 200 g', 200, 'g', 48),
  ('chips_175', 'Kartoffelchips Paprika (je 175 g)', 175, 'g', 49),
  ('nuts_200', 'Studentenfutter (je 200 g)', 200, 'g', 50),
  ('frozen_pizza_each', 'Tiefkühlpizza Salami', 350, 'g', 51),
  ('fries_750', 'Pommes frites (je 750 g)', 750, 'g', 52),
  ('icecream_500', 'Eiscreme (je 500 ml)', 500, 'ml', 53),
  ('fish_sticks_450', 'Fischstäbchen (je 450 g)', 450, 'g', 54),
  ('toast_500', 'Toastbrot · 500 g', 500, 'g', 55),
  ('wholegrain_bread_500', 'Vollkornbrot (je 500 g)', 500, 'g', 56),
  ('muesli_500', 'Früchtemüsli (je 500 g)', 500, 'g', 57),
  ('cornflakes_500', 'Cornflakes (je 500 g)', 500, 'g', 58),
  ('jam_450', 'Erdbeerkonfitüre (je 450 g)', 450, 'g', 59),
  ('honey_500', 'Blütenhonig (je 500 g)', 500, 'g', 60),
  ('ketchup_500', 'Tomatenketchup (je 500 ml)', 500, 'g', 61),
  ('mayonnaise_500', 'Mayonnaise (je 500 ml)', 500, 'g', 62),
  ('mustard_250', 'Senf mittelscharf (je 250 ml)', 250, 'g', 63),
  ('chicken_breast_400', 'Hähnchenbrustfilet (je 400 g)', 400, 'g', 64),
  ('minced_meat_500', 'Rinderhackfleisch (je 500 g)', 500, 'g', 65),
  ('salami_200', 'Salami in Scheiben (je 200 g)', 200, 'g', 66),
  ('ham_200', 'Kochschinken (je 200 g)', 200, 'g', 67),
  ('sausages_400', 'Wiener Würstchen (je 400 g)', 400, 'g', 68),
  ('toilet_paper_10', 'Toilettenpapier (je 10 Rollen)', 10, 'Rollen', 69),
  ('detergent_20', 'Vollwaschmittel (je 20 Waschgänge)', 20, 'Waschgänge', 70),
  ('dish_soap_500', 'Handspülmittel (je 500 ml)', 500, 'ml', 71),
  ('dishwasher_tabs_40', 'Spülmaschinentabs (je 40 Stück)', 40, 'Stück', 72),
  ('kitchen_towels_4', 'Küchenrollen (je 4 Rollen)', 4, 'Rollen', 73),
  ('toothpaste_75', 'Zahnpasta (je 75 ml)', 75, 'ml', 74),
  ('shower_gel_250', 'Duschgel (je 250 ml)', 250, 'ml', 75),
  ('shampoo_300', 'Shampoo (je 300 ml)', 300, 'ml', 76),
  ('wet_wipes_80', 'Feuchttücher (je 80 Stück)', 80, 'Stück', 77),
  ('cat_food_400', 'Katzen-Nassfutter (je 400 g)', 400, 'g', 78),
  ('dog_food_1kg', 'Hunde-Trockenfutter (je kg)', 1000, 'g', 79),
  ('cat_litter_10l', 'Katzenstreu (je 10 l)', 10000, 'ml', 80)
on conflict (id) do update set name = excluded.name, reference_amount = excluded.reference_amount,
  reference_unit = excluded.reference_unit, position = excluded.position;

-- 3. Wasser neu zuordnen ------------------------------------------------------------------------
-- Sitzungsfunktion (verschwindet mit der Verbindung): Wassersorte wie data/product_types.json,
-- Namen klein, ä→ae, ö→oe, ü→ue, ß→ss, Bindestrich → Leerzeichen. Ohne Sorte: null.
create function pg_temp.basics_water_type(value text) returns text language sql immutable as $$
  select case when n ~ 'bio|vegan|veggie|aroma|geschmack|zitrone|limette|apfel|orange|kirsch|beere|pfirsich|mango|maracuja|holunder|minze|ingwer|gurke|kokos|birke|frucht|melone|vitamin|tonic|eistee|limo|schorle|sirup|heilwasser|baby|rosen|blueten|feucht|tuecher|wassereis|spuel|reinig|destilliert|kalk|batterie|kuehler|mund|gesichts|mizellen|thermal|haar|creme|rasier|spray|duft|filter|kocher|spender|trinkflasche'
                or n !~ 'mineralwasser|quellwasser|\ywasser\y|\ysprudel\y' then null
              when n ~ '\ystill|naturell|ohne kohlensaeure|kohlensaeurefrei' then 'water_15l'
              when n ~ 'sprudel|spritzig|classic|klassik|klassisch|medium|\ymild\y|perlend|sparkling|kohlensaeurehaltig' then 'water_sparkling_15l' end
  from (select replace(replace(replace(replace(replace(lower(coalesce(value, '')),
          'ä', 'ae'), 'ö', 'oe'), 'ü', 'ue'), 'ß', 'ss'), '-', ' ') as n) normalized
$$;

-- Katalogprodukte (Open Prices, Open Food Facts) mit Typ water_15l:
update public.products set basic_type = pg_temp.basics_water_type(name)
where basic_type = 'water_15l' and id <> 'water_15l'
  and pg_temp.basics_water_type(name) is distinct from 'water_15l';

-- kaufDA-Angebote hängen direkt am Typ-Produkt water_15l:
create temporary table basics_water_split as
select id as observation_id, article_id, pg_temp.basics_water_type(product_name) as water_type
from public.price_observations
where product_id = 'water_15l' and source = 'kaufDA Angebot';

update public.catalog_articles
set product_id = 'water_sparkling_15l', product_type = 'water_sparkling_15l',
    comparison_key = 'type:water_sparkling_15l'
where product_id = 'water_15l'
  and id in (select article_id from basics_water_split where water_type = 'water_sparkling_15l');

update public.price_observations o set product_id = 'water_sparkling_15l'
from basics_water_split s
where o.id = s.observation_id and s.water_type = 'water_sparkling_15l';

update public.price_observations o
set is_public = false, review_reasons = coalesce(o.review_reasons, '[]'::jsonb) || '["basic_type_unclear"]'::jsonb
from basics_water_split s
where o.id = s.observation_id and s.water_type is null and o.is_public;

drop table basics_water_split;
drop function pg_temp.basics_water_type(text);
