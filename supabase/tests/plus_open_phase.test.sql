-- Testphase: Plus für alle (Migration 20261211120000_plus_open_phase). Alles wird zurückgerollt.
begin;
do $test$
declare
  u_free uuid := gen_random_uuid();
  u_grant uuid := gen_random_uuid();
  status jsonb;
begin
  insert into auth.users (id, aud, role, email, email_confirmed_at)
  select x, 'authenticated', 'authenticated', x::text || '@phase-test.invalid', now()
  from unnest(array[u_free, u_grant]) as x;
  insert into public.plus_grants (email, note, valid_until)
  values (u_grant::text || '@phase-test.invalid', 'test', '2099-01-01');

  -- 1. Clients sehen weder Tabelle noch Hilfsfunktion.
  assert not has_table_privilege('authenticated', 'public.plus_open_phase', 'select'),
    'clients can read plus_open_phase';
  assert not has_function_privilege('authenticated', 'public.plus_open_phase_until()', 'execute'),
    'plus_open_phase_until is callable by clients';

  -- 2. Phase aus: nur die Freigabe hat Plus.
  update public.plus_open_phase set enabled = false, open_until = null;
  assert not public.has_plus(u_free), 'free user has Plus while phase is off';
  assert public.has_plus(u_grant), 'grant lost while phase is off';
  assert not public.has_plus(null), 'null user has Plus';

  -- 3. Phase an, ohne Ende: alle Konten haben Plus, Quelle „testphase“.
  update public.plus_open_phase set enabled = true, open_until = null;
  assert public.has_plus(u_free), 'free user has no Plus during phase';
  assert not public.has_plus(null), 'null user has Plus during phase';
  perform set_config('request.jwt.claims', json_build_object('sub', u_free, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  status := public.my_plus();
  execute 'reset role';
  assert status->>'active' = 'true' and status->>'source' = 'testphase' and status->'until' = 'null'::jsonb,
    'my_plus during phase: ' || status::text;

  -- 4. Persönliche Freigabe geht vor.
  perform set_config('request.jwt.claims', json_build_object('sub', u_grant, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  status := public.my_plus();
  execute 'reset role';
  assert status->>'source' = 'freigabe', 'grant not preferred: ' || status::text;

  -- 5. Abgelaufenes Enddatum beendet die Phase von selbst.
  update public.plus_open_phase set enabled = true, open_until = now() - interval '1 minute';
  assert not public.has_plus(u_free), 'expired phase still grants Plus';
  update public.plus_open_phase set open_until = now() + interval '1 day';
  assert public.has_plus(u_free), 'phase with future end grants no Plus';
end
$test$;
rollback;
