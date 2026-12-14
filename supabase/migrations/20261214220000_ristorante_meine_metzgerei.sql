-- Zwei Funde der Koordination aus start_page (14.12.2026).
--
-- 1. „Ristorante Salame Dr. Oetker“ (kaufDA, Edeka, eigener Angebotsartikel) ist derselbe Artikel wie
--    „Ristorante Pizza Salame Dr. Oetker“ 320 g (GTIN 4001724819004). kaufDA lässt „Pizza“ weg, deshalb passte die
--    Familie nicht. Der kaufDA-Job ordnet solche Angebote jetzt zu, wenn sich die Familie nur um ein allgemeines
--    Produktwort unterscheidet (kaufda_offers_agent.match_near_family); der schon gespeicherte Preis zieht hier um.
-- 2. Marke „Meinen Metzgerei“ (Open Food Facts) heißt „Meine Metzgerei“ (product_names.BRAND_OVERRIDES).

update public.price_observations
set article_id = '90cf3a99-8720-5f82-96cf-aa5ab3666a22', product_id = 'gtin_4001724819004'
where article_id = 'e7b348e1-d318-5b62-b2de-ef8f249bc7ca'
  and exists (select 1 from public.catalog_articles where id = '90cf3a99-8720-5f82-96cf-aa5ab3666a22');

update public.catalog_articles
set brand_name = 'Meine Metzgerei', name = replace(name, 'Meinen Metzgerei', 'Meine Metzgerei')
where brand_name = 'Meinen Metzgerei' or name like '%Meinen Metzgerei%';

update public.price_observations
set brand_name = 'Meine Metzgerei', product_name = replace(product_name, 'Meinen Metzgerei', 'Meine Metzgerei')
where brand_name = 'Meinen Metzgerei' or product_name like '%Meinen Metzgerei%';

update public.products
set name = replace(name, 'Meinen Metzgerei', 'Meine Metzgerei')
where name like '%Meinen Metzgerei%';
