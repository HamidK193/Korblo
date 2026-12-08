-- Checks for personal lists (migration 20261208150000_personal_lists): one 'privat' household
-- per user, created only by ensure_personal_household, never shareable or joinable, and the
-- existing list policies keep other users out. Fixture users and all writes are rolled back.
-- Built-in assertions only, so it runs without pgTAP, e.g. via psql or MCP execute_sql.
begin;
do $test$
declare
  u_a   uuid := gen_random_uuid();
  u_b   uuid := gen_random_uuid();
  p_a   uuid;
  p_b   uuid;
  grp   uuid;
  lid   uuid;
  lid_b uuid;
  invite text;
  n bigint;
  txt text;
  failed boolean;
begin
  insert into auth.users (id, aud, role, email)
  select x, 'authenticated', 'authenticated', x::text || '@rls-test.invalid'
  from unnest(array[u_a, u_b]) as x;

  -- 1. Static: the RPC is for signed-in users only; the kind check knows 'privat'.
  assert not has_function_privilege('anon', 'public.ensure_personal_household(text)', 'execute'),
    'anon may execute ensure_personal_household';
  assert has_function_privilege('authenticated', 'public.ensure_personal_household(text)', 'execute'),
    'authenticated may not execute ensure_personal_household';
  assert (select prosecdef from pg_proc where oid = 'public.ensure_personal_household(text)'::regprocedure),
    'ensure_personal_household is not security definer';
  assert pg_get_constraintdef((select oid from pg_constraint where conname = 'households_kind_check'
    and conrelid = 'public.households'::regclass)) like '%privat%', 'kind check misses privat';
  assert not has_column_privilege('authenticated', 'public.households', 'kind', 'update'), 'clients may change household kind';

  -- 2. Without a user id nothing is created.
  perform set_config('request.jwt.claims', '', true);
  execute 'set local role authenticated';
  begin
    perform public.ensure_personal_household('x');
    failed := false;
  exception when raise_exception then
    assert sqlerrm = 'not authenticated', 'unexpected error: ' || sqlerrm;
    failed := true;
  end;
  assert failed, 'ensure_personal_household without user id';
  execute 'reset role';

  -- 3. User A: created once, then the same id again (idempotent).
  perform set_config('request.jwt.claims', json_build_object('sub', u_a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  p_a := public.ensure_personal_household('  Anna  ');
  assert public.ensure_personal_household('Anna') = p_a, 'second call returned another household';
  execute 'select count(*) from public.households where kind = $1' into n using 'privat';
  assert n = 1, 'user sees more than one personal household';
  execute 'select name || ''|'' || emoji || ''|'' || kind from public.households where id = $1' into txt using p_a;
  assert txt = 'Meine Listen|🧺|privat', 'personal household fields: ' || coalesce(txt, 'null');
  execute 'select role || ''|'' || display_name from public.household_members where household_id = $1 and user_id = $2'
    into txt using p_a, u_a;
  assert txt = 'admin|Anna', 'membership: ' || coalesce(txt, 'null');

  -- 4. 'privat' cannot be created, shared or joined through the group functions.
  begin
    perform public.create_household('Zweite', 'privat', '🧺', 'Anna');
    failed := false;
  exception when raise_exception then
    assert sqlerrm = 'personal household is created automatically', 'unexpected error: ' || sqlerrm;
    failed := true;
  end;
  assert failed, 'create_household created a privat household';
  begin
    perform public.create_household_invite(p_a);
    failed := false;
  exception when raise_exception then
    assert sqlerrm = 'personal household cannot be shared', 'unexpected error: ' || sqlerrm;
    failed := true;
  end;
  assert failed, 'invite for personal household';

  -- 5. A's own list and item in the personal household (existing policies).
  execute 'insert into public.shared_lists (household_id, name, emoji) values ($1, $2, $3) returning id'
    into lid using p_a, 'Wocheneinkauf', '🛒';
  execute 'insert into public.shared_list_items (list_id, product_id, quantity) values ($1, $2, 2)' using lid, 'milk_15';
  execute 'select count(*) from public.shared_list_items where list_id = $1' into n using lid;
  assert n = 1, 'owner cannot read own item';

  -- A may move the list into a real group and back (list keeps its items).
  grp := public.create_household('Familie Test', 'familie', '🏠', 'Anna');
  execute 'update public.shared_lists set household_id = $2 where id = $1' using lid, grp;
  get diagnostics n = row_count;
  assert n = 1, 'owner cannot move list into own group';
  execute 'update public.shared_lists set household_id = $2 where id = $1' using lid, p_a;
  get diagnostics n = row_count;
  assert n = 1, 'owner cannot move list back';
  execute 'reset role';

  -- A forged invite (written directly, bypassing the RPC) still cannot be used or previewed.
  insert into public.household_invites (code, household_id, created_by) values ('PRVTTEST', p_a, u_a);

  -- 6. User B: own household, sees nothing of A, cannot join or write into A's lists.
  perform set_config('request.jwt.claims', json_build_object('sub', u_b, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  p_b := public.ensure_personal_household('');
  assert p_b <> p_a, 'two users share a personal household';
  execute 'select display_name from public.household_members where household_id = $1' into txt using p_b;
  assert txt = 'Ich', 'blank display name fallback: ' || coalesce(txt, 'null');
  execute 'select count(*) from public.households where id = $1' into n using p_a;
  assert n = 0, 'other user sees personal household';
  execute 'select count(*) from public.shared_lists where id = $1' into n using lid;
  assert n = 0, 'other user sees personal list';
  execute 'select count(*) from public.shared_list_items where list_id = $1' into n using lid;
  assert n = 0, 'other user sees personal items';
  execute 'update public.shared_list_items set quantity = 9 where list_id = $1' using lid;
  get diagnostics n = row_count;
  assert n = 0, 'other user changed personal item';
  execute 'delete from public.shared_lists where id = $1' using lid;
  get diagnostics n = row_count;
  assert n = 0, 'other user deleted personal list';
  begin
    execute 'insert into public.shared_list_items (list_id, product_id, quantity) values ($1, $2, 1)' using lid, 'brot';
    failed := false;
  exception when insufficient_privilege then failed := true;
  end;
  assert failed, 'other user added item to personal list';
  execute 'select count(*) from public.preview_household_invite($1)' into n using 'PRVTTEST';
  assert n = 0, 'personal household shows up in invite preview';
  begin
    perform public.join_household('PRVTTEST', 'Ben');
    failed := false;
  exception when raise_exception then
    assert sqlerrm = 'personal household cannot be joined', 'unexpected error: ' || sqlerrm;
    failed := true;
  end;
  assert failed, 'joined a personal household';
  -- B cannot push a list into A's personal household either.
  execute 'insert into public.shared_lists (household_id, name) values ($1, $2) returning id' into lid_b using p_b, 'Bens Liste';
  begin
    execute 'update public.shared_lists set household_id = $2 where id = $1' using lid_b, p_a;
    failed := false;
  exception when insufficient_privilege then failed := true;
  end;
  assert failed, 'other user moved a list into a personal household';
  execute 'reset role';

  -- 7. Exactly one personal household per user, even when written directly.
  begin
    insert into public.households (name, kind, emoji, created_by) values ('Meine Listen', 'privat', '🧺', u_a);
    failed := false;
  exception when unique_violation then failed := true;
  end;
  assert failed, 'second personal household for the same user';
  select count(*) into n from public.household_members where household_id = p_a;
  assert n = 1, 'personal household has more than one member';

  -- 8. A long display name is cut to the column limit (30).
  delete from public.household_members where household_id = p_a;
  perform set_config('request.jwt.claims', json_build_object('sub', u_a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  assert public.ensure_personal_household(repeat('x', 50)) = p_a, 'membership repair created a new household';
  execute 'reset role';
  select char_length(display_name) into n from public.household_members where household_id = p_a and user_id = u_a;
  assert n = 30, 'display name not cut to 30';
end;
$test$;
select 'personal list checks passed; transaction rolled back' as result;
rollback;
