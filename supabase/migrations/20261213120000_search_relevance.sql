-- Suchtreffer nach Treffergüte statt nur nach Namen (13.12.2026, gemeldet vom iPhone-Chat, gilt für alle).
-- Bisher begann „butter“ mit „3D-Butter“ und „Backaroma Butter-Vanille“, „milch“ mit „Abendbrei Milch …“.
-- Welche Artikel Treffer sind, bleibt wie in 20261209180000_search_whole_words.sql; nur die Reihenfolge ändert sich:
--   0. Basics, deren Name zum Suchwort passt (Artikel eines Produkttyps wie „Milch 3,5 % · 1 l“, jedes
--      Suchwort am Wortanfang im Namen des Typs), und genaue GTIN/ID,
--   1. der Name beginnt mit dem Suchwort,
--   2. jedes Suchwort steht als ganzes Wort im Namen,
--   3. übrige Treffer (Wortteile, Wortende wie „Vollmilch“, nur über den Markennamen).
-- In jeder Stufe Artikel mit Preis vor Artikeln ohne, dann nach Namen, dann nach Artikel-ID.
-- Ohne Suchwort (nur Kategorie) bleibt es bei Name und Artikel-ID.
-- Signatur, Parameter und Rückgabe bleiben gleich. Der Cursor (after_name, after_article) auch: Stufe und
-- Preis-Merkmal des letzten Artikels bestimmt die Funktion selbst aus after_article.
create or replace function public.catalog_page(
  term text default '',
  categories text[] default null,
  after_name text default null,
  after_article uuid default null,
  page_size int default 40,
  subcategories text[] default null
)
returns setof public.public_catalog_articles
language sql stable security invoker
set search_path = ''
as $$
  with input as (
    select lower(btrim(coalesce(term, ''))) as value
  ), words as materialized (
    -- Wie die Namen zerlegt („Coca-Cola“ → coca, cola). Die Teile bestehen nur aus Buchstaben
    -- und Ziffern und sind deshalb ohne Maskierung sicher im regulären Ausdruck.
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
  ), scored as not materialized (
    -- hit 0: alle Suchwörter am Wortanfang (oder genaue GTIN/ID), 1: mindestens eines nur am Wortende,
    -- 2: kein Treffer (wie bisher).
    select c.article_id, c.name, c.basic_type, c.has_price, input.value as value, n.lower_name,
           case when input.value in (lower(c.gtin), lower(c.product_id), c.article_id::text) then 0
                else coalesce((
                  select max(case when strpos(t.haystack, w.word) = 0 then 2
                                  when t.haystack ~ w.word_start then 0
                                  when t.haystack ~ w.word_end then 1
                                  else 2 end)
                  from words w
                ), 0) end as hit,
           input.value in (lower(c.gtin), lower(c.product_id), c.article_id::text) as exact
    from public.public_catalog_articles c
    cross join input
    cross join lateral (select lower(concat_ws(' ', c.name, c.brand_name)) as haystack) t
    cross join lateral (select lower(c.name) as lower_name) n
    where char_length(input.value) <= 80
      and (categories is null or c.category = any(categories) or c.extra_categories && categories)
      and (subcategories is null or c.subcategory = any(subcategories))
  ), ranked as not materialized (
    select s.article_id, s.name,
           case when s.value = '' then 0
                when s.exact or s.basic_type in (select id from basic_types) then 0
                when strpos(s.lower_name, s.value) = 1 then 1
                when not exists (select 1 from words w where s.lower_name !~ w.whole_word) then 2
                else 3 end as rank,
           -- Mit Preis zuerst (0), ohne Suchwort zählt nur der Name.
           case when s.value = '' or s.has_price then 0 else 1 end as no_price
    from scored s
    where s.hit < 2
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
  select c.*
  from page
  join public.public_catalog_articles c on c.article_id = page.article_id
  order by page.rank, page.no_price, page.name, page.article_id;
$$;

revoke all on function public.catalog_page(text, text[], text, uuid, int, text[]) from public, anon, authenticated;
grant execute on function public.catalog_page(text, text[], text, uuid, int, text[]) to anon, authenticated, service_role;
