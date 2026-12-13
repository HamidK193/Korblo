-- Checks for migration 20261213150000_mirrored_photos_and_crates: a reviewed photo shows our copy while
-- the copy belongs to exactly that photo (else the original), with the original licence and author;
-- a crate image (neutral_packshots.source_gtin, link reason 'kasten') is a real photo with the licence of
-- its source bottle, not an AI image; a 'kasten' link names only a crate image. All writes roll back.
-- Built-in assertions only, so it runs without pgTAP, e.g. via psql or MCP execute_sql.
begin;
do $test$
declare
  target uuid;
  after public.public_catalog_articles;
  rejected boolean;
begin
  insert into public.off_products (gtin, name, image_url, image_thumb_url, image_license, image_attribution,
                                   image_reviewed, source_url, image_mirror_url, image_mirror_thumb_url,
                                   image_mirror_source)
  values ('00000000000031', 'Testprodukt', 'https://example.invalid/p.full.jpg', 'https://example.invalid/p.200.jpg',
          'CC BY-SA 3.0', 'Open Food Facts contributors', true, 'https://world.openfoodfacts.org/product/00000000000031',
          'https://mirror.invalid/off/31.jpg', 'https://mirror.invalid/off/31-400.jpg',
          'https://example.invalid/p.full.jpg');

  select c.article_id into target from public.public_catalog_articles c
  where c.image_url is null and c.gtin is null
    and not exists (select 1 from public.article_packshot_links l where l.article_id = c.article_id)
  limit 1;
  assert target is not null, 'catalog has no verified article without image, GTIN and link';
  insert into public.article_packshot_links (article_id, photo_gtin, reason)
  values (target, '00000000000031', 'gleiches_produkt');

  -- 1. The copy shows while it belongs to the reviewed photo; licence and author stay.
  set local role anon;
  select * into after from public.public_catalog_articles c where c.article_id = target;
  assert after.image_url = 'https://mirror.invalid/off/31.jpg', 'mirrored photo does not show';
  assert after.image_thumb_url = 'https://mirror.invalid/off/31-400.jpg', 'mirrored thumbnail missing';
  assert not after.image_ai, 'a mirrored photo is not an AI image';
  assert after.image_license = 'CC BY-SA 3.0', 'mirrored photo licence missing';
  assert after.image_attribution = 'Open Food Facts contributors', 'mirrored photo author missing';
  assert after.image_source_url = 'https://world.openfoodfacts.org/product/00000000000031',
    'mirrored photo must point to its product page';
  reset role;

  -- 2. A copy of another photo is ignored: the reviewed original shows.
  update public.off_products set image_mirror_source = 'https://example.invalid/old.full.jpg'
  where gtin = '00000000000031';
  set local role anon;
  select * into after from public.public_catalog_articles c where c.article_id = target;
  assert after.image_url = 'https://example.invalid/p.full.jpg', 'stale copy must not show';
  reset role;

  -- 3. A copy needs all three columns.
  begin
    rejected := false;
    update public.off_products set image_mirror_thumb_url = null where gtin = '00000000000031';
  exception when check_violation then
    rejected := true;
  end;
  assert rejected, 'a copy without thumbnail must be rejected';

  -- 4. A crate image is a real photo with the licence of its source bottle.
  insert into public.neutral_packshots (key, image_url, thumb_url, model, source_gtin)
  values ('kasten_test_12x1l', 'https://mirror.invalid/kasten.jpg', 'https://mirror.invalid/kasten-400.jpg',
          'kasten-foto', '00000000000031');
  update public.article_packshot_links set photo_gtin = null, neutral_key = 'kasten_test_12x1l', reason = 'kasten'
  where article_id = target;
  set local role anon;
  select * into after from public.public_catalog_articles c where c.article_id = target;
  assert after.image_url = 'https://mirror.invalid/kasten.jpg', 'crate image does not show';
  assert after.image_thumb_url = 'https://mirror.invalid/kasten-400.jpg', 'crate thumbnail missing';
  assert not after.image_ai, 'a crate image is not an AI image';
  assert after.image_license = 'CC BY-SA 3.0', 'crate image licence missing';
  assert after.image_attribution = 'Open Food Facts contributors', 'crate image author missing';
  assert after.image_source_url = 'https://world.openfoodfacts.org/product/00000000000031',
    'crate image must point to its source bottle';
  reset role;

  -- 5. A 'kasten' link names a crate image and nothing else.
  begin
    rejected := false;
    update public.article_packshot_links set photo_gtin = '00000000000031' where article_id = target;
  exception when check_violation then
    rejected := true;
  end;
  assert rejected, 'a kasten link with photo_gtin must be rejected';
end
$test$;
rollback;
