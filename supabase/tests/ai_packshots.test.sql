-- Checks for AI packshots (migration 20261208170000_ai_packshots): everyone can read approved
-- packshots, only service_role writes them, and an approved packshot replaces the article image
-- in the public catalog with image_ai = true as an own image by Korblo (16.12.2026). All writes roll back.
-- Built-in assertions only, so it runs without pgTAP, e.g. via psql or MCP execute_sql.
begin;
do $test$
declare
  art public.public_catalog_articles;
  after public.public_catalog_articles;
begin
  -- 1. Static: read for everyone, write only for service_role; public bucket for JPEGs.
  assert has_table_privilege('anon', 'public.ai_packshots', 'select'), 'anon must read packshots';
  assert not has_table_privilege('anon', 'public.ai_packshots', 'insert'), 'anon must not write packshots';
  assert not has_table_privilege('authenticated', 'public.ai_packshots', 'update'), 'users must not change packshots';
  assert has_table_privilege('service_role', 'public.ai_packshots', 'insert'), 'service_role writes packshots';
  assert (select public from storage.buckets where id = 'packshots'), 'packshots bucket must be public';

  -- 2. A verified article with a GTIN gets the packshot in place of its image.
  select * into art from public.public_catalog_articles where gtin ~ '^[0-9]{8,14}$' limit 1;
  assert art.article_id is not null, 'catalog has no article with a GTIN';
  assert art.image_ai is false or art.image_ai is true, 'image_ai column missing';
  insert into public.ai_packshots (gtin, image_url, thumb_url, reference_url, model)
  values (art.gtin, 'https://example.invalid/p.jpg', 'https://example.invalid/p-400.jpg',
          'https://images.openfoodfacts.org/x.jpg', 'flux2-klein-4b')
  on conflict (gtin) do update set image_url = excluded.image_url, thumb_url = excluded.thumb_url;

  set local role anon;
  select * into after from public.catalog_page(art.gtin) c where c.article_id = art.article_id;
  assert after.image_ai, 'packshot not marked as AI image';
  assert after.image_url = 'https://example.invalid/p.jpg', 'packshot does not replace the image';
  assert after.image_thumb_url = 'https://example.invalid/p-400.jpg', 'packshot thumbnail missing';
  -- KI-Bilder sind eigene Bilder (16.12.2026): die Vorlage ist nur Referenz.
  assert after.image_license = 'Eigenes Bild', 'packshot licence must be Eigenes Bild';
  assert after.image_attribution = 'Korblo', 'packshot author must be Korblo';
  assert after.image_source_url = 'https://korblo.de/#datenquellen', 'packshot must not name a photo source';
  reset role;
end
$test$;
rollback;
