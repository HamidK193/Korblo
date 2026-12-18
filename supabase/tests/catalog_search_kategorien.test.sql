-- Eindeutige Kategoriebegriffe finden katalogisierte Artikel, auch ohne Worttreffer.
begin;
do $test$
declare
  expected uuid[];
  page_ids uuid[];
  page_names text[];
  actual uuid[] := '{}';
  after_name text;
  after_article uuid;
  take int;
begin
  insert into public.products (id, name, category, subcategory, package_size)
  values ('cat-search-tablet', 'Aaa Test Tafelschokolade', 'Süßes & Snacks', 'Schokolade & Riegel', '100 g'),
         ('cat-search-praline', 'Aaa Test Pralinés', 'Süßes & Snacks', 'Schokolade & Riegel', '180 g'),
         ('cat-search-bar', 'Aaa Test Duplo', 'Süßes & Snacks', 'Schokolade & Riegel', '110 g'),
         ('cat-search-other', 'Aaa Test Mandelcreme-Häppchen', 'Süßes & Snacks', 'Schokolade & Riegel', '120 g'),
         ('cat-search-tablet-flavour', 'Aaa Test Milka Schokolade Joghurt', 'Süßes & Snacks', 'Schokolade & Riegel', '100 g'),
         ('cat-search-unpriced', 'Aaa Test Schokoladentafel', 'Süßes & Snacks', 'Schokolade & Riegel', '120 g'),
         ('cat-search-yoghurt', 'Aaa Test Joghurt Schokolade', 'Milch, Molkerei & Eier', 'Joghurt & Quark', '150 g'),
         ('cat-search-whisky', 'Aaa Test Schokoladen-Whisky', 'Süßes & Snacks', 'Schokolade & Riegel', '700 ml'),
         ('cat-search-pastry', 'Aaa Test Schokobrötchen', 'Süßes & Snacks', 'Schokolade & Riegel', '300 g'),
         ('cat-search-souffle', 'Aaa Test Schokoladensoufflé', 'Süßes & Snacks', 'Schokolade & Riegel', '200 g'),
         ('cat-search-cookies', 'Aaa Test Buttergebäck', 'Süßes & Snacks', 'Kekse & Waffeln', '200 g'),
         ('cat-search-cheese', 'Aaa Test Gouda', 'Käse', 'Schnittkäse', '200 g'),
         ('cat-search-supplement', 'Aaa Test Hydralife', 'Tierfutter', 'Katze', '300 g');

  insert into public.catalog_articles (id, product_id, name, gtin, brand_name, product_type, source, source_product_ref,
                                       brand_type, package, review_status, evidence_url)
  select gen_random_uuid(), p.id, p.name, case when p.id = 'cat-search-bar' then '9999999999975' end,
         case when p.id = 'cat-search-other' then 'AaaTestmarke' end,
         'test', 'catalog-search-kategorien', p.id, 'unknown', '{}', 'verified', 'https://example.org/test'
  from public.products p where p.id like 'cat-search-%';

  insert into public.price_observations (id, product_id, article_id, product_name, retailer_name, price,
                                          observed_at, source, is_public, price_basis, country_code)
  select gen_random_uuid(), a.product_id, a.id, a.name, 'Aaa Testmarkt', 1.99, now(), 'catalog-search-kategorien',
         true, 'pack', 'DE'
  from public.catalog_articles a
  where a.source = 'catalog-search-kategorien' and a.product_id <> 'cat-search-unpriced';

  set local role anon;
  assert (select jsonb_object_agg(product_id, search_kind)
          from public.catalog_page('Schokolade', only_priced => true, page_size => 100)
          where product_id like 'cat-search-%') = '{
            "cat-search-tablet":"chocolate_tablet", "cat-search-praline":"chocolate_praline",
            "cat-search-bar":"chocolate_bar", "cat-search-other":null, "cat-search-tablet-flavour":null
          }'::jsonb, 'Schokolade findet genau die passenden, bepreisten Kategorieartikel mit oder ohne Namenswort';
  assert (select count(distinct search_kind)
          from (select search_kind from public.catalog_page('Schokolade', only_priced => true, page_size => 6)
                limit 6) first_six
          where search_kind in ('chocolate_tablet','chocolate_praline','chocolate_bar')) = 3,
    'Unter den ersten sechs Treffern ist je eine belegte Unterart vertreten';
  assert exists (select from public.catalog_page('Schokolade & Riegel', only_priced => true)
                 where product_id = 'cat-search-other'), 'Die Unterkategorie ist unter ihrem vollen Namen erreichbar';
  assert (select array_agg(product_id) from public.catalog_page('Tafelschokolade', only_priced => true)
          where product_id like 'cat-search-%') = array['cat-search-tablet'], 'Tafelschokolade bleibt gezielt';
  assert (select array_agg(product_id) from public.catalog_page('Pralinen', only_priced => true)
          where product_id like 'cat-search-%') = array['cat-search-praline'], 'Pralinen finden auch Pralinés';
  assert (select array_agg(product_id) from public.catalog_page('Schokoriegel', only_priced => true)
          where product_id like 'cat-search-%') = array['cat-search-bar'], 'Schokoriegel finden auch Duplo';
  assert exists (select from public.catalog_page('Schokobrötchen', only_priced => true)
                 where product_id = 'cat-search-pastry'), 'Spezifische Textsuche findet weiterhin Gebäck';
  assert exists (select from public.catalog_page('Schokolade Joghurt', only_priced => true)
                 where product_id = 'cat-search-yoghurt'), 'Eine kombinierte Wortsuche bleibt präzise';
  assert (select array_agg(product_id) from public.catalog_page('9999999999975', only_priced => true)) =
      array['cat-search-bar'], 'GTIN bleibt exakt';
  assert (select array_agg(product_id) from public.catalog_page('AaaTestmarke', only_priced => true)) =
      array['cat-search-other'], 'Markensuche bleibt exakt am Suchtext';
  assert exists (select from public.catalog_page('KAeSE', only_priced => true) where product_id = 'cat-search-cheese'),
    'Eine andere Hauptkategorie findet Artikel auch ohne Namenswort; Umlaut-Umschrift und Großschreibung gelten';
  assert exists (select from public.catalog_page('Kekse und Waffeln', only_priced => true)
                 where product_id = 'cat-search-cookies'), 'Der Taxonomiebegriff funktioniert mit ausgeschriebenem und';
  assert exists (select from public.catalog_page('Kekse', only_priced => true) where product_id = 'cat-search-cookies'),
    'Ein eindeutiger Alias nutzt die Unterkategorie';
  assert not exists (select from public.catalog_page('Schokolade', only_priced => true, categories => array['Getränke'])),
    'Der Kategoriefilter gilt auch für die Produktsuche';
  assert not exists (select from public.catalog_page('Süßes & Snacks', only_priced => true,
                                                     subcategories => array['Kekse & Waffeln'])
                     where subcategory is distinct from 'Kekse & Waffeln'),
    'Der Unterkategoriefilter gilt auch für einen breiten Taxonomiebegriff';
  assert exists (select from public.catalog_page('Tafelschokolade', only_priced => false, page_size => 100)
                 where product_id = 'cat-search-unpriced' and not has_price), 'Optional können Artikel ohne Preis erscheinen';
  assert (select array_agg(search_kind) from public.catalog_page('Katzen-Ergänzungsfutter', only_priced => true)
          where product_id = 'cat-search-supplement') = array['cat_supplement'], 'Katzen-Ergänzungsfutter ist gezielt suchbar';
  assert public.catalog_search_intent('Ergänzungsfutter') is null, 'Ergänzungsfutter allein ist nicht katzenspezifisch';

  select array_agg(r.article_id order by r.ordinality) into expected
  from (select article_id, ordinality from public.catalog_page('Schokolade', only_priced => true,
        page_size => 12) with ordinality order by ordinality limit 12) r;
  for i in 1..4 loop
    select array_agg(r.name order by r.ordinality), array_agg(r.article_id order by r.ordinality)
    into page_names, page_ids
    from public.catalog_page('Schokolade', after_name => after_name, after_article => after_article,
                             only_priced => true, page_size => 3) with ordinality r;
    take := least(coalesce(cardinality(page_names), 0), 3);
    exit when take = 0;
    actual := actual || page_ids[1:take];
    after_name := page_names[take];
    after_article := page_ids[take];
  end loop;
  assert actual = expected, 'Die Unterart-Reihenfolge bleibt über Seiten stabil';
  reset role;
end;
$test$;
rollback;
