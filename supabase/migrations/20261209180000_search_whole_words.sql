-- Suche nach Wortteilen statt beliebiger Buchstabenfolgen (09.12.2026).
-- Bisher reichte „cola“ irgendwo im Namen: Chocolate, Rucola, Agricola. Jetzt muss jedes Suchwort
--   1. ein Wort beginnen: Cola, Coca-Cola, Colabier, „kohle“ → Kohlensäure, oder
--   2. ein zusammengesetztes Wort beenden, mit mindestens drei Zeichen davor und höchstens -n/-s
--      danach: „milch“ → Vollmilch, „wasser“ → Mineralwasser, „tomate“ → Cherrytomaten.
-- Treffer am Wortanfang kommen vor Treffern am Wortende, je Stufe alphabetisch. Der Cursor
-- (after_name, after_article) bleibt gleich: Die Stufe des letzten Eintrags berechnet die Funktion.
-- Gleiche Regel in den Apps: ios/…/PreisfuchsDomain/SearchWords.swift, mobile/src/lib/search-words.ts.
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
           '[[:alnum:]]{3}' || w.word || '[ns]?([^[:alnum:]]|$)' as word_end
    from input
    cross join lateral regexp_split_to_table(input.value, '[^[:alnum:]]+') as w(word)
    where w.word <> ''
  ), scored as not materialized (
    -- Stufe 0: alle Suchwörter am Wortanfang (oder genaue GTIN/ID), 1: mindestens eines nur am
    -- Wortende, 2: kein Treffer.
    select c.article_id, c.name,
           case when input.value in (lower(c.gtin), lower(c.product_id), c.article_id::text) then 0
                else coalesce((
                  select max(case when strpos(t.haystack, w.word) = 0 then 2
                                  when t.haystack ~ w.word_start then 0
                                  when t.haystack ~ w.word_end then 1
                                  else 2 end)
                  from words w
                ), 0) end as tier
    from public.public_catalog_articles c
    cross join input
    cross join lateral (select lower(concat_ws(' ', c.name, c.brand_name)) as haystack) t
    where char_length(input.value) <= 80
      and (categories is null or c.category = any(categories) or c.extra_categories && categories)
      and (subcategories is null or c.subcategory = any(subcategories))
  ), page as (
    select s.article_id, s.name, s.tier
    from scored s
    where s.tier < 2
      and ((after_name is null and after_article is null)
           or (s.tier, s.name, s.article_id) > (
                coalesce((select k.tier from scored k
                          where k.article_id = after_article and k.tier < 2 limit 1), 0),
                after_name, after_article))
    -- „Mit Preis zuerst“ sortieren die Apps je geladener Menge.
    order by s.tier, s.name, s.article_id
    limit (greatest(1, least(coalesce(page_size, 40), 100)) + 1)
  )
  select c.*
  from page
  join public.public_catalog_articles c on c.article_id = page.article_id
  order by page.tier, page.name, page.article_id;
$$;

revoke all on function public.catalog_page(text, text[], text, uuid, int, text[]) from public, anon, authenticated;
grant execute on function public.catalog_page(text, text[], text, uuid, int, text[]) to anon, authenticated, service_role;
