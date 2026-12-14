-- „unbranded“ nur für die 26 geprüften losen Artikel (Koordination 14.12.2026, msg_ed7095ab4f91: „Nichts unbranded
-- setzen, was verpackt ist“).
--
-- 20261214100000_frischware_unbranded.sql hatte zusätzlich alle Artikel ohne Markenfeld in Obst, Gemüse, Salat &
-- Kräuter, Fleisch & Geflügel und Fisch auf unbranded gesetzt, und die Läufe taten das seitdem über die
-- Unterkategorie. Das traf 213 weitere Artikel, darunter verpackte Ware und Marken im Namen (Chicken Nuggets,
-- Back-Camembert, Froop, Freshona, Hühnerfrikassee). Die Läufe setzen unbranded nicht mehr selbst
-- (store_brands.brand_type_for); hier geht der Bestand außerhalb der Liste auf „unknown“ zurück.
-- Außerdem übernimmt der Trigger aus 20261214240000 unbranded nur noch statt manufacturer/unknown, nie statt
-- private_label (Handelsmarke im Namen).

create or replace function public.price_observation_unbranded_from_article()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.article_id is not null
     and nullif(btrim(new.brand_name), '') is null
     and coalesce(new.brand_type, 'unknown') in ('manufacturer', 'unknown')
     and exists (select 1 from public.catalog_articles a where a.id = new.article_id and a.brand_type = 'unbranded') then
    new.brand_type := 'unbranded';
  end if;
  return new;
end;
$$;

revoke all on function public.price_observation_unbranded_from_article() from public, anon, authenticated;

update public.catalog_articles set brand_type = 'unknown'
where brand_type = 'unbranded'
  and id not in (
  'd5018512-d7be-59ef-84d6-6da4cbabc356', '2b5be44e-936f-53cf-ae68-f6dca86544c0', '63e33992-23ba-59ad-a455-3abeed6385bd',
  '07608edf-99e6-54dd-b0a0-19f2678fe33f', '0c8be375-270f-5551-87c4-a063747ac49b', '23e26de1-be5f-5fb5-bccc-69b3b1f7b55d',
  '4314b5dd-711f-5b39-9c72-41bb65fda852', '4be21a93-8d55-51ea-8d01-cf735e78f5a8', '6e507c45-96c6-573e-9e77-6b7563980d02',
  '706f5199-7c46-5e5f-9dcb-18fbf713831e', '809350f8-39ae-5de2-8431-ee2045d3ed10', '84230d99-3e61-536a-9fb6-c36f701ffc15',
  '8c2af368-ba01-5161-9b60-0f27be26a8b0', 'a5412dff-59de-5e48-84ec-fad9d8239264', 'a5ae57af-fb8b-5363-8663-b8a0f2748014',
  'a770c87a-d797-5fe7-a935-67da713cf103', 'a8888d15-1633-5a96-8c38-27255b64445d', 'b485aef5-27ac-5961-ad4e-f92a993069c4',
  'b52f569d-e0a6-5f50-8f9e-b2071ecfee3a', 'b755b922-6399-538c-a336-dfa10cfbd1f1', 'c230b689-af1d-5dcc-8db7-5266a0a42ffe',
  'd78fbd23-ac32-5c5c-995d-3fe5c7acd6d2', 'e7c62d42-62d4-5c59-89e1-d5ec228b8e79', 'eccfb8fa-f721-542d-833d-3a4cf19f032f',
  'f2027d2d-f5a2-550f-af71-55687f4b1f49', 'f558f101-e93a-5c0f-8517-86005c8b74db'
  );

update public.price_observations o set brand_type = 'unknown'
from public.catalog_articles a
where a.id = o.article_id
  and o.brand_type = 'unbranded'
  and a.brand_type <> 'unbranded';
