-- The verified catalog is browseable independently of the current price view.
-- Join the image to the article's exact GTIN and expose only a reviewed front.
create view public.public_catalog_articles with (security_invoker = true) as
select a.id as article_id, a.product_id, a.gtin, a.name, a.brand_name, a.brand_type,
       p.category, p.package_size,
       approved.image_url,
       case when regexp_replace(approved.image_url, '\.(100|200|400|full)\.[a-z]+$', '')
                 = regexp_replace(approved.image_thumb_url, '\.(100|200|400|full)\.[a-z]+$', '')
            then approved.image_thumb_url end as image_thumb_url,
       approved.source_url as image_source_url, approved.image_license, approved.image_attribution,
       o.source_url, coalesce(o.labels_tags, '{}'::text[]) as labels_tags
from public.catalog_articles a
join public.products p on p.id = a.product_id
left join public.off_products o on o.gtin = a.gtin
left join lateral (
  select o.image_url, o.image_thumb_url, o.source_url, o.image_license, o.image_attribution
  where o.image_reviewed
    and o.image_url like 'https://%'
    and o.source_url like 'https://%'
    and nullif(btrim(o.image_license), '') is not null
    and nullif(btrim(o.image_attribution), '') is not null
) approved on true
where a.review_status = 'verified';

revoke all on public.public_catalog_articles from public, anon, authenticated;
grant select on public.public_catalog_articles to anon, authenticated, service_role;

create view public.public_catalog_categories with (security_invoker = true) as
select category, count(*) as article_count
from public.public_catalog_articles
group by category;

revoke all on public.public_catalog_categories from public, anon, authenticated;
grant select on public.public_catalog_categories to anon, authenticated, service_role;

create function public.catalog_page(
  term text default '',
  categories text[] default null,
  after_name text default null,
  after_article uuid default null,
  page_size int default 40
)
returns setof public.public_catalog_articles
language sql stable security invoker
set search_path = ''
as $$
  with input as (
    select lower(btrim(coalesce(term, ''))) as value
  ), words as (
    select w.word from input
    cross join lateral regexp_split_to_table(input.value, '[[:space:]]+') as w(word)
    where w.word <> ''
  )
  select c.*
  from public.public_catalog_articles c, input
  where char_length(input.value) <= 80
    and (categories is null or c.category = any(categories))
    and ((after_name is null and after_article is null)
         or (c.name, c.article_id) > (after_name, after_article))
    and (input.value in (lower(c.gtin), lower(c.product_id), c.article_id::text)
         or not exists (
           select 1 from words
           where strpos(lower(concat_ws(' ', c.name, c.brand_name)), words.word) = 0
         ))
  order by c.name, c.article_id
  limit (greatest(1, least(coalesce(page_size, 40), 100)) + 1);
$$;

revoke all on function public.catalog_page(text, text[], text, uuid, int) from public, anon, authenticated;
grant execute on function public.catalog_page(text, text[], text, uuid, int) to anon, authenticated, service_role;

-- A new photograph needs its own review. Metadata-only refreshes retain approval.
create function private.invalidate_changed_packshot_review()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.image_reviewed and new.image_url is distinct from old.image_url then
    new.image_reviewed := false;
  end if;
  return new;
end;
$$;

revoke all on function private.invalidate_changed_packshot_review() from public, anon, authenticated;
create trigger off_product_image_review
before update of image_url on public.off_products
for each row execute function private.invalidate_changed_packshot_review();

-- Correct categories supported by a specific product name and matching OFF tags.
-- Contradictory records and category assignments from other sources are left for review.
with corrections as (
  select p.id,
    case
      when lower(o.name) ~ 'kokos[ -]?milch'
        and o.categories_tags && array['en:coconut-milks', 'en:coconut-milks-and-creams']
        and not o.categories_tags && array['en:coconut-based-drinks', 'en:frozen-foods'] then 'Trockenware'
      when o.categories_tags && array['en:oat-based-drinks', 'en:soy-based-drinks', 'en:almond-based-drinks',
                                     'en:rice-based-drinks', 'en:coconut-based-drinks'] then 'Getränke'
    end as category
  from public.off_products o
  join public.products p on p.id = 'gtin_' || o.gtin and o.gtin = any(p.barcodes)
  where p.category in ('Molkerei', 'Sonstiges', 'Trockenware', 'Getränke')
)
update public.products p
set category = c.category
from corrections c
where c.id = p.id and c.category is not null and p.category <> c.category;

-- Front photos reviewed against variant/pack on 06.12.2026.
-- Exact URL protects against concurrent image replacements.
update public.off_products o
set image_reviewed = true
from (values
  ('4056489721413', 'https://images.openfoodfacts.org/images/products/405/648/972/1413/front_de.84.400.jpg'),
  ('6410500090014', 'https://images.openfoodfacts.org/images/products/641/050/009/0014/front_de.257.400.jpg'),
  ('8000500309469', 'https://images.openfoodfacts.org/images/products/800/050/030/9469/front_fr.421.400.jpg'),
  ('4008400221021', 'https://images.openfoodfacts.org/images/products/400/840/022/1021/front_fr.331.400.jpg'),
  ('0078895126396', 'https://images.openfoodfacts.org/images/products/007/889/512/6396/front_en.220.400.jpg'),
  ('4056489105381', 'https://images.openfoodfacts.org/images/products/405/648/910/5381/front_de.49.400.jpg'),
  ('8000500272442', 'https://images.openfoodfacts.org/images/products/800/050/027/2442/front_de.175.400.jpg'),
  ('4008400290829', 'https://images.openfoodfacts.org/images/products/400/840/029/0829/front_fr.219.400.jpg'),
  ('20026394', 'https://images.openfoodfacts.org/images/products/20026394/front_de.45.400.jpg'),
  ('4067796168341', 'https://images.openfoodfacts.org/images/products/406/779/616/8341/front_de.33.400.jpg')
) as reviewed(gtin, image_url)
where o.gtin = reviewed.gtin and o.image_url = reviewed.image_url;

-- Individual category corrections from the same product review.
update public.products p
set category = checked.category
from (values
  ('4014400932959', 'Trockenware', 'Süßigkeiten'),
  ('20026394', 'Gemüse', 'Trockenware'),
  ('4067796168341', 'Frische', 'Trockenware'),
  ('20316488', 'Frische', 'Gemüse')
) as checked(gtin, previous, category)
where p.id = 'gtin_' || checked.gtin and checked.gtin = any(p.barcodes)
  and p.category = checked.previous;
