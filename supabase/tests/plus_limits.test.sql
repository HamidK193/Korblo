-- Plus-Grenzen für Gruppen und gemeinsame Listen (Migration 20261209220000_plus_limits).
-- Fixture-Nutzer und alle Schreibvorgänge werden zurückgerollt. Nur eingebaute Assertions, läuft
-- ohne pgTAP, z. B. über psql oder MCP execute_sql.
begin;
do $test$
declare
  u_anna uuid := gen_random_uuid();
  u_ben  uuid := gen_random_uuid();
  u_cem  uuid := gen_random_uuid();
  u_dora uuid := gen_random_uuid();
  grp uuid;
  grp2 uuid;
  priv uuid;
  l1 uuid;
  l2 uuid;
  code text;
  n bigint;
  rec record;
  err text;

begin
  -- Testphase (alle haben Plus) für diesen Test abschalten; wird mit zurückgerollt.
  if to_regclass('public.plus_open_phase') is not null then
    execute 'update public.plus_open_phase set enabled = false';
  end if;
  insert into auth.users (id, aud, role, email, email_confirmed_at)
  select x, 'authenticated', 'authenticated', x::text || '@plus-test.invalid', now()
  from unnest(array[u_anna, u_ben, u_cem, u_dora]) as x;

  -- 1. Statisch: Hilfsfunktionen sind nicht direkt aufrufbar, der Status schon.
  assert not has_function_privilege('authenticated', 'public.household_has_plus(uuid)', 'execute'),
    'household_has_plus is callable by clients';
  assert not has_function_privilege('authenticated', 'public.check_member_slot(uuid)', 'execute'),
    'check_member_slot is callable by clients';
  assert has_function_privilege('authenticated', 'public.my_household_limits()', 'execute'),
    'my_household_limits is not callable';
  assert not has_function_privilege('anon', 'public.my_household_limits()', 'execute'),
    'anon may call my_household_limits';

  -- 2. Anna (kostenlos) legt eine Gruppe an, Ben tritt bei: 2 Personen sind kostenlos.
  perform set_config('request.jwt.claims', json_build_object('sub', u_anna, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  grp := public.create_household('Familie', 'familie', '🏠', 'Anna');
  code := public.create_household_invite(grp);
  execute 'select l.plus, l.member_limit, l.list_limit from public.my_household_limits() l where l.household_id = $1'
    into rec using grp;
  assert rec.plus = false and rec.member_limit = 2 and rec.list_limit = 1, 'free limits: ' || rec::text;
  begin
    perform public.create_household('Zweite', 'wg', '🏠', 'Anna');
    err := null;
  exception when raise_exception then err := sqlerrm;
  end;
  assert err = 'plus_required', 'second group without Plus: ' || coalesce(err, 'allowed');
  execute 'reset role';

  perform set_config('request.jwt.claims', json_build_object('sub', u_ben, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  assert public.join_household(code, 'Ben') = grp, 'Ben could not join';
  execute 'reset role';

  -- 3. Die dritte Person scheitert: neue Einladung und Beitritt mit altem Code.
  perform set_config('request.jwt.claims', json_build_object('sub', u_anna, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin
    perform public.create_household_invite(grp);
    err := null;
  exception when raise_exception then err := sqlerrm;
  end;
  assert err = 'plus_required', 'third invite without Plus: ' || coalesce(err, 'allowed');
  begin
    perform public.invite_to_household_by_email(grp, 'cem@plus-test.invalid');
    err := null;
  exception when raise_exception then err := sqlerrm;
  end;
  assert err = 'plus_required', 'third e-mail invite without Plus: ' || coalesce(err, 'allowed');
  execute 'reset role';

  perform set_config('request.jwt.claims', json_build_object('sub', u_cem, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin
    perform public.join_household(code, 'Cem');
    err := null;
  exception when raise_exception then err := sqlerrm;
  end;
  assert err = 'plus_required', 'third member joined without Plus: ' || coalesce(err, 'allowed');
  execute 'reset role';

  -- 4. Eine gemeinsame Liste ist kostenlos, die zweite nicht (auch nicht per Verschieben).
  perform set_config('request.jwt.claims', json_build_object('sub', u_anna, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  execute 'insert into public.shared_lists (household_id, name) values ($1, $2) returning id' into l1 using grp, 'Woche';
  begin
    execute 'insert into public.shared_lists (household_id, name) values ($1, $2)' using grp, 'Party';
    err := null;
  exception when raise_exception then err := sqlerrm;
  end;
  assert err = 'plus_required', 'second shared list without Plus: ' || coalesce(err, 'allowed');
  priv := public.ensure_personal_household('Anna');
  execute 'insert into public.shared_lists (household_id, name) values ($1, $2) returning id' into l2 using priv, 'Drogerie';
  execute 'insert into public.shared_lists (household_id, name) values ($1, $2)' using priv, 'Getränke';
  begin
    execute 'update public.shared_lists set household_id = $2 where id = $1' using l2, grp;
    err := null;
  exception when raise_exception then err := sqlerrm;
  end;
  assert err = 'plus_required', 'moved a second list into the group: ' || coalesce(err, 'allowed');
  execute 'insert into public.shared_list_items (list_id, product_id, quantity) values ($1, $2, 1)' using l1, 'milk_15';
  execute 'reset role';

  -- 5. Mit Plus: 3 Gruppen, 6 Personen, Listen unbegrenzt.
  insert into public.plus_grants (email, note) values (u_anna::text || '@plus-test.invalid', 'test');
  perform set_config('request.jwt.claims', json_build_object('sub', u_anna, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  execute 'select l.plus, l.member_limit, l.list_limit, l.live_list_id from public.my_household_limits() l where l.household_id = $1'
    into rec using grp;
  assert rec.plus and rec.member_limit = 6 and rec.list_limit is null and rec.live_list_id is null, 'plus limits: ' || rec::text;
  code := public.create_household_invite(grp);
  execute 'update public.shared_lists set household_id = $2 where id = $1' using l2, grp;
  execute 'insert into public.shared_list_items (list_id, product_id, quantity) values ($1, $2, 1)' using l2, 'bananas_1kg';
  grp2 := public.create_household('WG', 'wg', '🏠', 'Anna');
  perform public.create_household('Freunde', 'freunde', '🏠', 'Anna');
  begin
    perform public.create_household('Vierte', 'freunde', '🏠', 'Anna');
    err := null;
  exception when raise_exception then err := sqlerrm;
  end;
  assert err = 'too many groups', 'fourth group with Plus: ' || coalesce(err, 'allowed');
  execute 'reset role';

  perform set_config('request.jwt.claims', json_build_object('sub', u_cem, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  assert public.join_household(code, 'Cem') = grp, 'third member could not join a Plus group';
  execute 'reset role';

  -- Ein kostenloses Mitglied in einer Plus-Gruppe kann keine zweite Gruppe anlegen oder beitreten.
  perform set_config('request.jwt.claims', json_build_object('sub', u_anna, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  code := public.create_household_invite(grp2);
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', u_cem, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin
    perform public.join_household(code, 'Cem');
    err := null;
  exception when raise_exception then err := sqlerrm;
  end;
  assert err = 'plus_required', 'free member joined a second group: ' || coalesce(err, 'allowed');
  execute 'reset role';

  -- 6. Plus endet: alle bleiben, nichts wird gelöscht; nur die älteste Liste bleibt änderbar.
  -- In einer Transaktion haben alle Zeilen dieselbe Zeit: l1 ausdrücklich älter machen.
  update public.shared_lists set created_at = now() - interval '1 day' where id = l1;
  delete from public.plus_grants where email = u_anna::text || '@plus-test.invalid';
  select count(*) into n from public.household_members where household_id = grp;
  assert n = 3, 'members were removed when Plus ended';
  perform set_config('request.jwt.claims', json_build_object('sub', u_ben, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  execute 'select l.plus, l.live_list_id, l.lists from public.my_household_limits() l where l.household_id = $1'
    into rec using grp;
  assert not rec.plus and rec.live_list_id = l1 and rec.lists = 2, 'status after Plus: ' || rec::text;
  execute 'insert into public.shared_list_items (list_id, product_id, quantity) values ($1, $2, 1)' using l1, 'butter_250';
  begin
    execute 'insert into public.shared_list_items (list_id, product_id, quantity) values ($1, $2, 1)' using l2, 'brot';
    err := null;
  exception when raise_exception then err := sqlerrm;
  end;
  assert err = 'plus_required', 'added to a locked list: ' || coalesce(err, 'allowed');
  begin
    execute 'update public.shared_list_items set checked = true where list_id = $1' using l2;
    err := null;
  exception when raise_exception then err := sqlerrm;
  end;
  assert err = 'plus_required', 'checked an item in a locked list: ' || coalesce(err, 'allowed');
  execute 'select count(*) from public.shared_list_items where list_id = $1' into n using l2;
  assert n = 1, 'locked list is not readable';
  execute 'delete from public.shared_list_items where list_id = $1' using l2;
  get diagnostics n = row_count;
  assert n = 1, 'could not remove from a locked list';
  begin
    perform public.create_household_invite(grp);
    err := null;
  exception when raise_exception then err := sqlerrm;
  end;
  assert err = 'plus_required', 'invite after Plus ended: ' || coalesce(err, 'allowed');
  execute 'reset role';

  -- 7. Persönliche Listen bleiben unbegrenzt und änderbar.
  perform set_config('request.jwt.claims', json_build_object('sub', u_anna, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  execute 'select count(*) from public.shared_lists where household_id = $1' into n using priv;
  assert n = 1, 'personal lists: ' || n;
  execute 'insert into public.shared_lists (household_id, name) values ($1, $2) returning id' into l2 using priv, 'Noch eine';
  execute 'insert into public.shared_list_items (list_id, product_id, quantity) values ($1, $2, 1)' using l2, 'milk_15';
  execute 'reset role';

  -- 8. Gruppe verlassen und löschen geht auch mit gesperrten Listen.
  foreach u_dora in array array[u_anna, u_ben, u_cem] loop
    perform set_config('request.jwt.claims', json_build_object('sub', u_dora, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    perform public.leave_household(grp);
    execute 'reset role';
  end loop;
  select count(*) into n from public.households where id = grp;
  assert n = 0, 'empty group was not deleted';
end;
$test$;
select 'plus limit checks passed; transaction rolled back' as result;
rollback;
