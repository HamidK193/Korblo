begin;
do $test$
declare
  buyer uuid := gen_random_uuid();
  guest uuid := gen_random_uuid();
begin
  insert into auth.users (id, aud, role, email, email_confirmed_at, is_anonymous)
  values
    (buyer, 'authenticated', 'authenticated', buyer::text || '@plus-purchase-test.invalid', now(), false),
    (guest, 'authenticated', 'authenticated', null, null, true);

  assert not has_function_privilege('anon', 'public.plus_purchase_enabled()', 'execute'),
    'anonymous clients can read the purchase setting';
  assert has_function_privilege('authenticated', 'public.plus_purchase_enabled()', 'execute'),
    'authenticated clients cannot read the purchase setting';
  assert not has_column_privilege('authenticated', 'public.plus_open_phase', 'purchases_enabled', 'update'),
    'clients can enable purchases';
  assert has_column_privilege('service_role', 'public.plus_open_phase', 'purchases_enabled', 'update'),
    'operator cannot update the purchase setting';

  -- Die Spalte muss auch bei der Anlage eines neuen Einstellungsdatensatzes
  -- ohne explizite Angabe ausgeschaltet sein.
  delete from public.plus_open_phase;
  insert into public.plus_open_phase (id, enabled) values (true, true);
  perform set_config('request.jwt.claims', json_build_object('sub', buyer, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  assert not public.plus_purchase_enabled(), 'trial must not enable purchases by default';
  assert public.my_plus()->>'source' = 'testphase', 'trial is unavailable while purchases are off';
  execute 'reset role';

  execute 'set local role service_role';
  update public.plus_open_phase set enabled = false, purchases_enabled = true;
  execute 'reset role';
  execute 'set local role authenticated';
  assert public.plus_purchase_enabled(), 'operator enabled purchases independently of the trial';
  assert public.my_plus()->>'active' = 'false', 'purchase availability must not grant an entitlement';
  execute 'reset role';

  perform set_config('request.jwt.claims', json_build_object('sub', guest, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  assert not public.plus_purchase_enabled(), 'anonymous sign-in must not enable purchases';
  execute 'reset role';
end
$test$;
rollback;
