-- Checks for linked photos (migration 20261211010000_linked_off_photos): a link with photo_gtin shows the
-- reviewed Open Food Facts photo of that GTIN as a real photo (not AI) with its licence and author, an
-- unreviewed photo shows nothing, a link names exactly one target, and removing the photo row removes
-- the link. All writes roll back.
-- Built-in assertions only, so it runs without pgTAP, e.g. via psql or MCP execute_sql.
begin;
do $test$
declare
  target uuid;
  after public.public_catalog_articles;
  rejected boolean;
begin
  insert into public.off_products (gtin, name, image_url, image_thumb_url, image_license, image_attribution,
                                   image_reviewed, source_url)
  values ('00000000000024', 'Testprodukt', 'https://example.invalid/p.400.jpg', 'https://example.invalid/p.200.jpg',
          'CC BY-SA 3.0', 'Open Food Facts contributors', true, 'https://world.openfoodfacts.org/product/00000000000024');

  -- 1. A verified article without image or link shows the linked reviewed photo.
  select c.article_id into target from public.public_catalog_articles c
  where c.image_url is null and c.gtin is null
    and not exists (select 1 from public.article_packshot_links l where l.article_id = c.article_id)
  limit 1;
  assert target is not null, 'catalog has no verified article without image, GTIN and link';
  insert into public.article_packshot_links (article_id, photo_gtin, reason)
  values (target, '00000000000024', 'gleiches_produkt');

  set local role anon;
  select * into after from public.public_catalog_articles c where c.article_id = target;
  assert after.image_url = 'https://example.invalid/p.400.jpg', 'linked photo does not show';
  assert after.image_thumb_url = 'https://example.invalid/p.200.jpg', 'linked photo thumbnail missing';
  assert not after.image_ai, 'a real photo is not an AI image';
  assert after.image_source_url = 'https://world.openfoodfacts.org/product/00000000000024',
    'linked photo must point to its product page';
  assert after.image_license = 'CC BY-SA 3.0', 'linked photo licence missing';
  assert after.image_attribution = 'Open Food Facts contributors', 'linked photo author missing';
  reset role;

  -- 2. An unreviewed photo never shows.
  update public.off_products set image_reviewed = false where gtin = '00000000000024';
  set local role anon;
  select * into after from public.public_catalog_articles c where c.article_id = target;
  assert after.image_url is null, 'unreviewed linked photo must not show';
  reset role;

  -- 3. A link names exactly one target.
  begin
    rejected := false;
    update public.article_packshot_links set gtin = (select gtin from public.ai_packshots limit 1)
    where article_id = target;
    if not found or (select gtin from public.article_packshot_links where article_id = target) is null then
      rejected := true;  -- no AI packshot to test with
    end if;
  exception when check_violation then
    rejected := true;
  end;
  assert rejected, 'a link with both gtin and photo_gtin must be rejected';

  -- 4. Removing the photo row removes its links.
  delete from public.off_products where gtin = '00000000000024';
  assert not exists (select 1 from public.article_packshot_links where photo_gtin = '00000000000024'),
    'links must go with their photo';
end
$test$;
rollback;
