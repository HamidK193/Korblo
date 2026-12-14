-- Handelsmarken ergänzt und Herstellermarke im Namen (Auftrag der Koordination 14.12.2026, „Preise und Angebote
-- richtig zuordnen“).
--
-- 1. Neue Einträge in data/handelsmarken.json (Bauern Gut, Culinea, Cien, Nixe, Pikok, GutBio, Lacura, Desira,
--    Lovilio, Gut Ponholz, Meine Käserei, Nature Active Bio, Cucina (Nobile), Best Moments, Elkos, Purland,
--    tegut): vorhandene Zeilen bekommen brand_type = 'private_label' (gleiche Regel wie 20261213170000).
-- 2. „Golden Toast Toastbrot“ (Edeka, kaufDA ohne Markenfeld) hing als Basic an toast_500. Der kaufDA-Job erkennt
--    Herstellermarken im Namen jetzt über data/herstellermarken.json; die schon gespeicherte Beobachtung wird
--    hier ausgeblendet.

create temporary table store_brand_keys (key text primary key);
insert into store_brand_keys (key) values
  ('bauern gut'), ('bauerngut'), ('culinea'), ('cien'), ('nixe'), ('pikok'), ('gutbio'), ('lacura'), ('desira'),
  ('lovilio'), ('gut ponholz'), ('meine kaeserei'), ('nature active bio'), ('cucina'), ('cucina nobile'),
  ('best moments'), ('elkos'), ('purland'), ('k purland'), ('tegut');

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

-- 2. Herstellermarke nur im Namen ---------------------------------------------------------------------------------
update public.price_observations
set is_public = false,
    review_reasons = coalesce(review_reasons, '[]'::jsonb) || '["maker_brand_in_name"]'::jsonb
where source = 'kaufDA Angebot'
  and product_id in (select id from public.product_types)
  and nullif(btrim(brand_name), '') is null
  and product_name ~* '^golden toast\M'
  and is_public;
