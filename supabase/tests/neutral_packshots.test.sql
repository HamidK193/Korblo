-- Checks for neutral packshots (migration 20261210010000_neutral_packshots): everyone can read them,
-- only service_role writes them, a link with reason 'neutral' shows the neutral image as an AI image
-- with Korblo as author, a link targets either a GTIN or a neutral image, and removing the neutral
-- image removes its links. All writes roll back.
-- Built-in assertions only, so it runs without pgTAP, e.g. via psql or MCP execute_sql.
begin;
do $test$
declare
  target uuid;
  after public.public_catalog_articles;
  rejected boolean;
begin
  -- 1. Static: read for everyone, write only for service_role.
  assert has_table_privilege('anon', 'public.neutral_packshots', 'select'), 'anon must read neutral packshots';
  assert not has_table_privilege('anon', 'public.neutral_packshots', 'insert'), 'anon must not write them';
  assert not has_table_privilege('authenticated', 'public.neutral_packshots', 'update'), 'users must not change them';
  assert has_table_privilege('service_role', 'public.neutral_packshots', 'insert'), 'service_role writes them';

  insert into public.neutral_packshots (key, image_url, thumb_url, model)
  values ('test_clementinen', 'https://example.invalid/n.jpg', 'https://example.invalid/n-400.jpg', 'flux2-klein-4b');

  -- 2. A verified article without any image shows the linked neutral image.
  select c.article_id into target from public.public_catalog_articles c
  where c.image_url is null and c.gtin is null
  limit 1;
  assert target is not null, 'catalog has no verified article without image and GTIN';
  insert into public.article_packshot_links (article_id, neutral_key, reason)
  values (target, 'test_clementinen', 'neutral');

  set local role anon;
  select * into after from public.public_catalog_articles c where c.article_id = target;
  assert after.image_url = 'https://example.invalid/n.jpg', 'neutral image missing';
  assert after.image_thumb_url = 'https://example.invalid/n-400.jpg', 'neutral thumbnail missing';
  assert after.image_ai, 'neutral image must count as AI image';
  assert after.image_attribution = 'Korblo', 'neutral image author must be Korblo';
  assert after.image_license = 'Eigenes Bild', 'neutral image licence missing';
  assert after.image_source_url like 'https://%', 'neutral image source page missing';
  reset role;

  -- 3. A link targets a GTIN or a neutral image, never both or neither.
  begin
    update public.article_packshot_links set reason = 'sorte' where article_id = target;
    rejected := false;
  exception when check_violation then
    rejected := true;
  end;
  assert rejected, 'a neutral link must not use reason sorte';

  -- 4. Removing the neutral image removes its links.
  delete from public.neutral_packshots where key = 'test_clementinen';
  assert not exists (select 1 from public.article_packshot_links where article_id = target),
    'links must go with their neutral image';
end
$test$;
rollback;
