-- Checks for offer end dates and user feedback (migration 20261208220000_offer_end_and_product_feedback).
-- Fixture rows are rolled back. Built-in assertions only (psql or MCP execute_sql).
begin;
do $test$
declare
  u1 uuid := gen_random_uuid();
  art record;
  offer_old uuid := gen_random_uuid();
  offer_dated uuid := gen_random_uuid();
  fb uuid;
  result text;
  failed boolean;
begin
  insert into auth.users (id, aud, role, email)
  values (u1, 'authenticated', 'authenticated', u1 || '@test.invalid');
  select a.id, a.product_id into art from public.catalog_articles a where a.review_status = 'verified' limit 1;
  assert art.id is not null, 'fixture article missing';

  -- Static
  assert (select relrowsecurity from pg_class where oid = 'public.product_feedback'::regclass), 'RLS off';
  assert not has_table_privilege('anon', 'public.product_feedback', 'select,insert,update,delete'), 'anon access';
  assert not has_table_privilege('authenticated', 'public.product_feedback', 'insert,update,delete'), 'client writes';
  assert not has_column_privilege('authenticated', 'public.product_feedback', 'photo_path', 'select'), 'photo_path readable';
  assert not has_column_privilege('authenticated', 'public.product_feedback', 'user_id', 'select'), 'user_id readable';
  assert not has_function_privilege('anon', 'public.send_product_feedback(text,text,text,uuid,uuid,text,text,text,text,numeric,date,text)', 'execute'), 'anon can send';
  assert not has_function_privilege('authenticated', 'public.review_product_feedback(uuid,text,text,text)', 'execute'), 'review open';
  assert not (select public from storage.buckets where id = 'feedback-photos'), 'bucket public';

  -- Offer without end date: visible for 7 days only; dated offer: until valid_until.
  insert into public.price_observations (id, product_id, article_id, retailer_id, product_name, retailer_name, price,
    observed_at, offer_type, source, source_license, price_basis, country_code, is_public, review_reasons)
  values (offer_old, art.product_id, art.id, null, 'Testangebot alt', 'Testmarkt alt', 0.99,
          now() - interval '8 days', 'sale', 'Test', 'test', 'pack', 'DE', true, '[]'),
         (offer_dated, art.product_id, art.id, null, 'Testangebot datiert', 'Testmarkt datiert', 0.89,
          now() - interval '8 days', 'sale', 'Test', 'test', 'pack', 'DE', true, '[]');
  update public.price_observations set valid_until = current_date + 2 where id = offer_dated;
  assert not exists (select 1 from public.current_price_observations where id = offer_old), 'undated offer still shown';
  assert exists (select 1 from public.current_price_observations where id = offer_dated), 'dated offer hidden';

  -- Sending as the user
  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated', 'is_anonymous', false)::text, true);
  set local role authenticated;
  select f.id into fb from public.send_product_feedback('offer_ended', art.id::text, 'Testangebot datiert',
    p_article_id => art.id, p_observation_id => offer_dated, p_retailer_name => 'Testmarkt') f;
  assert fb is not null, 'feedback not stored';
  assert (select count(*) from public.product_feedback) = 1, 'own feedback not readable';

  failed := false;
  begin
    perform public.send_product_feedback('offer_ended', art.id::text, 'Testangebot datiert');
  exception when others then failed := sqlerrm = 'duplicate';
  end;
  assert failed, 'duplicate accepted';

  failed := false;
  begin
    perform public.send_product_feedback('name', art.id::text, 'Test');
  exception when others then failed := sqlerrm = 'invalid_field:message';
  end;
  assert failed, 'empty correction accepted';

  failed := false;
  begin
    perform public.send_product_feedback('image', art.id::text, 'Test',
      p_photo_path => u1::text || '/' || gen_random_uuid()::text || '.jpg');
  exception when others then failed := sqlerrm = 'photo_missing';
  end;
  assert failed, 'missing photo accepted';

  failed := false;
  begin
    perform public.send_product_feedback('image', art.id::text, 'Test',
      p_photo_path => gen_random_uuid()::text || '/' || gen_random_uuid()::text || '.jpg');
  exception when others then failed := sqlerrm = 'invalid_field:photo_path';
  end;
  assert failed, 'foreign photo folder accepted';

  perform public.send_product_feedback('other', 'x1', 'Test', p_message => 'eins');
  perform public.send_product_feedback('other', 'x2', 'Test', p_message => 'zwei');
  perform public.send_product_feedback('other', 'x3', 'Test', p_message => 'drei');
  perform public.send_product_feedback('other', 'x4', 'Test', p_message => 'vier');
  failed := false;
  begin
    perform public.send_product_feedback('other', 'x5', 'Test', p_message => 'fünf');
  exception when others then failed := sqlerrm = 'rate_limited';
  end;
  assert failed, 'minute limit missing';

  -- Anonymous sessions are rejected
  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated', 'is_anonymous', true)::text, true);
  failed := false;
  begin
    perform public.send_product_feedback('other', 'x6', 'Test', p_message => 'anonym');
  exception when others then failed := sqlerrm = 'login_required';
  end;
  assert failed, 'anonymous feedback accepted';

  -- Review: accepting "offer ended" ends the offer yesterday
  reset role;
  set local role service_role;
  result := public.review_product_feedback(fb, 'accepted', 'test', 'Prospekt geprüft');
  assert result = 'offer_updated', 'offer not ended: ' || result;
  assert (select valid_until from public.price_observations where id = offer_dated) = current_date - 1, 'valid_until not set';
  assert not exists (select 1 from public.current_price_observations where id = offer_dated), 'ended offer still shown';
  assert (select status from public.product_feedback where id = fb) = 'accepted', 'status not accepted';

  failed := false;
  begin
    perform public.review_product_feedback(fb, 'rejected', 'test', null);
  exception when others then failed := true;
  end;
  assert failed, 'reviewed twice';
end;
$test$;
rollback;
