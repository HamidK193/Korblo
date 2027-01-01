begin;
do $test$
declare
  buyer uuid := gen_random_uuid();
  other_user uuid := gen_random_uuid();
  guest uuid := gen_random_uuid();
  old_token uuid;
  new_token uuid;
  status jsonb;
begin
  insert into auth.users (id, aud, role, email, email_confirmed_at, is_anonymous)
  values
    (buyer, 'authenticated', 'authenticated', buyer::text || '@plus-test.invalid', now(), false),
    (other_user, 'authenticated', 'authenticated', other_user::text || '@plus-test.invalid', now(), false),
    (guest, 'authenticated', 'authenticated', null, null, true);

  assert not has_table_privilege('authenticated', 'private.plus_store_entitlements', 'select,insert,update,delete'),
    'clients must not access the entitlement table';
  assert not has_function_privilege('anon', 'public.begin_plus_store_sync(uuid,boolean)', 'execute'),
    'anonymous clients can begin a sync';
  assert not has_function_privilege('authenticated', 'public.finish_plus_store_sync(uuid,uuid,timestamptz)', 'execute'),
    'clients can set an entitlement';
  assert not has_function_privilege('authenticated', 'private.plus_store_until(uuid)', 'execute'),
    'clients can read another account entitlement';

  update public.plus_open_phase set enabled = false;
  execute 'set local role service_role';
  assert public.begin_plus_store_sync(guest, false) is null, 'anonymous accounts have no store sync';
  assert public.begin_plus_store_sync(gen_random_uuid(), true) is null, 'unknown accounts have no store sync';
  old_token := public.begin_plus_store_sync(buyer, false);
  assert old_token is not null, 'signed in accounts can begin a sync';
  assert public.begin_plus_store_sync(buyer, false) is null, 'immediate repeat must use current local state';
  new_token := public.begin_plus_store_sync(buyer, true);
  assert new_token is distinct from old_token, 'webhook must start its own sync';
  assert public.finish_plus_store_sync(buyer, new_token, now() + interval '1 day'), 'new sync failed';
  assert not public.finish_plus_store_sync(buyer, old_token, null), 'stale sync overwrote new entitlement';
  assert not public.finish_plus_store_sync(buyer, new_token, null), 'completed token can be replayed';
  execute 'reset role';

  assert public.has_plus(buyer), 'valid store plan must count for limits and alerts';
  assert not public.has_plus(other_user), 'another account must not inherit the entitlement';
  insert into public.plus_grants (email, note, valid_until)
  values (buyer::text || '@plus-test.invalid', 'test', now() + interval '2 days');

  perform set_config('request.jwt.claims', json_build_object('sub', buyer, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  status := public.my_plus();
  execute 'reset role';
  assert status->>'active' = 'true' and status->>'source' = 'abo' and (status->>'until')::timestamptz > now(),
    'my_plus must report the verified subscription';

  new_token := public.begin_plus_store_sync(buyer, true);
  assert public.finish_plus_store_sync(buyer, new_token, now() - interval '1 day'), 'expiry update failed';
  assert public.my_plus()->>'source' = 'freigabe', 'expired purchase should fall back to personal grant';

  delete from public.plus_grants where email = buyer::text || '@plus-test.invalid';
  update public.plus_open_phase set enabled = true, open_until = null;
  assert public.my_plus()->>'source' = 'testphase', 'existing free phase still applies';

  update public.plus_open_phase set enabled = false;
  assert not public.has_plus(buyer), 'expired purchase must not grant access';
  assert public.my_plus()->>'active' = 'false', 'expired purchase must be inactive';

  delete from auth.users where id = buyer;
  assert not exists (select 1 from private.plus_store_entitlements where user_id = buyer),
    'account deletion must remove the local store state';
end
$test$;
rollback;
