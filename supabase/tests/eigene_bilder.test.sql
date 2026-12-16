-- Checks for own images (migration 20261216100000_eigene_bilder): an 'eigenes_bild' link shows the own
-- render of exactly this article from neutral_packshots (no source_gtin) as an AI image by Korblo without a
-- photo source, and always names an image. All writes roll back.
-- Built-in assertions only, so it runs without pgTAP, e.g. via psql or MCP execute_sql.
begin;
do $test$
declare
  target uuid;
  after public.public_catalog_articles;
  rejected boolean;
begin
  select c.article_id into target from public.public_catalog_articles c
  where c.image_url is null and c.gtin is null
    and not exists (select 1 from public.article_packshot_links l where l.article_id = c.article_id)
  limit 1;
  assert target is not null, 'catalog has no verified article without image, GTIN and link';

  insert into public.neutral_packshots (key, image_url, thumb_url, model)
  values ('eigen_test', 'https://own.invalid/e.jpg', 'https://own.invalid/e-400.jpg', 'flux2-klein-4b');
  insert into public.article_packshot_links (article_id, neutral_key, reason)
  values (target, 'eigen_test', 'eigenes_bild');

  -- 1. The own image shows, as an AI image by Korblo without photo source.
  set local role anon;
  select * into after from public.public_catalog_articles c where c.article_id = target;
  assert after.image_url = 'https://own.invalid/e.jpg', 'own image does not show';
  assert after.image_thumb_url = 'https://own.invalid/e-400.jpg', 'own image thumbnail missing';
  assert after.image_ai, 'an own image is an AI image';
  assert after.image_license = 'Eigenes Bild', 'own image licence wrong';
  assert after.image_attribution = 'Korblo', 'own image author wrong';
  assert after.image_source_url = 'https://korblo.de/#datenquellen', 'own image must not name a photo source';
  reset role;

  -- 2. An 'eigenes_bild' link always names an own image.
  begin
    rejected := false;
    update public.article_packshot_links set neutral_key = null where article_id = target;
  exception when check_violation then
    rejected := true;
  end;
  assert rejected, 'an eigenes_bild link without image must be rejected';
end
$test$;
rollback;
