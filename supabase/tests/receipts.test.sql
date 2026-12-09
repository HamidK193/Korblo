-- Checks for receipt scanning (migration 20261209190000_receipts). Fixture rows are rolled back.
-- Built-in assertions only (psql or MCP execute_sql). The line rules are also covered in Python
-- (backend/jobs/test_receipt_lines.py), including a parity check of the SQL patterns.
begin;
do $test$
declare
  u1 uuid := gen_random_uuid();
  u2 uuid := gen_random_uuid();
  art record;
  photo text;
  photo2 text;
  preview jsonb;
  item jsonb;
  receipt uuid;
  result jsonb;
  failed boolean;
  art_key_length integer;
  today date := (now() at time zone 'Europe/Berlin')::date;
  lines text[] := array[
    'Lidl', 'Musterstraße 12', '70173 Stuttgart', 'EUR',
    'Milbona Joghurt Natur 0,39 A', 'Bananen 1,13 A', '0,756 kg x 1,49 EUR/kg',
    'Pfandartikel 0,25 EUR 0,25 B *', 'Butter 2 x 1,79 3,58 A', 'Lidl Plus Rabatt -0,30 A',
    'zu zahlen 4,80', 'Bar 10,00', to_char(today, 'DD.MM.YY') || ' 18:23'];
begin
  insert into auth.users (id, aud, role, email)
  values (u1, 'authenticated', 'authenticated', u1 || '@test.invalid'),
         (u2, 'authenticated', 'authenticated', u2 || '@test.invalid');
  select a.id, a.product_id, a.name into art from public.catalog_articles a where a.review_status = 'verified' limit 1;
  assert art.id is not null, 'fixture article missing';
  art_key_length := char_length((select search_key from private.receipt_line_key(art.name)));
  photo := u1::text || '/' || gen_random_uuid()::text || '.jpg';
  photo2 := u1::text || '/' || gen_random_uuid()::text || '.jpg';
  insert into storage.objects (bucket_id, name) values ('receipt-photos', photo), ('receipt-photos', photo2);

  -- Static
  assert (select relrowsecurity from pg_class where oid = 'public.receipts'::regclass), 'RLS off receipts';
  assert (select relrowsecurity from pg_class where oid = 'public.receipt_items'::regclass), 'RLS off items';
  assert (select relrowsecurity from pg_class where oid = 'public.receipt_aliases'::regclass), 'RLS off aliases';
  assert not has_table_privilege('anon', 'public.receipts', 'select,insert,update,delete'), 'anon access';
  assert not has_table_privilege('authenticated', 'public.receipts', 'insert,update,delete'), 'client writes receipts';
  assert not has_table_privilege('authenticated', 'public.receipt_items', 'insert,update,delete'), 'client writes items';
  assert not has_table_privilege('authenticated', 'public.receipt_aliases', 'select,insert,update,delete'), 'aliases open';
  assert not has_column_privilege('authenticated', 'public.receipts', 'photo_path', 'select'), 'photo_path readable';
  assert not has_column_privilege('authenticated', 'public.receipts', 'review_note', 'select'), 'review_note readable';
  assert not has_function_privilege('anon', 'public.receipt_preview(text[],text)', 'execute'), 'anon preview';
  assert not has_function_privilege('anon', 'public.submit_receipt(jsonb)', 'execute'), 'anon submit';
  assert not has_function_privilege('authenticated', 'public.review_receipt(uuid,text,text,text)', 'execute'), 'review open';
  assert not has_function_privilege('authenticated', 'public.receipt_review_items(uuid)', 'execute'), 'review items open';
  assert not has_function_privilege('authenticated', 'private.receipt_parse(text[],date)', 'execute'), 'parser open';
  assert not (select public from storage.buckets where id = 'receipt-photos'), 'bucket public';

  -- Normalisation and parser (no catalogue needed)
  assert private.receipt_fold('JA! H-MILCH 3,5%') = 'ja h milch 35', 'fold';
  assert private.receipt_fold('KAESE') = private.receipt_fold('Käse'), 'umlaut fold';
  assert (select search_key from private.receipt_line_key('Saskia Mineralw.still 6x1,5L')) = 'saskia mineralwasser still',
    'line key';
  assert (select size_total from private.receipt_line_key('Saskia Mineralw.still 6x1,5L')) = 9000, 'size total';
  assert private.receipt_package_total('{"total": "1E+3"}') = 1000, 'package total exponent';
  result := private.receipt_parse(lines, today);
  assert result ->> 'retailer_key' = 'lidl', 'retailer: ' || result::text;
  assert (result ->> 'purchased_on')::date = today, 'date: ' || result::text;
  assert jsonb_array_length(result -> 'items') = 3, 'items: ' || result::text;
  assert (result -> 'items' -> 1 ->> 'is_weighed')::boolean, 'weight line';
  assert (result -> 'items' -> 1 ->> 'quantity')::numeric = 0.756, 'weight quantity';
  assert (result -> 'items' -> 2 ->> 'name') = 'Butter', 'inline quantity name';
  assert (result -> 'items' -> 2 ->> 'quantity')::numeric = 2, 'inline quantity';
  assert (result -> 'items' -> 2 ->> 'unit_price')::numeric = 1.79, 'inline unit price';
  assert (result -> 'items' -> 2 ->> 'discount')::numeric = 0.30, 'discount';
  assert exists (select 1 from jsonb_array_elements(result -> 'skipped') s
                 where s ->> 'reason' = 'deposit'), 'deposit not skipped';
  result := private.receipt_parse(array['ALDI SÜD', '2 x 0,89', 'Zitronen 1,78 A', 'Gurke', '0,69 A',
                                        'Quark 0,99 A', 'Storno Quark -0,99 A', 'Summe 2,47'], today);
  assert result ->> 'retailer_key' = 'aldi_sued', 'aldi';
  assert jsonb_array_length(result -> 'items') = 2, 'aldi items: ' || result::text;
  assert (result -> 'items' -> 0 ->> 'quantity')::numeric = 2, 'quantity line before item';
  assert (result -> 'items' -> 1 ->> 'name') = 'Gurke', 'name line + price line';

  -- Preview as user
  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated', 'is_anonymous', false)::text, true);
  set local role authenticated;
  preview := public.receipt_preview(lines);
  assert preview ->> 'retailer_id' = 'lidl', 'preview retailer';
  assert jsonb_array_length(preview -> 'items') = 3, 'preview items';
  assert jsonb_typeof(preview -> 'items' -> 0 -> 'candidates') = 'array', 'candidates missing';
  preview := public.receipt_preview(array[art.name || ' 1,99 A']);
  -- Ties at the top are possible (same name, other size), so only check that something matches well.
  assert art_key_length < 3
      or (preview -> 'items' -> 0 -> 'candidates' -> 0 ->> 'score')::numeric >= 0.5,
    'nothing suggested for an article''s own name: ' || preview::text;

  failed := false;
  begin
    perform public.receipt_preview(array_fill('x'::text, array[201]));
  exception when others then failed := sqlerrm = 'invalid_field:lines';
  end;
  assert failed, '201 lines accepted';

  -- Submit
  receipt := public.submit_receipt(jsonb_build_object(
    'retailer_id', 'lidl', 'purchased_on', today, 'photo_path', photo,
    'items', jsonb_build_array(
      jsonb_build_object('line_text', art.name || ' 2 x 1,79 3,58 A', 'name', art.name, 'quantity', 2,
                         'unit_price', 1.79, 'discount', 0.30, 'discount_text', 'Lidl Plus Rabatt',
                         'article_id', art.id),
      jsonb_build_object('line_text', 'Unbekannt 0,99 A', 'name', 'Unbekannt', 'quantity', 1, 'unit_price', 0.99))));
  assert receipt is not null, 'receipt not stored';
  assert (select count(*) from public.receipts) = 1, 'own receipt not readable';
  assert (select count(*) from public.receipt_items) = 2, 'own items not readable';

  failed := false;
  begin
    perform public.submit_receipt(jsonb_build_object('purchased_on', today, 'photo_path', photo,
      'items', jsonb_build_array(jsonb_build_object('name', 'X', 'unit_price', 1))));
  exception when others then failed := sqlerrm = 'duplicate';
  end;
  assert failed, 'photo reused';

  failed := false;
  begin
    perform public.submit_receipt(jsonb_build_object('purchased_on', today - 31, 'photo_path', photo2,
      'items', jsonb_build_array(jsonb_build_object('name', 'X', 'unit_price', 1))));
  exception when others then failed := sqlerrm = 'invalid_field:purchased_on';
  end;
  assert failed, 'old receipt accepted';

  failed := false;
  begin
    perform public.submit_receipt(jsonb_build_object('purchased_on', today + 1, 'photo_path', photo2,
      'items', jsonb_build_array(jsonb_build_object('name', 'X', 'unit_price', 1))));
  exception when others then failed := sqlerrm = 'invalid_field:purchased_on';
  end;
  assert failed, 'future receipt accepted';

  failed := false;
  begin
    perform public.submit_receipt(jsonb_build_object('purchased_on', today, 'photo_path', photo2,
      'items', jsonb_build_array(jsonb_build_object('name', 'X', 'unit_price', 250))));
  exception when others then failed := sqlerrm = 'invalid_field:items.1.unit_price';
  end;
  assert failed, 'price 250 accepted';

  failed := false;
  begin
    perform public.submit_receipt(jsonb_build_object('purchased_on', today, 'photo_path', photo2,
      'items', jsonb_build_array(jsonb_build_object('name', 'X', 'unit_price', 1, 'quantity', 1.5))));
  exception when others then failed := sqlerrm = 'invalid_field:items.1.quantity';
  end;
  assert failed, 'fractional pieces accepted';

  failed := false;
  begin
    perform public.submit_receipt(jsonb_build_object('purchased_on', today,
      'photo_path', u1::text || '/' || gen_random_uuid()::text || '.jpg',
      'items', jsonb_build_array(jsonb_build_object('name', 'X', 'unit_price', 1))));
  exception when others then failed := sqlerrm = 'photo_missing';
  end;
  assert failed, 'missing photo accepted';

  failed := false;
  begin
    perform public.submit_receipt(jsonb_build_object('purchased_on', today,
      'photo_path', u2::text || '/' || gen_random_uuid()::text || '.jpg',
      'items', jsonb_build_array(jsonb_build_object('name', 'X', 'unit_price', 1))));
  exception when others then failed := sqlerrm = 'invalid_field:photo_path';
  end;
  assert failed, 'foreign photo folder accepted';

  -- Other users see nothing
  perform set_config('request.jwt.claims', json_build_object('sub', u2, 'role', 'authenticated', 'is_anonymous', false)::text, true);
  assert (select count(*) from public.receipts) = 0, 'foreign receipt visible';
  assert (select count(*) from public.receipt_items) = 0, 'foreign items visible';

  -- Anonymous sessions are rejected
  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated', 'is_anonymous', true)::text, true);
  failed := false;
  begin
    perform public.receipt_preview(array['Milch 0,99 A']);
  exception when others then failed := sqlerrm = 'login_required';
  end;
  assert failed, 'anonymous preview accepted';

  -- Rate limit: 10 receipts per day
  reset role;
  insert into public.receipts (user_id, purchased_on)
  select u1, today from generate_series(1, 9);
  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated', 'is_anonymous', false)::text, true);
  set local role authenticated;
  failed := false;
  begin
    perform public.submit_receipt(jsonb_build_object('purchased_on', today, 'photo_path', photo2,
      'items', jsonb_build_array(jsonb_build_object('name', 'Brot', 'unit_price', 1.99))));
  exception when others then failed := sqlerrm = 'rate_limited';
  end;
  assert failed, 'daily limit missing';

  -- Review: accepted → observation (regular shelf price before discount), alias, unknown item rejected
  reset role;
  set local role service_role;
  result := public.review_receipt(receipt, 'accepted', 'Foto passt', 'test');
  assert result ->> 'observations' = '1' and result ->> 'rejected_items' = '1', 'review result: ' || result::text;
  assert exists (
    select 1 from public.price_observations o
    join public.receipt_items i on i.observation_id = o.id
    where i.receipt_id = receipt and o.source = 'Kassenbon' and o.offer_type = 'regular'
      and o.price = 1.79 and o.regular_price is null and o.price_basis = 'pack' and o.country_code = 'DE'
      and o.confidence = 0.75 and o.is_public and o.source_ref = i.id::text
      and o.observed_at <= now()), 'observation wrong';
  assert (select status from public.receipts where id = receipt) = 'accepted', 'receipt not accepted';
  assert (select count(*) from public.receipt_items where receipt_id = receipt and status = 'rejected') = 1,
    'item without article not rejected';
  assert exists (select 1 from public.receipt_aliases
                 where retailer_id = 'lidl' and line_key = private.receipt_fold(art.name) and article_id = art.id),
    'alias missing';
  assert jsonb_array_length(public.receipt_review_items(receipt)) = 2, 'review items';

  failed := false;
  begin
    perform public.review_receipt(receipt, 'rejected', null, 'test');
  exception when others then failed := true;
  end;
  assert failed, 'reviewed twice';

  -- Alias is suggested first on the next receipt of the same chain
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', u2, 'role', 'authenticated', 'is_anonymous', false)::text, true);
  set local role authenticated;
  preview := public.receipt_preview(array['Lidl', art.name || ' 1,79 A']);
  item := preview -> 'items' -> 0;
  assert item -> 'candidates' -> 0 ->> 'source' = 'alias'
     and (item -> 'candidates' -> 0 ->> 'article_id')::uuid = art.id, 'alias not first: ' || preview::text;
end;
$test$;
rollback;
