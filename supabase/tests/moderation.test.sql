-- Checks for migration 20261129191135_moderation_and_monitoring (service-only moderation RPC, db_usage).
-- Fixture users/reports are rolled back. Built-in assertions only (psql or dashboard SQL editor).
begin;
do $test$
declare
  u1 uuid := gen_random_uuid();
  st record;
  art record;
  r1 uuid;
  obs uuid;
  usage record;
  failed boolean;
begin
  -- Static privileges
  assert not has_function_privilege('anon', 'public.moderate_price_report(uuid,text,text,text)', 'execute'), 'rpc open (anon)';
  assert not has_function_privilege('authenticated', 'public.moderate_price_report(uuid,text,text,text)', 'execute'), 'rpc open (authenticated)';
  assert has_function_privilege('service_role', 'public.moderate_price_report(uuid,text,text,text)', 'execute'), 'service_role cannot call rpc';
  assert not has_table_privilege('anon', 'public.db_usage', 'select'), 'db_usage readable (anon)';
  assert not has_table_privilege('authenticated', 'public.db_usage', 'select'), 'db_usage readable (authenticated)';
  assert has_table_privilege('service_role', 'public.db_usage', 'select'), 'service_role cannot read db_usage';
  assert not has_function_privilege('anon', 'private.get_db_usage()', 'execute'), 'get_db_usage open (anon)';
  assert not has_function_privilege('authenticated', 'private.get_db_usage()', 'execute'), 'get_db_usage open (authenticated)';

  insert into auth.users (id, aud, role, email)
  values (u1, 'authenticated', 'authenticated', u1 || '@test.invalid');
  select s.id, s.retailer_id into st from public.stores s where s.is_active limit 1;
  select a.gtin into art from public.catalog_articles a where a.review_status = 'verified' and a.gtin ~ '^[0-9]{8,14}$' limit 1;
  assert st.id is not null and art.gtin is not null, 'fixture store/article missing';

  set local role service_role;
  insert into public.price_reports (gtin, store_id, retailer_id, price, user_id)
    values (art.gtin, st.id, st.retailer_id, 1.99, u1) returning id into r1;

  select * into usage from public.db_usage;
  assert usage.db_bytes > 0, 'db_bytes empty';
  assert usage.price_reports_unverified >= 1 and usage.oldest_unverified_at is not null, 'queue not counted';

  -- RPC wrapper verifies through the private function and creates an observation
  obs := public.moderate_price_report(r1, 'verified', 'test', null);
  assert obs is not null, 'no observation';
  assert (select status from public.price_reports where id = r1) = 'verified', 'not verified';

  -- Second decision on the same report is refused
  failed := false;
  begin
    perform public.moderate_price_report(r1, 'rejected', 'test', 'x');
  exception when others then failed := true;
  end;
  assert failed, 'reviewed twice';
  reset role;

  -- authenticated cannot call the RPC
  set local role authenticated;
  failed := false;
  begin
    perform public.moderate_price_report(r1, 'rejected', 'test', 'x');
  exception when insufficient_privilege then failed := true;
  end;
  assert failed, 'authenticated moderated';
  reset role;

  raise notice 'moderation tests passed';
end;
$test$;
rollback;
