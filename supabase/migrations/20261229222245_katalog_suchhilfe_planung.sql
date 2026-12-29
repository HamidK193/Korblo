-- Die seitlichen Suchhilfen liefern null oder einen Treffer: Die Haushaltsbegriffe
-- sind eindeutig, die Kategorien prüfen count(*) = 1 und die Phrasen wählen limit 1.
-- Die Zeilenschätzung verhindert aufgeblähte Pläne im paginierten öffentlichen Katalog.
alter function public.catalog_household_items(text) rows 1;
alter function public.catalog_search_category(text) rows 1;
alter function public.catalog_search_phrase(text) rows 1;
