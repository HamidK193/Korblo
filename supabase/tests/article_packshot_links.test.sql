-- Checks for packshot links (migration 20261210000000_article_packshot_links): everyone can read
-- the links, only service_role writes them, a linked article shows the packshot of the linked
-- GTIN in the public catalog, an article's own packshot wins over a link, and removing the
-- packshot removes the link. All writes roll back.
-- Built-in assertions only, so it runs without pgTAP, e.g. via psql or MCP execute_sql.
begin;
do $test$
declare
  target uuid;
  own_article uuid;
  own_image text;
  after public.public_catalog_articles;
begin
  -- 1. Static: read for everyone, write only for service_role.
  assert has_table_privilege('anon', 'public.article_packshot_links', 'select'), 'anon must read links';
  assert not has_table_privilege('anon', 'public.article_packshot_links', 'insert'), 'anon must not write links';
  assert not has_table_privilege('authenticated', 'public.article_packshot_links', 'update'),
    'users must not change links';
  assert has_table_privilege('service_role', 'public.article_packshot_links', 'insert'), 'service_role writes links';

  insert into public.ai_packshots (gtin, image_url, thumb_url, reference_url, model)
  values ('00000000000017', 'https://example.invalid/l.jpg', 'https://example.invalid/l-400.jpg',
          'https://images.openfoodfacts.org/x.jpg', 'flux2-klein-4b')
  on conflict (gtin) do update set image_url = excluded.image_url, thumb_url = excluded.thumb_url;

  -- 2. A verified article without its own packshot shows the linked one.
  select a.id into target from public.catalog_articles a
  where a.review_status = 'verified'
    and not exists (select 1 from public.ai_packshots x where x.gtin = a.gtin)
  order by (a.gtin is null) desc
  limit 1;
  assert target is not null, 'catalog has no verified article without a packshot';
  insert into public.article_packshot_links (article_id, gtin, reason) values (target, '00000000000017', 'sorte');

  set local role anon;
  select * into after from public.public_catalog_articles c where c.article_id = target;
  assert after.image_ai, 'linked packshot not marked as AI image';
  assert after.image_url = 'https://example.invalid/l.jpg', 'linked packshot does not replace the image';
  assert after.image_thumb_url = 'https://example.invalid/l-400.jpg', 'linked packshot thumbnail missing';
  assert after.image_source_url = 'https://world.openfoodfacts.org/product/00000000000017',
    'linked packshot must point to the source product';
  assert after.image_license = 'CC BY-SA 3.0', 'linked packshot licence missing';
  reset role;

  -- 3. An article's own packshot wins over a link.
  select a.id, x.image_url into own_article, own_image
  from public.catalog_articles a join public.ai_packshots x on x.gtin = a.gtin
  where a.review_status = 'verified' and x.gtin <> '00000000000017'
  limit 1;
  if own_article is not null then
    insert into public.article_packshot_links (article_id, gtin, reason) values (own_article, '00000000000017', 'sorte');
    set local role anon;
    select * into after from public.public_catalog_articles c where c.article_id = own_article;
    assert after.image_url = own_image, 'own packshot must win over a link';
    reset role;
  end if;

  -- 4. Removing the packshot removes its links.
  delete from public.ai_packshots where gtin = '00000000000017';
  assert not exists (select 1 from public.article_packshot_links where gtin = '00000000000017'),
    'links must go with their packshot';
end
$test$;
rollback;
