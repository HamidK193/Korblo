-- Dubletten in der Suche zusammenführen (Auftrag der Koordination 14.12.2026, nach der Suchtabelle).
--
-- Derselbe Artikel steht mit mehreren Barcodes im Katalog (z. B. dreimal „Hähnchen Cordon Bleu Culinea“ 500 g,
-- zweimal „Hähnchen Filetsteaks ja!“ 400 g; 14.12.: rund 1.100 Gruppen mit 2.450 Artikeln). Die Apps führten sie nur
-- innerhalb einer geladenen Seite zusammen (families.ts, mobile/src/lib/families.ts, ProductFamilies.swift), über
-- Seitengrenzen blieben sie doppelt. Der erste Versuch (20261214121000) rechnete den Schlüssel bei jeder Suche und
-- lief in die Zeitgrenze; jetzt steht er vorberechnet in catalog_search.dup_key.
--
-- 1. catalog_dup_key: gleiche Familie (family_key), gleiche Zahlen im Namen (Type 630 ≠ Type 1050, 1,5 % ≠ 3,5 %),
--    gleiche Packung (Einheit, Menge, Anzahl). Ohne Familie oder lesbare Packung kein Schlüssel (nie zusammen).
-- 2. catalog_page zeigt je Schlüssel eine Zeile, Regeln wie in den Apps. Daten bleiben unverändert: Alle Barcodes,
--    Preise und Bilder bleiben an ihren Artikeln, nur die Trefferliste zeigt jede Dublette einmal.
-- 3. public_catalog_categories zählt weiter alle Artikel (unverändert).

create or replace function public.catalog_dup_key(family_key text, name text, package jsonb)
returns text
language sql immutable
set search_path = ''
as $$
  select case when family_key is null or (package ->> 'total') is null
                   or (package ->> 'total') !~ '^[0-9.]+([Ee][+-]?[0-9]+)?$' then null
              else family_key || '|'
                   || coalesce(array_to_string(array(
                        select replace(m[1], ',', '.')
                        from regexp_matches(coalesce(name, ''), '([0-9]+(?:[.,][0-9]+)?)', 'g') as m
                        order by 1), ','), '')
                   || '|' || coalesce(package ->> 'unit', '')
                   || '|' || trim_scale((package ->> 'total')::numeric)::text
                   || '|' || coalesce(package ->> 'count', '1') end
$$;

alter table public.catalog_search add column if not exists dup_key text;
alter table public.catalog_search add column if not exists has_image boolean not null default false;

-- Hat der Artikel ein Bild? Gleiche Quellen wie public_catalog_articles (KI-Bild zur GTIN, verknüpftes Bild,
-- geprüftes eigenes Foto). Nur für die Wahl, welche Dublette gezeigt wird; Bilder liefert weiter die Sicht.
create or replace function public.catalog_article_has_image(article uuid, article_gtin text)
returns boolean
language sql stable
set search_path = ''
as $$
  select exists (select 1 from public.ai_packshots ai where ai.gtin = article_gtin)
      or exists (select 1 from public.article_packshot_links l where l.article_id = article)
      or exists (select 1 from public.off_products o
                 where o.gtin = article_gtin and o.image_reviewed and o.image_url like 'https://%'
                   and o.source_url like 'https://%' and nullif(btrim(o.image_license), '') is not null
                   and nullif(btrim(o.image_attribution), '') is not null)
$$;

-- Bilder entstehen in eigenen Tabellen (Bildjobs) ohne Trigger hierher; der tägliche Preisjob gleicht has_image
-- für Artikel mit Dubletten nach (backend/jobs/price_update_job.py).
create or replace function public.catalog_search_refresh_images()
returns integer
language plpgsql security definer
set search_path = ''
as $$
declare
  changed integer;
begin
  update public.catalog_search s
  set has_image = public.catalog_article_has_image(s.article_id, s.gtin)
  where s.dup_key is not null
    and s.has_image is distinct from public.catalog_article_has_image(s.article_id, s.gtin);
  get diagnostics changed = row_count;
  return changed;
end
$$;

revoke all on function public.catalog_article_has_image(uuid, text) from public, anon, authenticated;
revoke all on function public.catalog_search_refresh_images() from public, anon, authenticated;
grant execute on function public.catalog_search_refresh_images() to service_role;

create or replace function public.catalog_search_refresh(ids uuid[])
returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  if ids is null or cardinality(ids) = 0 then
    return;
  end if;
  delete from public.catalog_search s
  where s.article_id = any(ids)
    and not exists (
      select 1 from public.catalog_articles a join public.products p on p.id = a.product_id
      where a.id = s.article_id and a.review_status = 'verified');
  insert into public.catalog_search as s (article_id, product_id, name, lower_name, haystack, gtin, basic_type,
                                          category, subcategory, extra_categories, price_days, dup_key, has_image)
  select a.id, a.product_id, a.name, lower(a.name), lower(concat_ws(' ', a.name, a.brand_name)), a.gtin, p.basic_type,
         p.category, p.subcategory, coalesce(p.extra_categories, '{}'::text[]),
         coalesce((select range_agg(r) from public.price_observations po
                   cross join lateral (select public.catalog_price_range(po) as r) x
                   where po.article_id = a.id and x.r is not null), '{}'::tstzmultirange),
         public.catalog_dup_key(a.family_key, a.name, a.package),
         public.catalog_article_has_image(a.id, a.gtin)
  from public.catalog_articles a
  join public.products p on p.id = a.product_id
  where a.id = any(ids) and a.review_status = 'verified'
  on conflict (article_id) do update
  set product_id = excluded.product_id, name = excluded.name, lower_name = excluded.lower_name,
      haystack = excluded.haystack, gtin = excluded.gtin, basic_type = excluded.basic_type,
      category = excluded.category, subcategory = excluded.subcategory,
      extra_categories = excluded.extra_categories, price_days = excluded.price_days,
      dup_key = excluded.dup_key, has_image = excluded.has_image
  where (s.product_id, s.name, s.haystack, s.gtin, s.basic_type, s.category, s.subcategory, s.extra_categories,
         s.price_days, s.dup_key, s.has_image)
        is distinct from
        (excluded.product_id, excluded.name, excluded.haystack, excluded.gtin, excluded.basic_type, excluded.category,
         excluded.subcategory, excluded.extra_categories, excluded.price_days, excluded.dup_key, excluded.has_image);
end
$$;

create or replace function public.catalog_search_after_articles()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    perform public.catalog_search_refresh(array(select id from new_rows));
  elsif tg_op = 'UPDATE' then
    perform public.catalog_search_refresh(array(
      select n.id from new_rows n join old_rows o on o.id = n.id
      where (n.name, n.brand_name, n.gtin, n.product_id, n.review_status, n.family_key, n.package)
            is distinct from (o.name, o.brand_name, o.gtin, o.product_id, o.review_status, o.family_key, o.package)));
  else
    delete from public.catalog_search s using old_rows o where s.article_id = o.id;
  end if;
  return null;
end
$$;

revoke all on function public.catalog_search_refresh(uuid[]) from public, anon, authenticated;
revoke all on function public.catalog_search_after_articles() from public, anon, authenticated;

select public.catalog_search_rebuild();

create or replace function public.catalog_page(
  term text default '',
  categories text[] default null,
  after_name text default null,
  after_article uuid default null,
  page_size int default 40,
  subcategories text[] default null,
  only_priced boolean default false
)
returns setof public.public_catalog_articles
language sql stable security invoker
set search_path = ''
as $$
  with input as (
    select lower(btrim(coalesce(term, ''))) as value
  ), words as materialized (
    -- Wie die Namen zerlegt („Coca-Cola“ → coca, cola). Die Teile bestehen nur aus Buchstaben
    -- und Ziffern und sind deshalb ohne Maskierung sicher im regulären Ausdruck und in LIKE.
    select w.word,
           '(^|[^[:alnum:]])' || w.word as word_start,
           '[[:alnum:]]{3}' || w.word || '[ns]?([^[:alnum:]]|$)' as word_end,
           '(^|[^[:alnum:]])' || w.word || '([^[:alnum:]]|$)' as whole_word
    from input
    cross join lateral regexp_split_to_table(input.value, '[^[:alnum:]]+') as w(word)
    where w.word <> ''
  ), basic_types as materialized (
    -- Produkttypen (Basics), deren Name zu allen Suchwörtern passt, z. B. „milch“ → Milch 3,5 % und 1,5 %.
    select t.id
    from public.product_types t
    where exists (select 1 from words)
      and not exists (select 1 from words w where lower(t.name) !~ w.word_start)
  ), search as (
    select i.value,
           i.value ~ '^[0-9]{8,14}$' as barcode,
           exists (select 1 from words) as has_words,
           '%' || coalesce((select w.word from words w order by length(w.word) desc, w.word limit 1), '') || '%'
             as pattern,
           case when i.value ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
                then i.value::uuid end as article_ref
    from input i
  ), found as not materialized (
    -- Wie bisher: ohne Suchwort alle Artikel; mit Suchwörtern nur solche, die jedes Wort enthalten (das längste
    -- filtert über den Trigramm-Index vor); ein Barcode (8–14 Ziffern) nur genaue GTIN-Treffer; dazu genaue
    -- Produkt- oder Artikel-ID, auch wenn der Name sie nicht enthält.
    select s.* from public.catalog_search s
    where not (select barcode from search) and not (select has_words from search)
    union all
    select s.* from public.catalog_search s
    where not (select barcode from search) and (select has_words from search)
      and s.haystack like (select pattern from search)
    union all
    select s.* from public.catalog_search s
    where (select barcode from search) and s.gtin = (select value from search)
    union all
    select s.* from public.catalog_search s
    where not (select barcode from search) and (select has_words from search)
      and s.product_id = (select value from search) and s.haystack not like (select pattern from search)
    union all
    select s.* from public.catalog_search s
    where not (select barcode from search) and (select has_words from search)
      and s.article_id = (select article_ref from search) and s.product_id is distinct from (select value from search)
      and s.haystack not like (select pattern from search)
  ), candidates as not materialized (
    select f.* from found f
    where (categories is null or f.category = any(categories) or f.extra_categories && categories)
      and (subcategories is null or f.subcategory = any(subcategories))
  ), scored as not materialized (
    -- hit 0: alle Suchwörter am Wortanfang (oder genaue GTIN/ID), 1: mindestens eines nur am Wortende,
    -- 2: kein Treffer (wie bisher).
    select c.article_id, c.name, c.basic_type, c.lower_name, c.price_days, c.gtin, c.dup_key, c.has_image, input.value as value,
           case when input.value in (lower(c.gtin), lower(c.product_id), c.article_id::text) then 0
                else coalesce((
                  select max(case when strpos(c.haystack, w.word) = 0 then 2
                                  when c.haystack ~ w.word_start then 0
                                  when c.haystack ~ w.word_end then 1
                                  else 2 end)
                  from words w
                ), 0) end as hit,
           input.value in (lower(c.gtin), lower(c.product_id), c.article_id::text) as exact
    from candidates c
    cross join input
    where char_length(input.value) <= 80
  ), hits as not materialized (
    select s.*,
           case when s.value = '' and not coalesce(only_priced, false) then true
                else s.price_days @> now() end as has_price
    from scored s
    where s.hit < 2
  ), ranked_all as not materialized (
    select s.article_id, s.name, s.exact, s.has_price, s.has_image,
           coalesce(s.dup_key, s.article_id::text) as dup_key,
           case when s.value = '' then 0
                when s.exact or s.basic_type in (select id from basic_types) then 0
                when strpos(s.lower_name, s.value) = 1 then 1
                when not exists (select 1 from words w where s.lower_name !~ w.whole_word) then 2
                else 3 end as rank,
           -- Mit Preis zuerst (0), ohne Suchwort zählt nur der Name.
           case when s.value = '' or s.has_price then 0 else 1 end as no_price,
           count(*) over (partition by coalesce(s.dup_key, s.article_id::text)) as copies
    from hits s
    where not coalesce(only_priced, false) or s.has_price
  ), ranked as not materialized (
    -- Je Dublette eine Zeile (gleiche Familie, gleiche Zahlen im Namen, gleiche Packung; wie families.ts in den
    -- Apps, aber über alle Seiten): der Artikel mit Preis, dann mit Bild, dann der besser passende, dann nach Name.
    -- Ein genauer Treffer (GTIN, ID) bleibt immer sichtbar. „Mit Bild“ aus catalog_search.has_image.
    select d.article_id, d.name, d.rank, d.no_price
    from (
      select a.*, case when a.copies = 1 then 1 else row_number() over (
               partition by a.dup_key
               order by a.no_price, a.has_image desc, a.rank, a.name, a.article_id) end as copy
      from ranked_all a
    ) d
    where d.copy = 1 or d.exact
  ), cursor_key as (
    select k.rank, k.no_price from ranked k where k.article_id = after_article limit 1
  ), page as (
    select r.article_id, r.name, r.rank, r.no_price
    from ranked r
    where (after_name is null and after_article is null)
       or (r.rank, r.no_price, r.name, r.article_id) > (
            coalesce((select rank from cursor_key), 0),
            coalesce((select no_price from cursor_key), 0),
            after_name, after_article)
    order by r.rank, r.no_price, r.name, r.article_id
    limit (greatest(1, least(coalesce(page_size, 40), 100)) + 1)
  )
  -- Nur die Artikel der Seite aus der Katalogansicht holen (Bilder, Preise), je Artikel über den Primärschlüssel.
  -- „offset 0“ hält den Planer davon ab, die Unterabfrage in einen Join mit der ganzen Sicht aufzulösen (sonst
  -- baut er alle 28.000 Artikel samt Bildern auf, kalt mehrere Sekunden).
  select c.*
  from page
  cross join lateral (
    select v.* from public.public_catalog_articles v where v.article_id = page.article_id offset 0
  ) c
  order by page.rank, page.no_price, page.name, page.article_id;
$$;

revoke all on function public.catalog_page(text, text[], text, uuid, int, text[], boolean) from public, anon, authenticated;
grant execute on function public.catalog_page(text, text[], text, uuid, int, text[], boolean) to anon, authenticated, service_role;
