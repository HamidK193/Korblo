-- Suchtabelle (20261214170000, Dubletten 20261214200000): gleiche Artikel wie die Katalogsicht, has_price wie die
-- Sicht, dup_key wie catalog_dup_key, und die Trigger schreiben Preis-, Kategorie-, Namens- und Statusänderungen
-- nach. Der einmalige Vergleich alte gegen neue Suche steht in der Git-Geschichte dieser Datei. Alles wird
-- zurückgerollt.
begin;
-- Gleiche Artikel und gleiches „hat Preis“ wie die Katalogsicht.
do $chk$
declare missing int; extra int; price_diff int;
begin
  select count(*) into missing from public.catalog_articles a join public.products p on p.id = a.product_id
  where a.review_status = 'verified' and not exists (select 1 from public.catalog_search s where s.article_id = a.id);
  select count(*) into extra from public.catalog_search s
  where not exists (select 1 from public.catalog_articles a join public.products p on p.id = a.product_id
                    where a.id = s.article_id and a.review_status = 'verified');
  select count(*) into price_diff from public.public_catalog_articles v
  join public.catalog_search s on s.article_id = v.article_id
  where v.has_price is distinct from (s.price_days @> now());
  assert missing = 0 and extra = 0 and price_diff = 0
         and not exists (select 1 from public.catalog_search s
                         where s.dup_key is distinct from public.catalog_dup_key(
                           (select a.family_key from public.catalog_articles a where a.id = s.article_id),
                           (select a.name from public.catalog_articles a where a.id = s.article_id),
                           (select a.package from public.catalog_articles a where a.id = s.article_id))),
    format('Suchtabelle weicht ab: fehlend %s, zu viel %s, has_price anders %s', missing, extra, price_diff);
end
$chk$;

-- Trigger: Preis läuft ab → kein Preis mehr; Kategorie ändert sich → Tabelle folgt; neuer Name → Suchtext folgt.
do $trg$
declare art uuid; prod text; obs uuid;
begin
  select s.article_id, s.product_id into art, prod from public.catalog_search s
  where s.price_days @> now()
    and (select count(*) from public.price_observations po where po.article_id = s.article_id) = 1
  limit 1;
  select po.id into obs from public.price_observations po where po.article_id = art;
  update public.price_observations set valid_until = current_date - 1, valid_from = null where id = obs;
  assert not (select price_days @> now() from public.catalog_search where article_id = art), 'Preis-Trigger';
  update public.products set category = 'Testkategorie' where id = prod;
  assert (select category from public.catalog_search where article_id = art) = 'Testkategorie', 'Produkt-Trigger';
  update public.catalog_articles set name = 'Zzqtest Artikel' where id = art;
  assert (select haystack from public.catalog_search where article_id = art) like 'zzqtest artikel%', 'Artikel-Trigger';
  update public.catalog_articles set review_status = 'needs_review' where id = art;
  assert not exists (select 1 from public.catalog_search where article_id = art), 'Prüfstatus-Trigger';
end
$trg$;
rollback;
