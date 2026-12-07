-- products ist für Leser nur spaltenweise freigegeben. Die neue Spalte subcategory
-- (20261208090000) braucht dieselbe Lesefreigabe, sonst scheitern public_catalog_articles,
-- public_catalog_categories und catalog_page für anon mit "permission denied".
grant select (subcategory) on public.products to anon, authenticated;
