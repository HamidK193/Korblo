-- Basics nur ohne Marke oder mit Handelsmarke, höchstens 30 Tage alt (Auftrag der Koordination 13.12.2026,
-- „Datenfunde aus den App-Durchgängen“).
--
-- 1. Herstellermarken (Barilla, Weihenstephan, Harry-Brot …) zählen nicht mehr als Basic-Preis. Handelsmarken
--    (Milbona, ja!, Gut & Günstig …) bleiben. Die Preis-Jobs setzen brand_type = 'private_label' jetzt über
--    backend/jobs/store_brands.py (Liste data/handelsmarken.json); hier einmalig für vorhandene Zeilen mit
--    derselben Normalisierung (klein, ä→ae, ö→oe, ü→ue, ß→ss, sonst Nicht-Buchstaben → Leerzeichen; ganze
--    Marke oder ganzes Wort einer Handelsmarke mit mehr als drei Zeichen).
-- 2. Basic-Preise höchstens 30 Tage alt: ältere Open-Prices-Funde bleiben am Artikel sichtbar, stehen aber
--    nicht mehr als „günstig“ in den Basics.

create temporary table store_brand_keys (key text primary key);
insert into store_brand_keys (key) values
  ('aldi'),
  ('aldi nord'),
  ('aldi sports'),
  ('aldi sued'),
  ('alesto'),
  ('almare'),
  ('alverde'),
  ('asia green garden'),
  ('back family'),
  ('balea'),
  ('balea men'),
  ('baresa'),
  ('belbak'),
  ('belbake'),
  ('bellarom'),
  ('beste ernte'),
  ('beste wahl'),
  ('bio bio'),
  ('biobio'),
  ('biscoteria'),
  ('biscotto'),
  ('brotland'),
  ('butcher s'),
  ('caf t'),
  ('caffeciao'),
  ('casa morando'),
  ('chef select'),
  ('choceur'),
  ('clarkys'),
  ('clarkys netto'),
  ('combino'),
  ('crownfield'),
  ('cucina nobile'),
  ('deluxe'),
  ('dm'),
  ('dmbio'),
  ('domol'),
  ('dulano'),
  ('edeka'),
  ('edeka bio'),
  ('edeka herzstuecke'),
  ('edika bio'),
  ('ein herz fuer erzeuger'),
  ('enerbio'),
  ('envia'),
  ('eridanous'),
  ('fairglobe'),
  ('farmlaender'),
  ('favorina'),
  ('feine welt'),
  ('fischer stolz'),
  ('fischerstolz'),
  ('fischestolz'),
  ('food for future'),
  ('freeway'),
  ('frija'),
  ('gelatelli'),
  ('genussmomente'),
  ('genusswelt'),
  ('globus'),
  ('glockenbrot baeckerei'),
  ('go bio'),
  ('go regio'),
  ('golden seafood'),
  ('gourmet finest cuisine'),
  ('grillmeister'),
  ('gut bio'),
  ('gut drei eichen'),
  ('gut guenstig'),
  ('gutes land'),
  ('herzstuecke'),
  ('hofburger'),
  ('isana'),
  ('italiamo'),
  ('j d gross'),
  ('ja'),
  ('jeden tag'),
  ('k bio'),
  ('k bio organic'),
  ('k blue bay'),
  ('k carinura'),
  ('k classic'),
  ('k classuc'),
  ('k favourites'),
  ('k favoutites'),
  ('k gold'),
  ('k gold edition'),
  ('k purland'),
  ('k take it veggie'),
  ('k winter edition'),
  ('kania'),
  ('karina'),
  ('kaufland'),
  ('kaufland classic'),
  ('kaufland classik'),
  ('kaufland take it veggie'),
  ('knusperone'),
  ('kokett'),
  ('kornmuehle'),
  ('kuchenzauber'),
  ('landfein'),
  ('landfreude'),
  ('le gusto'),
  ('lidl'),
  ('lidl bio'),
  ('lieblings'),
  ('linessa'),
  ('lord nelson'),
  ('lyttos'),
  ('maribel'),
  ('marktkauf'),
  ('mcennedy'),
  ('mein veggie tag'),
  ('meine metzgerei'),
  ('metzgereisch'),
  ('metzgerfrisch'),
  ('milbona'),
  ('milprima'),
  ('milsani'),
  ('mister choc'),
  ('mivolis'),
  ('mondo italiana'),
  ('mondo italiano'),
  ('moser roth'),
  ('naturgut'),
  ('nautica'),
  ('netto'),
  ('netto marken discount'),
  ('netto md'),
  ('norma'),
  ('nur nur natur'),
  ('ocean sea'),
  ('orto mio'),
  ('penny'),
  ('penny milprima'),
  ('penny ready'),
  ('perlenbacher'),
  ('pilos'),
  ('plant republic'),
  ('profissimo'),
  ('rbw'),
  ('rewe'),
  ('rewe beste wahl'),
  ('rewe bio'),
  ('rewe feine welt'),
  ('rewe regional'),
  ('rewe to go'),
  ('rio d oro'),
  ('river'),
  ('rossmann'),
  ('sachsenland'),
  ('sansibar deluxe'),
  ('saskia'),
  ('sea gold'),
  ('snack day'),
  ('sol mar'),
  ('solevita'),
  ('sondey'),
  ('speisezeit'),
  ('sportness'),
  ('sweet corner'),
  ('sweet valley'),
  ('tastino'),
  ('trattoria alfredo'),
  ('unsere heimat'),
  ('vemondo'),
  ('villa gusto'),
  ('vitasia'),
  ('vom land'),
  ('w5'),
  ('weinreise durch deutschland'),
  ('westminster'),
  ('wilhelm brandenburg'),
  ('wonnemeyer'),
  ('zukunfts bauer');

create or replace function pg_temp.brand_key(value text) returns text language sql immutable as $$
  select btrim(regexp_replace(replace(replace(replace(replace(lower(coalesce(value, '')),
    'ä', 'ae'), 'ö', 'oe'), 'ü', 'ue'), 'ß', 'ss'), '[^a-z0-9]+', ' ', 'g'))
$$;

create temporary table store_brand_names as
select distinct brand_name
from (select brand_name from public.price_observations union select brand_name from public.catalog_articles) b
where pg_temp.brand_key(brand_name) <> ''
  and exists (
    select 1 from store_brand_keys s
    where s.key = pg_temp.brand_key(b.brand_name)
       or (length(s.key) > 3 and pg_temp.brand_key(b.brand_name) ~ ('(^| )' || s.key || '( |$)'))
  );

update public.price_observations
set brand_type = 'private_label'
where brand_name in (select brand_name from store_brand_names)
  and brand_type is distinct from 'private_label';

update public.catalog_articles
set brand_type = 'private_label'
where brand_name in (select brand_name from store_brand_names)
  and brand_type is distinct from 'private_label';

drop table store_brand_names;
drop table store_brand_keys;

-- Sicht: neue Bedingungen nur im where-Teil, Spalten unverändert.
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
  and (o.package ->> 'total') ~ '^[0-9.Ee+-]+$'
  and o.observed_at >= now() - interval '30 days'
  and (nullif(btrim(o.brand_name), '') is null or o.brand_type = 'private_label');
