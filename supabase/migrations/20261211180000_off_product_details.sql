-- Produktbeschreibungen aus Open Food Facts (ODbL 1.0) für alle Barcode-Produkte (11.12.2026):
-- Zutaten (deutsch), Bezeichnung („Vollmilchschokolade“), Spuren; Nährwerte und Allergene gab es schon, waren
-- aber nur bei ~970 von ~30.000 Produkten gefüllt. Der Nachlauf backend/jobs/off_details_agent.py liest den
-- Open-Food-Facts-Gesamtexport und schreibt über apply_off_details in Blöcken von höchstens 500 Produkten.
-- Bilder und Namen fasst er nicht an.
alter table public.off_products
  add column if not exists ingredients_text text,
  add column if not exists generic_name text,
  add column if not exists traces_tags text[] not null default '{}',
  add column if not exists details_fetched_at timestamptz;

create or replace function public.apply_off_details(payload jsonb)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  changed integer;
begin
  if jsonb_typeof(payload) <> 'array' or jsonb_array_length(payload) > 500 then
    raise exception 'payload must be an array of at most 500 products';
  end if;
  with rows as (
    select item->>'gtin' as gtin,
           nullif(btrim(item->>'ingredients_text'), '') as ingredients_text,
           nullif(btrim(item->>'generic_name'), '') as generic_name,
           coalesce(item->'nutriments', '{}'::jsonb) as nutriments,
           array(select jsonb_array_elements_text(coalesce(item->'allergens_tags', '[]'::jsonb))) as allergens_tags,
           array(select jsonb_array_elements_text(coalesce(item->'traces_tags', '[]'::jsonb))) as traces_tags
    from jsonb_array_elements(payload) as item
  ), updated as (
    update public.off_products o
       set ingredients_text = left(r.ingredients_text, 4000),
           generic_name = left(r.generic_name, 240),
           -- Werte aus dem Export ergänzen die vorhandenen (der Wochenagent liest einzelne Produkte frischer).
           nutriments = r.nutriments || o.nutriments,
           allergens_tags = case when cardinality(r.allergens_tags) > 0 then r.allergens_tags else o.allergens_tags end,
           traces_tags = r.traces_tags,
           details_fetched_at = now()
      from rows r
     where o.gtin = r.gtin
    returning 1
  )
  select count(*) into changed from updated;
  return changed;
end;
$$;

revoke all on function public.apply_off_details(jsonb) from public, anon, authenticated;
grant execute on function public.apply_off_details(jsonb) to service_role;
