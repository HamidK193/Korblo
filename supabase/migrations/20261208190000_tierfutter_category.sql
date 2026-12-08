-- „Baby & Tier“ wird zu zwei Gängen: „Baby“ und „Tierfutter“ (Hund, Katze, Weitere Tiere & Zubehör),
-- wie in data/categories.json. Die Produkte werden hier grob umgehängt, damit Website und App
-- sofort stimmen; die genaue Unterkategorie schreibt danach backend/jobs/recategorize_products.py.

insert into public.catalog_categories (id, name, parent_id, position) values
  ('baby', 'Baby', null, 13),
  ('tier', 'Tierfutter', null, 14),
  ('baby/baby', 'Babynahrung & Pflege', 'baby', 0),
  ('tier/hund', 'Hund', 'tier', 0),
  ('tier/katze', 'Katze', 'tier', 1),
  ('tier/weitere', 'Weitere Tiere & Zubehör', 'tier', 2)
on conflict (id) do update set name = excluded.name, parent_id = excluded.parent_id, position = excluded.position;

update public.catalog_categories set position = 15 where id = 'sonstiges';

-- Unterkategorien hängen mit "on delete cascade" daran.
delete from public.catalog_categories where id = 'baby-tier';

update public.products
set category = 'Tierfutter',
    subcategory = case
      when name ~* 'hunde|welpen' then 'Hund'
      when name ~* 'katze|kitten' then 'Katze'
      else 'Weitere Tiere & Zubehör'
    end
where category = 'Baby & Tier'
  and (subcategory = 'Tierbedarf' or name ~* 'hunde|welpen|katze|kitten|tierfutter|vogelfutter|kleintier|leckerli|streu');

update public.products
set category = 'Baby', subcategory = 'Babynahrung & Pflege'
where category = 'Baby & Tier';
