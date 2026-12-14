-- Combi als Kette (Entscheidung der Koordination 14.12.2026): Supermarktkette von Bünting mit vollem Sortiment,
-- Standardkette in data/chains.json. Händler anlegen und vorhandene Preise mit dem Händlernamen „Combi“
-- zuordnen (gleiche Regel wie 20261214120000_basics_ketten.sql), damit sie in den Basics zählen.

insert into public.retailers (id, name, normalized_name)
values ('combi', 'Combi', 'combi')
on conflict (id) do nothing;

update public.price_observations
set retailer_id = 'combi', retailer_name = 'Combi'
where retailer_id is null
  and btrim(regexp_replace(lower(coalesce(retailer_name, '')), '[^a-z0-9]+', ' ', 'g')) in ('combi', 'combi markt');
