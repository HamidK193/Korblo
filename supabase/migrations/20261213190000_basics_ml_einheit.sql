-- Ketchup, Mayonnaise und Senf heißen „(je 500 ml)“ bzw. „(je 250 ml)“, hatten aber reference_unit „g“
-- (Fund der Website 13.12.2026: Karte „Senf“ zeigte „250 g“). recategorize_products.type_rows nimmt bei Typen mit
-- g und ml jetzt die Einheit aus dem Namen. Alle übrigen 67 Basics stimmen mit Name und Bezugsmenge überein.
update public.product_types set reference_unit = 'ml'
where id in ('ketchup_500', 'mayonnaise_500', 'mustard_250') and reference_unit <> 'ml';
