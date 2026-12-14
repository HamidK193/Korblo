-- Preise ohne Marke übernehmen „unbranded“ vom Artikel (20261214240000). Alles wird zurückgerollt.
begin;
do $$
declare
  obs uuid;
  art uuid;
  kept text;
begin
  -- Wild-Bratwurst (Aldi Nord): Artikel unbranded, kaufDA schreibt manufacturer → bleibt unbranded.
  select o.id, o.article_id into obs, art
  from public.price_observations o
  join public.catalog_articles a on a.id = o.article_id
  where a.brand_type = 'unbranded' and nullif(btrim(o.brand_name), '') is null
  limit 1;
  if obs is null then
    raise exception 'FEHLER: keine Beobachtung zu einem unbranded-Artikel';
  end if;
  update public.price_observations set brand_type = 'manufacturer' where id = obs;
  select brand_type into kept from public.price_observations where id = obs;
  if kept <> 'unbranded' then
    raise exception 'FEHLER: ohne Marke wurde % statt unbranded', kept;
  end if;

  -- Mit Markennamen bleibt der gelieferte Typ.
  update public.price_observations set brand_name = 'Testmarke', brand_type = 'manufacturer' where id = obs;
  select brand_type into kept from public.price_observations where id = obs;
  if kept <> 'manufacturer' then
    raise exception 'FEHLER: mit Marke wurde % statt manufacturer', kept;
  end if;

  -- Artikel mit anderem Typ: nichts ändern.
  select o.id into obs
  from public.price_observations o
  join public.catalog_articles a on a.id = o.article_id
  where a.brand_type = 'manufacturer' and nullif(btrim(o.brand_name), '') is null
  limit 1;
  if obs is not null then
    update public.price_observations set brand_type = 'manufacturer' where id = obs;
    select brand_type into kept from public.price_observations where id = obs;
    if kept <> 'manufacturer' then
      raise exception 'FEHLER: Herstellerartikel wurde %', kept;
    end if;
  end if;

  raise exception 'OK: beobachtung_unbranded 3 Prüfungen bestanden (Ergebnis über raise, alles zurückgerollt)';
end;
$$;
rollback;
