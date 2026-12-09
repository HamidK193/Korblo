-- Einfache Produktnamen (Produkt zuerst, dann Marke) für bestehende Katalogartikel.
-- Der Nachlauf backend/jobs/clean_catalog_names.py schickt Blöcke von höchstens 500 Artikeln.
-- Der Originalname bleibt in catalog_articles.automatic_values.source_name erhalten.
create or replace function public.apply_article_names(payload jsonb)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  changed integer;
begin
  if jsonb_typeof(payload) <> 'array' or jsonb_array_length(payload) > 500 then
    raise exception 'payload must be an array of at most 500 articles';
  end if;

  with items as (
    select (item->>'id')::uuid as id, item->>'name' as name, nullif(item->>'brand', '') as brand,
           item->>'source_name' as source_name
    from jsonb_array_elements(payload) as item
    where nullif(trim(item->>'name'), '') is not null
  ), updated as (
    update public.catalog_articles a
    set name = left(i.name, 240),
        brand_name = i.brand,
        automatic_values = a.automatic_values || jsonb_build_object('source_name', coalesce(a.automatic_values->>'source_name', i.source_name))
    from items i
    where a.id = i.id and (a.name is distinct from left(i.name, 240) or a.brand_name is distinct from i.brand)
    returning a.id, a.product_id, a.name, a.brand_name
  ), observations as (
    update public.price_observations p
    set product_name = u.name, brand_name = u.brand_name
    from updated u
    where p.article_id = u.id and (p.product_name is distinct from u.name or p.brand_name is distinct from u.brand_name)
    returning p.id
  ), products as (
    -- Barcode-Produkte tragen den Artikelnamen; kuratierte Basics behalten ihren Namen.
    update public.products pr
    set name = u.name
    from updated u
    where pr.id = u.product_id and pr.id like 'gtin\_%' and pr.name is distinct from u.name
    returning pr.id
  )
  select count(*) into changed from updated;
  return changed;
end;
$$;

revoke all on function public.apply_article_names(jsonb) from public, anon, authenticated;
grant execute on function public.apply_article_names(jsonb) to service_role;
