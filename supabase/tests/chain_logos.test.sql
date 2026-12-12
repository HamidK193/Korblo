-- Checks for market logos from the database (migration 20261212220000_chain_logos).
-- Fixture rows are rolled back. Built-in assertions only (psql or MCP execute_sql).
begin;
do $test$
declare
  seen int;
  failed boolean;
begin
  -- Static
  assert (select relrowsecurity from pg_class where oid = 'public.chain_logos'::regclass), 'RLS off';
  assert has_table_privilege('anon', 'public.chain_logos', 'select'), 'anon cannot read';
  assert has_table_privilege('authenticated', 'public.chain_logos', 'select'), 'authenticated cannot read';
  assert not has_table_privilege('anon', 'public.chain_logos', 'insert,update,delete'), 'anon writes';
  assert not has_table_privilege('authenticated', 'public.chain_logos', 'insert,update,delete'), 'client writes';
  assert (select public from storage.buckets where id = 'logos'), 'bucket not public';

  -- Only https addresses
  insert into public.chain_logos (chain_id, logo_url) values ('test_chain', 'https://example.invalid/logo.png');
  failed := false;
  begin
    insert into public.chain_logos (chain_id, logo_url) values ('test_http', 'http://example.invalid/logo.png');
  exception when check_violation then failed := true;
  end;
  assert failed, 'http address accepted';

  -- Readable without login, not writable
  set local role anon;
  select count(*) into seen from public.chain_logos where chain_id = 'test_chain';
  assert seen = 1, 'anon does not see the logo';
  failed := false;
  begin
    insert into public.chain_logos (chain_id, logo_url) values ('test_anon', 'https://example.invalid/x.png');
  exception when insufficient_privilege then failed := true;
  end;
  assert failed, 'anon can write';
  reset role;
end;
$test$;
rollback;
