-- Basics: ein Name je Kette, nur Preise aus Ketten (Auftrag der Koordination 14.12.2026, „Preise und Angebote
-- richtig zuordnen“).
--
-- 1. retailers.chain_name: Name der Kette für Basics und Zählungen. Netto Marken-Discount und Netto (Stavenhagen)
--    bleiben zwei Händler mit eigenen Filialen (Umkreis-Regel, docs/KETTEN.md), gehören aber zur Kette „Netto“.
-- 2. Ein Händler = ein Name: Beobachtungen tragen den Namen aus retailers (kaufDA schrieb „Netto“, Open Prices
--    „Netto Marken-Discount“). Ältere Open-Prices-Funde ohne Händler-Kennung (dm, Rossmann …, bevor diese
--    Ketten in der Liste standen) bekommen sie nachträglich, wenn der Name genau einer bekannten Kette entspricht.
-- 3. public_basic_prices zeigt nur noch Preise von Händlern aus retailers. Läden ohne Kette (Bäckerei Bubeck,
--    Cantinho de Portugal, Kaas - Frischdienst, Werksverkauf …) fallen aus den Basics; am Artikel bleiben sie.
--    Neue Spalte chain_name am Ende; public_basic_summary zählt Ketten statt Händlernamen.

-- 1. Kettenname -------------------------------------------------------------------------------------------------
alter table public.retailers add column if not exists chain_name text;
comment on column public.retailers.chain_name is
  'Name der Kette (Basics, Zählungen), wenn er vom Händlernamen abweicht, z. B. Netto für netto_md und netto_dansk.';
update public.retailers set chain_name = 'Netto' where id in ('netto_md', 'netto_dansk');

-- 2. Händler-Kennung und Händlername ----------------------------------------------------------------------------
create or replace function pg_temp.retailer_key(value text) returns text language sql immutable as $$
  select btrim(regexp_replace(replace(replace(replace(replace(lower(coalesce(value, '')),
         'ä', 'ae'), 'ö', 'oe'), 'ü', 'ue'), 'ß', 'ss'), '[^a-z0-9]+', ' ', 'g'))
$$;

create temporary table retailer_aliases (key text primary key, retailer_id text not null);
-- Wie RETAILERS in backend/jobs/osm_stores_agent.py (nur ganze Namen, keine Wortteile).
insert into retailer_aliases (key, retailer_id) values
  ('aldi sued', 'aldi_sued'), ('aldi sud', 'aldi_sued'), ('aldi nord', 'aldi_nord'), ('lidl', 'lidl'),
  ('rewe', 'rewe'), ('rewe city', 'rewe'), ('rewe center', 'rewe'), ('rewe to go', 'rewe'),
  ('edeka', 'edeka'), ('e center', 'edeka'), ('edeka center', 'edeka'), ('e aktiv markt', 'edeka'),
  ('edeka xpress', 'edeka'), ('kaufland', 'kaufland'), ('penny', 'penny'),
  ('netto', 'netto_md'), ('netto marken discount', 'netto_md'), ('netto stavenhagen', 'netto_dansk'),
  ('norma', 'norma'), ('globus', 'globus'), ('marktkauf', 'marktkauf'), ('nahkauf', 'nahkauf'),
  ('tegut', 'tegut'), ('tegut teo', 'tegut'), ('famila', 'famila'), ('hit', 'hit'),
  ('dm', 'dm'), ('dm drogerie markt', 'dm'), ('dm drogeriemarkt', 'dm'),
  ('rossmann', 'rossmann'), ('rossmann drogeriemarkt', 'rossmann'),
  ('budni', 'budni'), ('budnikowsky', 'budni'),
  ('denns', 'denns'), ('denns biomarkt', 'denns'), ('denn s biomarkt', 'denns'),
  ('alnatura', 'alnatura'), ('alnatura super natur markt', 'alnatura'), ('bio company', 'bio_company');

update public.price_observations o
set retailer_id = a.retailer_id
from retailer_aliases a
join public.retailers r on r.id = a.retailer_id
where o.retailer_id is null
  and pg_temp.retailer_key(o.retailer_name) = a.key;

update public.price_observations o
set retailer_name = r.name
from public.retailers r
where r.id = o.retailer_id
  and o.retailer_name is distinct from r.name;

drop table retailer_aliases;

-- 3. Basics-Sichten ---------------------------------------------------------------------------------------------
-- Spalten wie bisher, neu am Ende chain_name; Bedingungen wie 20261213170000 plus Händler aus retailers.
create or replace view public.public_basic_prices with (security_invoker = true) as
select t.id as basic_type, t.name as basic_name, t.reference_amount, t.reference_unit, t.position,
       round(o.price / nullif((o.package ->> 'total')::numeric, 0) * t.reference_amount, 2) as comparable_price,
       o.id as observation_id, o.article_id, o.product_id, o.product_name, o.brand_name, o.retailer_name,
       o.store_id, o.price, o.unit_price, o.unit, o.package, o.observed_at, o.valid_until, o.offer_type,
       o.source, o.source_url, o.location_label, o.region,
       o.regular_price, o.requires_app, o.app_name, o.retailer_id,
       coalesce(r.chain_name, r.name) as chain_name
from public.current_price_observations o
join public.products p on p.id = o.product_id
join public.product_types t on t.id = p.basic_type
join public.retailers r on r.id = o.retailer_id
where (o.package ->> 'total') is not null
  and (o.package ->> 'total') ~ '^[0-9.Ee+-]+$'
  and o.observed_at >= now() - interval '30 days'
  and (nullif(btrim(o.brand_name), '') is null or o.brand_type = 'private_label');

revoke all on public.public_basic_prices from public, anon, authenticated;
grant select on public.public_basic_prices to anon, authenticated, service_role;

create or replace view public.public_basic_summary with (security_invoker = true) as
select basic_type, basic_name, position, reference_amount, reference_unit,
       count(*) as offer_count,
       count(distinct chain_name) as retailer_count,
       min(comparable_price) as min_comparable_price,
       max(observed_at) as newest_observed_at
from public.public_basic_prices
group by basic_type, basic_name, position, reference_amount, reference_unit;

revoke all on public.public_basic_summary from public, anon, authenticated;
grant select on public.public_basic_summary to anon, authenticated, service_role;
