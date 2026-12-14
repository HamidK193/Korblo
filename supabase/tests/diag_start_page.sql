-- Diagnose (nur Branch): Laufzeit, Größe, Reihenlängen. Start-RPC public.start_page (20261214210000, docs/START_RPC.md): Felder, Höchstzahl je Reihe, nur Artikel mit
-- Preis und Bild, kein Artikel in zwei Reihen, Netto nur einmal, Märkte-Filter, Laufzeit. Als anon; alles wird
-- zurückgerollt. Schlägt eine Prüfung fehl, endet der Test mit einem Fehler samt TAP-Ausgabe.
begin;
create temp table tap(n serial, line text);
create temp table probe(name text, lat double precision, lon double precision, radius int, chains text[],
                        result jsonb, ms numeric);
insert into probe(name, lat, lon, radius, chains) values
  ('Stuttgart 5 km', 48.78, 9.18, 5, null),
  ('Berlin 10 km', 52.52, 13.40, 10, null),
  ('Hamburg 20 km nur Lidl', 53.55, 10.00, 20, array['lidl']),
  ('Dorf 2 km', 48.40, 9.99, 2, null);
grant all on tap, probe to anon;
grant usage, select on sequence tap_n_seq to anon;
set local role anon;
do $run$
declare p record; t0 timestamptz;
begin
  for p in select * from probe loop
    t0 := clock_timestamp();
    update probe set result = public.start_page(p.lat, p.lon, p.radius, p.chains), ms = round(extract(epoch from clock_timestamp() - t0) * 1000)
    where name = p.name;
  end loop;
end
$run$;
reset role;

create temp view probe_items as
select p.name, r.key as row_name, i.value as item
from probe p
cross join lateral jsonb_each(p.result -> 'rows') r
cross join lateral jsonb_array_elements(case when r.key = 'categories' then '[]'::jsonb else r.value end) i
where r.key <> 'basics'
union all
select p.name, 'category:' || (c.value ->> 'category'), i.value
from probe p
cross join lateral jsonb_array_elements(p.result -> 'rows' -> 'categories') c
cross join lateral jsonb_array_elements(c.value -> 'items') i;

select plan(12);
insert into tap(line) select ok((select bool_and(result ? 'generated_at' and result ? 'chains' and result -> 'rows' ?& array['offers', 'observed', 'basics', 'reduced', 'categories']) from probe), 'Antwort hat alle Teile');
insert into tap(line) select ok((select count(*) from probe_items where name = 'Stuttgart 5 km') > 0, 'Stuttgart hat Artikel');
insert into tap(line) select ok(not exists (select 1 from probe_items where nullif(item ->> 'image_thumb_url', '') is null or (item ->> 'price') is null or (item ->> 'observed_at') is null), 'jeder Artikel hat Bild, Preis und Datum');
insert into tap(line) select ok(not exists (select 1 from probe_items group by name, row_name having count(*) > 16), 'höchstens 16 je Reihe');
insert into tap(line) select ok(not exists (select 1 from probe_items group by name, item ->> 'article_id' having count(*) > 1), 'kein Artikel in zwei Reihen');
insert into tap(line) select ok(not exists (select 1 from probe p, jsonb_array_elements(p.result -> 'chains') c where c ->> 'chain_id' = 'netto' group by p.name having count(*) > 1), 'Netto nur einmal in den Ketten');
insert into tap(line) select ok(not exists (select 1 from probe p, jsonb_array_elements(p.result -> 'chains') c where (c ->> 'nearest_km')::numeric > p.radius), 'Ketten nur im Umkreis');
insert into tap(line) select ok(not exists (select 1 from probe_items where name = 'Hamburg 20 km nur Lidl' and item ->> 'chain_id' <> 'lidl'), 'Märkte-Filter gilt');
insert into tap(line) select ok(not exists (select 1 from probe_items where item ->> 'chain_id' not in (select c ->> 'chain_id' from probe p, jsonb_array_elements(p.result -> 'chains') c where p.name = probe_items.name)), 'Preise nur von Ketten in der Nähe');
insert into tap(line) select ok(not exists (select 1 from probe p, jsonb_array_elements(p.result -> 'rows' -> 'basics') b where nullif(b ->> 'thumb_url', '') is null or (b ->> 'chain_count')::int < 1), 'Basics mit Bild und Kettenzahl');
insert into tap(line) select ok((select max(ms) from probe) < 1500, 'jede Abfrage unter 1,5 s (Ziel 300 ms warm)');
insert into tap(line) select ok((select max(octet_length(result::text)) from probe) < 200000, 'Antwort unter 200 KB roh');
do $chk$ begin
  raise exception E'RESULTS\n%\n%', (select string_agg(line, E'\n' order by n) from tap),
    (select string_agg(name || ': ' || ms || ' ms, ' || octet_length(result::text) || ' B roh, Ketten '
       || jsonb_array_length(result -> 'chains') || ', offers ' || jsonb_array_length(result -> 'rows' -> 'offers')
       || ', observed ' || jsonb_array_length(result -> 'rows' -> 'observed')
       || ', basics ' || jsonb_array_length(result -> 'rows' -> 'basics')
       || ', reduced ' || jsonb_array_length(result -> 'rows' -> 'reduced')
       || ', Kategorien ' || (select string_agg(jsonb_array_length(c -> 'items')::text, '/') from jsonb_array_elements(result -> 'rows' -> 'categories') c),
       E'\n') from probe);
end $chk$;
rollback;
