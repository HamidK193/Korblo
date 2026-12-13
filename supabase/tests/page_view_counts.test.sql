-- Checks for page view counts without tracking (migration 20261213140000_page_view_counts).
-- Fixture rows are rolled back. Built-in assertions only (psql or MCP execute_sql).
begin;
do $test$
declare
  seen int;
  failed boolean;
  today date := (now() at time zone 'Europe/Berlin')::date;
begin
  -- Static: RLS on, clients neither read nor write the table, only the function
  assert (select relrowsecurity from pg_class where oid = 'public.page_view_counts'::regclass), 'RLS off';
  assert not has_table_privilege('anon', 'public.page_view_counts', 'select'), 'anon reads';
  assert not has_table_privilege('authenticated', 'public.page_view_counts', 'select'), 'authenticated reads';
  assert not has_table_privilege('anon', 'public.page_view_counts', 'insert,update,delete'), 'anon writes';
  assert has_function_privilege('anon', 'public.count_page_view(text)', 'execute'), 'anon cannot count';
  -- No personal data: only page, day, views
  assert (select count(*) from information_schema.columns
          where table_schema = 'public' and table_name = 'page_view_counts') = 3, 'extra columns';

  delete from public.page_view_counts where page in ('cafe', 'p/2');

  -- Counting as anon
  set local role anon;
  perform public.count_page_view('cafe');
  perform public.count_page_view('cafe');
  perform public.count_page_view('p/2');
  perform public.count_page_view('admin');        -- not allowed: ignored
  perform public.count_page_view('cafe'' or 1=1'); -- ignored
  failed := false;
  begin
    select count(*) into seen from public.page_view_counts;
  exception when insufficient_privilege then failed := true;
  end;
  assert failed, 'anon can read counts';
  reset role;

  select views into seen from public.page_view_counts where page = 'cafe' and day = today;
  assert seen = 2, format('cafe count %s', seen);
  select views into seen from public.page_view_counts where page = 'p/2' and day = today;
  assert seen = 1, 'p/2 not counted';
  select count(*) into seen from public.page_view_counts where page not in ('cafe', 'p/2') and day = today;
  assert seen = 0, 'unknown page counted';
end;
$test$;
rollback;
