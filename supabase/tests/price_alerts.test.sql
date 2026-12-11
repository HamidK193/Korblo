-- Preisalarme (Migration 20261209230000_price_alerts). Nutzt einen vorhandenen aktuellen Preis
-- der Datenbank; Fixture-Nutzer und alle Schreibvorgänge werden zurückgerollt. Nur eingebaute
-- Assertions, läuft ohne pgTAP, z. B. über psql, MCP execute_sql oder den Workflow „Database SQL check“.
begin;
do $test$
declare
  u_anna uuid := gen_random_uuid();
  u_ben  uuid := gen_random_uuid();
  art text;
  typ text;
  best numeric;
  type_best numeric;
  a1 uuid;
  a2 uuid;
  rec record;
  n bigint;
  err text;
begin
  -- Testphase (alle haben Plus) für diesen Test abschalten; wird mit zurückgerollt.
  if to_regclass('public.plus_open_phase') is not null then
    execute 'update public.plus_open_phase set enabled = false';
  end if;
  insert into auth.users (id, aud, role, email, email_confirmed_at)
  select x, 'authenticated', 'authenticated', x::text || '@alert-test.invalid', now()
  from unnest(array[u_anna, u_ben]) as x;

  select o.article_id::text, min(o.price) into art, best
  from public.current_price_observations o
  where not o.requires_app and not o.is_personalized
  group by o.article_id order by o.article_id limit 1;
  assert art is not null, 'no current price in the database to test with';
  select b.basic_type, min(b.comparable_price) into typ, type_best
  from public.public_basic_prices b where not b.requires_app and b.comparable_price is not null
  group by b.basic_type order by b.basic_type limit 1;

  -- 1. Statisch: Treffer-Spalten schreibt nur der Server.
  assert not has_table_privilege('anon', 'public.price_alerts', 'select,insert,update,delete'), 'anon has access';
  assert not has_column_privilege('authenticated', 'public.price_alerts', 'match_price', 'update'), 'client may write matches';
  assert not has_column_privilege('authenticated', 'public.price_alerts', 'baseline_price', 'insert'), 'client may set baseline';
  assert has_column_privilege('authenticated', 'public.price_alerts', 'seen_at', 'update'), 'client cannot mark as seen';
  assert not has_function_privilege('authenticated', 'public.refresh_price_alerts(uuid)', 'execute'), 'client may refresh';
  assert not has_table_privilege('authenticated', 'public.push_tokens', 'insert'), 'push tokens only via RPC';

  -- 2. Alarm ohne Wunschpreis: Ausgangspreis = Bestpreis, noch kein Treffer.
  perform set_config('request.jwt.claims', json_build_object('sub', u_anna, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  execute 'insert into public.price_alerts (item_id, item_name) values ($1, $2) returning id' into a1 using art, 'Testartikel';
  execute 'select * from public.my_price_alerts() where id = $1' into rec using a1;
  assert rec.baseline_price = best and rec.best_price = best, 'baseline: ' || rec::text;
  assert rec.match_price is null and not rec.unread and not rec.paused, 'unexpected match: ' || rec::text;

  -- 3. Wunschpreis über dem Bestpreis: sofort ein ungelesener Treffer; gelesen markieren.
  execute 'update public.price_alerts set max_price = $2 where id = $1' using a1, best + 1;
  execute 'select * from public.my_price_alerts() where id = $1' into rec using a1;
  assert rec.match_price = best and rec.unread, 'no immediate match: ' || rec::text;
  execute 'update public.price_alerts set seen_at = now() + interval ''1 second'' where id = $1' using a1;
  execute 'select unread from public.my_price_alerts() where id = $1' into rec using a1;
  assert not rec.unread, 'still unread after seen';
  -- Wunschpreis unter den Bestpreis: Treffer verschwindet.
  execute 'update public.price_alerts set max_price = $2 where id = $1' using a1, greatest(best - 0.5, 0.01);
  execute 'select match_price from public.my_price_alerts() where id = $1' into rec using a1;
  assert best <= 0.01 or rec.match_price is null, 'match kept below best price';
  begin
    execute 'update public.price_alerts set match_price = 0.01 where id = $1' using a1;
    err := null;
  exception when insufficient_privilege then err := 'denied';
  end;
  assert err = 'denied', 'client wrote match_price';

  -- 4. Ohne Preis braucht ein Alarm einen Wunschpreis.
  begin
    execute 'insert into public.price_alerts (item_id, item_name) values ($1, $2)' using 'gibt_es_nicht', 'Nichts';
    err := null;
  exception when raise_exception then err := sqlerrm;
  end;
  assert err = 'no_price', 'alert without price: ' || coalesce(err, 'allowed');
  execute 'insert into public.price_alerts (item_id, item_name, max_price) values ($1, $2, 1.5)' using 'gibt_es_nicht', 'Nichts';

  -- 5. Basics-Typ: Vergleichspreis je Bezugsmenge; dritter Alarm, der vierte braucht Plus.
  if typ is not null then
    execute 'insert into public.price_alerts (item_id, item_name) values ($1, $2) returning id' into a2 using typ, 'Basics';
    execute 'select baseline_price from public.my_price_alerts() where id = $1' into rec using a2;
    assert rec.baseline_price = type_best, 'type baseline: ' || rec::text;
  else
    execute 'insert into public.price_alerts (item_id, item_name, max_price) values ($1, $2, 1) returning id' into a2 using 'noch_einer', 'Basics';
  end if;
  begin
    execute 'insert into public.price_alerts (item_id, item_name, max_price) values ($1, $2, 1)' using 'vierter', 'Vierter';
    err := null;
  exception when raise_exception then err := sqlerrm;
  end;
  assert err = 'plus_required', 'fourth alert without Plus: ' || coalesce(err, 'allowed');
  execute 'reset role';

  -- 6. Mit Plus unbegrenzt; endet Plus, wird der vierte pausiert, nicht gelöscht.
  insert into public.plus_grants (email, note) values (u_anna::text || '@alert-test.invalid', 'test');
  perform set_config('request.jwt.claims', json_build_object('sub', u_anna, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  execute 'insert into public.price_alerts (item_id, item_name, max_price) values ($1, $2, 1)' using 'vierter', 'Vierter';
  execute 'reset role';
  update public.price_alerts set created_at = now() + interval '1 minute' where item_id = 'vierter' and user_id = u_anna;
  delete from public.plus_grants where email = u_anna::text || '@alert-test.invalid';
  perform set_config('request.jwt.claims', json_build_object('sub', u_anna, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  execute 'select count(*) from public.my_price_alerts() where paused' into n;
  assert n = 1, 'paused alerts after Plus: ' || n;
  execute 'select count(*) from public.my_price_alerts()' into n;
  assert n = 4, 'alerts were deleted: ' || n;
  execute 'reset role';

  -- 7. Der Job meldet nur neue bzw. günstigere Treffer.
  -- Wunschpreis ändern prüft sofort (dann zeigt die App den Treffer, eine Nachricht braucht es nicht).
  -- Für den Job-Test darum erst den Wunschpreis entfernen, dann den Ausgangspreis anheben.
  update public.price_alerts set max_price = null where id = a1;
  update public.price_alerts set baseline_price = best + 1 where id = a1;
  select count(*) into n from public.refresh_price_alerts() r where r.alert_id = a1;
  assert n = 1, 'refresh did not report the new match';
  select count(*) into n from public.refresh_price_alerts() r where r.alert_id = a1;
  assert n = 0, 'refresh reported the same match twice';

  -- 8. Andere Konten sehen nichts; Push-Gerät anmelden und übernehmen.
  perform set_config('request.jwt.claims', json_build_object('sub', u_ben, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  execute 'select count(*) from public.price_alerts' into n;
  assert n = 0, 'other user sees alerts';
  execute 'select count(*) from public.my_price_alerts()' into n;
  assert n = 0, 'other user sees alerts via RPC';
  perform public.register_push_token('ExponentPushToken[test-geraet-1]', 'expo');
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', u_anna, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  perform public.register_push_token('ExponentPushToken[test-geraet-1]', 'expo');
  execute 'select count(*) from public.push_tokens' into n;
  assert n = 1, 'device not taken over';
  execute 'reset role';
  select count(*) into n from public.push_tokens where token = 'ExponentPushToken[test-geraet-1]' and user_id = u_anna;
  assert n = 1, 'device owner not updated';
end;
$test$;
select 'price alert checks passed; transaction rolled back' as result;
rollback;
