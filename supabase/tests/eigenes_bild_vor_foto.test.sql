-- Checks for migration 20261220090000_eigenes_bild_vor_foto: an 'eigenes_bild' link wins over a reviewed photo
-- and over an older AI image at the barcode (ai_packshots), with thumbnail, source, licence, author and image_ai
-- of the own image. Articles without such a link keep their image. All writes roll back.
-- Built-in assertions only, so it runs without pgTAP (db-sql-check.yml, psql or MCP execute_sql).
begin;
do $test$
declare
  photo_target uuid;
  ai_target uuid;
  control uuid;
  control_before public.public_catalog_articles;
  after public.public_catalog_articles;
begin
  -- An article that shows a reviewed photo and has no link yet.
  select c.article_id into photo_target from public.public_catalog_articles c
  where c.image_url is not null and not c.image_ai and c.image_license <> 'Eigenes Bild'
    and not exists (select 1 from public.article_packshot_links l where l.article_id = c.article_id)
  order by c.article_id limit 1;
  assert photo_target is not null, 'catalog has no article with a reviewed photo and without link';

  -- An article whose barcode has an older AI image and that has no link yet.
  select c.article_id into ai_target from public.public_catalog_articles c
  where exists (select 1 from public.ai_packshots g where g.gtin = c.gtin)
    and not exists (select 1 from public.article_packshot_links l where l.article_id = c.article_id)
  order by c.article_id limit 1;
  assert ai_target is not null, 'catalog has no article with an AI image at its barcode and without link';

  -- A second photo article that stays untouched.
  select c.article_id into control from public.public_catalog_articles c
  where c.image_url is not null and not c.image_ai and c.article_id <> photo_target
    and not exists (select 1 from public.article_packshot_links l where l.article_id = c.article_id)
  order by c.article_id limit 1;
  select * into control_before from public.public_catalog_articles c where c.article_id = control;

  insert into public.neutral_packshots (key, image_url, thumb_url, model)
  values ('vorrang_foto_test', 'https://own.invalid/foto.jpg', 'https://own.invalid/foto-400.jpg', 'imagegen'),
         ('vorrang_ki_test', 'https://own.invalid/ki.jpg', 'https://own.invalid/ki-400.jpg', 'imagegen');
  insert into public.article_packshot_links (article_id, neutral_key, reason)
  values (photo_target, 'vorrang_foto_test', 'eigenes_bild'),
         (ai_target, 'vorrang_ki_test', 'eigenes_bild');

  set local role anon;

  -- 1. Own image wins over the reviewed photo.
  select * into after from public.public_catalog_articles c where c.article_id = photo_target;
  assert after.image_url = 'https://own.invalid/foto.jpg', 'own image must win over the reviewed photo';
  assert after.image_thumb_url = 'https://own.invalid/foto-400.jpg', 'thumbnail must come from the own image';
  assert after.image_ai, 'an own image is an AI image';
  assert after.image_license = 'Eigenes Bild', 'licence must be Eigenes Bild';
  assert after.image_attribution = 'Korblo', 'author must be Korblo';
  assert after.image_source_url = 'https://korblo.de/#datenquellen', 'own image must not name the photo source';

  -- 2. Own image wins over an older AI image at the barcode.
  select * into after from public.public_catalog_articles c where c.article_id = ai_target;
  assert after.image_url = 'https://own.invalid/ki.jpg', 'own image must win over the AI image at the barcode';
  assert after.image_thumb_url = 'https://own.invalid/ki-400.jpg', 'thumbnail must come from the own image';
  assert after.image_license = 'Eigenes Bild' and after.image_attribution = 'Korblo', 'own image credit wrong';

  -- 3. Search returns the same image (catalog_page uses the view's row type).
  assert exists (select 1 from public.catalog_page(photo_target::text) c
                 where c.article_id = photo_target and c.image_url = 'https://own.invalid/foto.jpg'),
    'catalog_page must return the own image';

  -- 4. Articles without an own image keep their photo, licence and author.
  if control is not null then
    select * into after from public.public_catalog_articles c where c.article_id = control;
    assert after.image_url is not distinct from control_before.image_url
       and after.image_thumb_url is not distinct from control_before.image_thumb_url
       and after.image_license is not distinct from control_before.image_license
       and after.image_attribution is not distinct from control_before.image_attribution
       and after.image_ai = control_before.image_ai,
      'an article without own image must keep its photo';
  end if;

  -- 5. One row per article: the extra join must not duplicate rows.
  assert (select count(*) from public.public_catalog_articles c where c.article_id in (photo_target, ai_target)) = 2,
    'own image join duplicated rows';
  reset role;
end
$test$;
rollback;
