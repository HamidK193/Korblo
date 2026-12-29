begin;
do $test$
declare
  early uuid := gen_random_uuid();
  on_cutoff uuid := gen_random_uuid();
  later uuid := gen_random_uuid();
  awaiting_confirmation uuid := gen_random_uuid();
  anonymous_account uuid := gen_random_uuid();
  deleted_account uuid := gen_random_uuid();
  phone_account uuid := gen_random_uuid();
  launch_at timestamptz := now() - interval '1 day';
  ends_at timestamptz;
  email_at_signup text := early::text || '@early-plus-test.invalid';
  unused_email text := early::text || '@updated-email-test.invalid';
  status jsonb;
begin
  assert not has_table_privilege('anon', 'private.plus_early_access', 'select, insert, update, delete');
  assert not has_table_privilege('authenticated', 'private.plus_early_access', 'select, insert, update, delete');
  assert not has_table_privilege('service_role', 'private.plus_early_access', 'select, insert, update, delete');
  assert not has_function_privilege('anon', 'public.plus_grant_until(uuid)', 'execute');
  assert not has_function_privilege('authenticated', 'public.plus_grant_until(uuid)', 'execute');
  assert not has_function_privilege('authenticated', 'public.has_plus(uuid)', 'execute');
  assert not has_function_privilege('anon', 'public.my_plus()', 'execute');
  assert has_function_privilege('authenticated', 'public.my_plus()', 'execute');

  insert into auth.users (id, aud, role, email, created_at, email_confirmed_at, is_anonymous, deleted_at)
  values
    (early, 'authenticated', 'authenticated', email_at_signup, launch_at - interval '5 months', launch_at - interval '1 day', false, null),
    (on_cutoff, 'authenticated', 'authenticated', on_cutoff::text || '@early-plus-test.invalid', launch_at, now(), false, null),
    (later, 'authenticated', 'authenticated', later::text || '@early-plus-test.invalid', launch_at + interval '1 hour', now(), false, null),
    (awaiting_confirmation, 'authenticated', 'authenticated', awaiting_confirmation::text || '@early-plus-test.invalid', launch_at - interval '2 days', null, false, null),
    (anonymous_account, 'authenticated', 'authenticated', null, launch_at - interval '2 days', null, true, null),
    (deleted_account, 'authenticated', 'authenticated', deleted_account::text || '@early-plus-test.invalid', launch_at - interval '2 days', launch_at - interval '1 day', false, now());
  insert into auth.users (id, aud, role, phone, created_at, phone_confirmed_at, is_anonymous)
  values (phone_account, 'authenticated', 'authenticated', '99999883' || to_char(now(), 'SSMS'),
          launch_at - interval '2 days', launch_at - interval '1 day', false);

  update public.plus_open_phase set enabled = false;
  update private.plus_early_access set launched_at = null where id;
  assert not public.has_plus(early), 'Leere Startzeit gibt keine Freimonate';
  update private.plus_early_access set launched_at = now() + interval '1 minute' where id;
  assert not public.has_plus(early), 'Geplanter Zeitpunkt gibt vor dem Start kein Plus';
  update private.plus_early_access set launched_at = now() where id;
  assert public.has_plus(early), 'Freimonate beginnen am Startzeitpunkt';

  -- Kalenderende und Sommerzeit richten sich nach Berlin, unabhängig von der Sitzung.
  perform set_config('TimeZone', 'America/Los_Angeles', true);
  update private.plus_early_access set launched_at = '2027-01-31 13:15:00+01' where id;
  assert (select valid_until from private.plus_early_access where id) = '2027-04-30 13:15:00+02'::timestamptz,
    'Kalendermonate am Monatsende über den Wechsel zur Sommerzeit';
  perform set_config('TimeZone', 'UTC', true);

  update private.plus_early_access set launched_at = launch_at where id returning valid_until into ends_at;
  assert public.has_plus(early), 'Bestätigtes frühes Konto erhält Plus';
  assert public.has_plus(phone_account), 'Bestätigte Telefonnummer zählt als Auth-Bestätigung';
  assert not public.has_plus(on_cutoff), 'Der Stichtag selbst gehört zum öffentlichen Start';
  assert not public.has_plus(later), 'Konto nach dem Start erhält keine Freimonate';
  assert not public.has_plus(awaiting_confirmation), 'Unbestätigtes Konto erhält keine Freimonate';
  assert not public.has_plus(anonymous_account), 'Anonymer Auth-Eintrag erhält keine Freimonate';
  assert not public.has_plus(deleted_account), 'Gelöschtes Konto erhält keine Freimonate';
  assert not public.has_plus(gen_random_uuid()) and not public.has_plus(null), 'Unbekannte oder fehlende UUID bleibt ohne Plus';

  update auth.users set email_confirmed_at = now() where id = awaiting_confirmation;
  assert (select valid_until from public.plus_grant_until(awaiting_confirmation)) = ends_at,
    'Später bestätigtes frühes Konto erhält das gemeinsame Ende';
  update auth.users set email = unused_email, email_confirmed_at = now() where id = early;
  update auth.users set email = email_at_signup where id = later;
  assert public.has_plus(early) and not public.has_plus(later), 'Freimonate bleiben bei der Konto-UUID';
  perform set_config('request.jwt.claims', jsonb_build_object('sub', early, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  status := public.my_plus();
  execute 'reset role';
  assert status = jsonb_build_object('active', true, 'source', 'freigabe', 'until', ends_at),
    'Ältere Clients erhalten die persönliche Freigabe mit gemeinsamem Enddatum';
  perform set_config('request.jwt.claims', jsonb_build_object('sub', later, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  status := public.my_plus();
  execute 'reset role';
  assert status = jsonb_build_object('active', false, 'source', null, 'until', null),
    'my_plus gibt nur den Status des aktuellen Kontos aus';

  insert into public.plus_grants (email, valid_until) values (unused_email, ends_at + interval '1 day');
  assert (select valid_until from public.plus_grant_until(early)) = ends_at + interval '1 day',
    'Längere manuelle Freigabe gilt vollständig';
  update public.plus_grants set valid_until = ends_at - interval '1 day' where email = unused_email;
  assert (select valid_until from public.plus_grant_until(early)) = ends_at,
    'Kürzere manuelle Freigabe verkürzt die Gratismonate nicht';
  update public.plus_grants set valid_until = null where email = unused_email;
  assert exists (select from public.plus_grant_until(early) g where g.granted and g.valid_until is null),
    'Unbefristete Freigabe behält Vorrang';
  delete from public.plus_grants where email = unused_email;

  if to_regclass('public.plus_store_entitlements') is not null then
    insert into public.plus_store_entitlements (user_id, valid_until, requested_at)
    values (early, now() + interval '3 days', now());
    perform set_config('request.jwt.claims', jsonb_build_object('sub', early, 'role', 'authenticated')::text, true);
    assert public.my_plus()->>'source' = 'abo', 'Ein gültiger Store-Kauf bleibt sichtbar';
    update public.plus_store_entitlements set valid_until = now() where user_id = early;
    assert public.my_plus()->>'source' = 'freigabe', 'Nach Abo-Ende gilt die verbleibende Gratiszeit';
  end if;

  update private.plus_early_access set launched_at = now() - interval '4 months' where id;
  assert not public.has_plus(early), 'Die Gratismonate enden ohne weiteren Schreibvorgang';
  assert not exists (select from public.plus_grants where email = unused_email), 'Kein dauerhafter Freigabeeintrag';
  update public.plus_open_phase set enabled = true, open_until = null;
  assert public.has_plus(early) and public.has_plus(later), 'Offene Testphase bleibt unabhängig wirksam';
  perform set_config('request.jwt.claims', jsonb_build_object('sub', later, 'role', 'authenticated')::text, true);
  assert public.my_plus()->>'source' = 'testphase', 'Ältere Clients erhalten weiterhin den Testphasen-Status';
end
$test$;
rollback;
