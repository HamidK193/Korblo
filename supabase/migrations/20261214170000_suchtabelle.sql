-- Vorberechnete Suchtabelle (Auftrag der Koordination 14.12.2026: „Suche auch beim ersten Aufruf unter 1 Sekunde,
-- ohne 57014“).
--
-- catalog_page las bisher für jede Suche alle 28.000 geprüften Artikel samt Produkt (Join) und prüfte für jeden
-- Treffer die Preisbeobachtungen. Beim ersten Aufruf (kalter Cache) dauerte das Sekunden.
--
-- 1. public.catalog_search: eine schmale Zeile je Artikel aus public_catalog_articles (geprüft, mit Produkt) mit
--    Name, Suchtext (Name + Marke, klein), GTIN, Kategorie, Unterkategorie, Zusatzkategorien, Basic-Typ und
--    price_days: die Zeiträume, in denen der Artikel einen sichtbaren Preis hat (gleiche Regeln wie
--    public_catalog_articles.has_price). „Hat Preis“ ist dann price_days @> now(), ohne Zugriff auf die Preise.
-- 2. Die Tabelle schreibt sich selbst nach: Trigger auf catalog_articles, products und price_observations
--    aktualisieren die betroffenen Artikel. Kein Job muss etwas aufrufen; Bildjobs schreiben nicht in die Tabelle
--    (Bilder holt die Seite weiterhin aus public_catalog_articles, nur für ihre ≤ 41 Zeilen).
-- 3. Trigramm-Index auf den Suchtext: Die Suche liest nur Artikel, die das längste Suchwort enthalten.
-- 4. catalog_page und public_catalog_categories lesen aus der Tabelle. Parameter, Reihenfolge, Cursor und
--    Rückgabe bleiben wie 20261214150000_suche_schneller.sql.
--
-- Zeitgrenzen: valid_from/valid_until sind Tage und werden wie current_date in der Zeitzone der Sitzung gelesen
-- (Supabase: UTC). Neu aufbauen: select public.catalog_search_rebuild();

create table if not exists public.catalog_search (
  article_id uuid primary key references public.catalog_articles(id) on delete cascade,
  product_id text not null,
  name text not null,
  lower_name text not null,
  haystack text not null,
  gtin text,
  basic_type text,
  category text,
  subcategory text,
  extra_categories text[] not null default '{}',
  price_days tstzmultirange not null default '{}'
);

comment on table public.catalog_search is
  'Suchtabelle für catalog_page, je Artikel aus public_catalog_articles; Trigger halten sie aktuell (20261214170000).';

create index if not exists idx_catalog_search_haystack_trgm
  on public.catalog_search using gin (haystack extensions.gin_trgm_ops);
create index if not exists idx_catalog_search_gtin on public.catalog_search(gtin) where gtin is not null;
create index if not exists idx_catalog_search_product on public.catalog_search(product_id);

alter table public.catalog_search enable row level security;
drop policy if exists catalog_search_read on public.catalog_search;
create policy catalog_search_read on public.catalog_search for select to anon, authenticated using (true);
revoke all on public.catalog_search from public, anon, authenticated;
grant select on public.catalog_search to anon, authenticated;
grant all on public.catalog_search to service_role;

-- Zeitraum, in dem eine Beobachtung als Preis zählt (gleiche Bedingungen wie public_catalog_articles.has_price):
-- ab observed_at und valid_from, bis valid_until (ganzer Tag) bzw. 90 Tage nach observed_at ohne Enddatum und
-- 7 Tage für Aktionen ohne Enddatum. NULL, wenn die Beobachtung nie zählt.
create or replace function public.catalog_price_range(po public.price_observations)
returns tstzrange
language sql stable
set search_path = ''
as $$
  select case when lower_bound <= upper_bound then tstzrange(lower_bound, upper_bound, '[]') end
  from (
    select greatest(po.observed_at, po.valid_from::timestamptz) as lower_bound,
           least(
             case when po.valid_until is not null then (po.valid_until + 1)::timestamptz - interval '1 microsecond' end,
             case when po.valid_until is null then po.observed_at + interval '90 days' end,
             case when po.valid_until is null and po.offer_type is distinct from 'regular'
                  then po.observed_at + interval '7 days' end
           ) as upper_bound
    where po.is_public and po.country_code = 'DE' and po.price_basis = 'pack' and po.observed_at is not null
  ) b
$$;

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
                                          category, subcategory, extra_categories, price_days)
  select a.id, a.product_id, a.name, lower(a.name), lower(concat_ws(' ', a.name, a.brand_name)), a.gtin, p.basic_type,
         p.category, p.subcategory, coalesce(p.extra_categories, '{}'::text[]),
         coalesce((select range_agg(r) from public.price_observations po
                   cross join lateral (select public.catalog_price_range(po) as r) x
                   where po.article_id = a.id and x.r is not null), '{}'::tstzmultirange)
  from public.catalog_articles a
  join public.products p on p.id = a.product_id
  where a.id = any(ids) and a.review_status = 'verified'
  on conflict (article_id) do update
  set product_id = excluded.product_id, name = excluded.name, lower_name = excluded.lower_name,
      haystack = excluded.haystack, gtin = excluded.gtin, basic_type = excluded.basic_type,
      category = excluded.category, subcategory = excluded.subcategory,
      extra_categories = excluded.extra_categories, price_days = excluded.price_days
  where (s.product_id, s.name, s.haystack, s.gtin, s.basic_type, s.category, s.subcategory, s.extra_categories,
         s.price_days)
        is distinct from
        (excluded.product_id, excluded.name, excluded.haystack, excluded.gtin, excluded.basic_type, excluded.category,
         excluded.subcategory, excluded.extra_categories, excluded.price_days);
end
$$;

create or replace function public.catalog_search_rebuild()
returns bigint
language plpgsql security definer
set search_path = ''
as $$
declare
  written bigint;
begin
  delete from public.catalog_search s
  where not exists (
    select 1 from public.catalog_articles a join public.products p on p.id = a.product_id
    where a.id = s.article_id and a.review_status = 'verified');
  perform public.catalog_search_refresh(array(select a.id from public.catalog_articles a));
  select count(*) into written from public.catalog_search;
  return written;
end
$$;

revoke all on function public.catalog_price_range(public.price_observations) from public, anon, authenticated;
revoke all on function public.catalog_search_refresh(uuid[]) from public, anon, authenticated;
revoke all on function public.catalog_search_rebuild() from public, anon, authenticated;
grant execute on function public.catalog_search_refresh(uuid[]) to service_role;
grant execute on function public.catalog_search_rebuild() to service_role;

-- Trigger: je Anweisung einmal, mit den geänderten Zeilen (Übergangstabellen; je Ereignis ein eigener Trigger).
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
      where (n.name, n.brand_name, n.gtin, n.product_id, n.review_status)
            is distinct from (o.name, o.brand_name, o.gtin, o.product_id, o.review_status)));
  else
    delete from public.catalog_search s using old_rows o where s.article_id = o.id;
  end if;
  return null;
end
$$;

create or replace function public.catalog_search_after_products()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    perform public.catalog_search_refresh(array(
      select a.id from new_rows n join old_rows o on o.id = n.id
      join public.catalog_articles a on a.product_id = n.id
      where (n.category, n.subcategory, n.extra_categories, n.basic_type)
            is distinct from (o.category, o.subcategory, o.extra_categories, o.basic_type)));
  elsif tg_op = 'INSERT' then
    perform public.catalog_search_refresh(array(
      select a.id from new_rows n join public.catalog_articles a on a.product_id = n.id));
  else
    delete from public.catalog_search s using old_rows o where s.product_id = o.id;
  end if;
  return null;
end
$$;

create or replace function public.catalog_search_after_prices()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    perform public.catalog_search_refresh(array(
      select distinct article_id from new_rows where article_id is not null));
  elsif tg_op = 'UPDATE' then
    perform public.catalog_search_refresh(array(
      select distinct x.article_id from (
        select n.article_id from new_rows n join old_rows o on o.id = n.id
        where (n.article_id, n.is_public, n.country_code, n.price_basis, n.observed_at, n.valid_from, n.valid_until,
               n.offer_type)
              is distinct from
              (o.article_id, o.is_public, o.country_code, o.price_basis, o.observed_at, o.valid_from, o.valid_until,
               o.offer_type)
        union
        select o.article_id from new_rows n join old_rows o on o.id = n.id
        where n.article_id is distinct from o.article_id
      ) x where x.article_id is not null));
  else
    perform public.catalog_search_refresh(array(
      select distinct article_id from old_rows where article_id is not null));
  end if;
  return null;
end
$$;

revoke all on function public.catalog_search_after_articles() from public, anon, authenticated;
revoke all on function public.catalog_search_after_products() from public, anon, authenticated;
revoke all on function public.catalog_search_after_prices() from public, anon, authenticated;

drop trigger if exists catalog_search_articles_insert on public.catalog_articles;
drop trigger if exists catalog_search_articles_update on public.catalog_articles;
drop trigger if exists catalog_search_articles_delete on public.catalog_articles;
create trigger catalog_search_articles_insert after insert on public.catalog_articles
  referencing new table as new_rows for each statement execute function public.catalog_search_after_articles();
create trigger catalog_search_articles_update after update on public.catalog_articles
  referencing old table as old_rows new table as new_rows
  for each statement execute function public.catalog_search_after_articles();
create trigger catalog_search_articles_delete after delete on public.catalog_articles
  referencing old table as old_rows for each statement execute function public.catalog_search_after_articles();

drop trigger if exists catalog_search_products_insert on public.products;
drop trigger if exists catalog_search_products_update on public.products;
drop trigger if exists catalog_search_products_delete on public.products;
create trigger catalog_search_products_insert after insert on public.products
  referencing new table as new_rows for each statement execute function public.catalog_search_after_products();
create trigger catalog_search_products_update after update on public.products
  referencing old table as old_rows new table as new_rows
  for each statement execute function public.catalog_search_after_products();
create trigger catalog_search_products_delete after delete on public.products
  referencing old table as old_rows for each statement execute function public.catalog_search_after_products();

drop trigger if exists catalog_search_prices_insert on public.price_observations;
drop trigger if exists catalog_search_prices_update on public.price_observations;
drop trigger if exists catalog_search_prices_delete on public.price_observations;
create trigger catalog_search_prices_insert after insert on public.price_observations
  referencing new table as new_rows for each statement execute function public.catalog_search_after_prices();
create trigger catalog_search_prices_update after update on public.price_observations
  referencing old table as old_rows new table as new_rows
  for each statement execute function public.catalog_search_after_prices();
create trigger catalog_search_prices_delete after delete on public.price_observations
  referencing old table as old_rows for each statement execute function public.catalog_search_after_prices();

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
    select c.article_id, c.name, c.basic_type, c.lower_name, c.price_days, input.value as value,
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
  ), ranked as not materialized (
    select s.article_id, s.name,
           case when s.value = '' then 0
                when s.exact or s.basic_type in (select id from basic_types) then 0
                when strpos(s.lower_name, s.value) = 1 then 1
                when not exists (select 1 from words w where s.lower_name !~ w.whole_word) then 2
                else 3 end as rank,
           -- Mit Preis zuerst (0), ohne Suchwort zählt nur der Name.
           case when s.value = '' or s.has_price then 0 else 1 end as no_price
    from hits s
    where not coalesce(only_priced, false) or s.has_price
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

create or replace view public.public_catalog_categories with (security_invoker = true) as
with memberships as (
  -- Dieselben Artikel wie public_catalog_articles (die Suchtabelle führt genau diese), nur die Kategorien.
  select s.category from public.catalog_search s
  union all
  select extra.category
  from public.catalog_search s
  cross join lateral unnest(s.extra_categories) as extra(category)
  where extra.category is distinct from s.category
)
select m.category, count(*) as article_count,
       (select c.id from public.catalog_categories c
        where c.parent_id is null and c.name = m.category order by c.id limit 1) as category_id,
       coalesce((select c.position from public.catalog_categories c
                 where c.parent_id is null and c.name = m.category order by c.id limit 1), 999) as position
from memberships m
group by m.category;
