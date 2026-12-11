-- Markenwaren sind keine Basics (Betreiberentscheidung 11.12.2026): Cola, Cola zero/light,
-- Fruchtgummi, Pils, Vollmilchschokolade, Butterkekse, Chips, Eiscreme, Röstkaffee, Kaffeebohnen
-- und Backkakao kauft man nach Marke. Sie verschwinden aus den Basics (data/product_types.json);
-- ihre Artikel bleiben als normale Markenartikel im Katalog.
--
-- 1. Produkttypen löschen (die Sichten public_basic_prices und public_basic_summary hängen an
--    product_types und zeigen die Typen danach nicht mehr).
-- 2. Typ-Zuordnung der Katalogprodukte entfernen (recategorize_products ordnet sie nicht mehr zu).
-- 3. kaufDA-Angebote hängen direkt am Typ-Produkt: ausblenden; der nächste kaufDA-Lauf legt sie
--    als Markenartikel (eine Familie je Marke und Größe) neu an. Die Suchbegriffe stehen jetzt in
--    data/kaufda_queries.json.
-- Die Standardprodukte (products.id = Typ-ID) bleiben, ältere Beobachtungen verweisen auf sie.

create temporary table removed_basics (id text primary key);
insert into removed_basics (id) values
  ('cola_125l'), ('cola_zero_125l'), ('gummy_bears_200'), ('beer_05'), ('chocolate_100'),
  ('cookies_200'), ('chips_175'), ('icecream_500'), ('coffee_500'), ('coffee_beans_1kg'), ('cocoa_250');

-- 1. Produkttypen ------------------------------------------------------------------------------
delete from public.product_types where id in (select id from removed_basics);

-- 2. Katalogprodukte ---------------------------------------------------------------------------
update public.products set basic_type = null, updated_at = now()
where basic_type in (select id from removed_basics);

-- 3. kaufDA-Angebote am Typ-Produkt ------------------------------------------------------------
update public.price_observations
set is_public = false,
    review_reasons = coalesce(review_reasons, '[]'::jsonb) || '["basic_type_removed"]'::jsonb
where product_id in (select id from removed_basics)
  and source = 'kaufDA Angebot' and is_public;

drop table removed_basics;
