begin;
do $$
declare
  msg text;
begin
  with ids(id) as (
    select unnest(array[
      'd5018512-d7be-59ef-84d6-6da4cbabc356','2b5be44e-936f-53cf-ae68-f6dca86544c0','63e33992-23ba-59ad-a455-3abeed6385bd',
      '07608edf-99e6-54dd-b0a0-19f2678fe33f','0c8be375-270f-5551-87c4-a063747ac49b','23e26de1-be5f-5fb5-bccc-69b3b1f7b55d',
      '4314b5dd-711f-5b39-9c72-41bb65fda852','4be21a93-8d55-51ea-8d01-cf735e78f5a8','6e507c45-96c6-573e-9e77-6b7563980d02',
      '706f5199-7c46-5e5f-9dcb-18fbf713831e','809350f8-39ae-5de2-8431-ee2045d3ed10','84230d99-3e61-536a-9fb6-c36f701ffc15',
      '8c2af368-ba01-5161-9b60-0f27be26a8b0','a5412dff-59de-5e48-84ec-fad9d8239264','a5ae57af-fb8b-5363-8663-b8a0f2748014',
      'a770c87a-d797-5fe7-a935-67da713cf103','a8888d15-1633-5a96-8c38-27255b64445d','b485aef5-27ac-5961-ad4e-f92a993069c4',
      'b52f569d-e0a6-5f50-8f9e-b2071ecfee3a','b755b922-6399-538c-a336-dfa10cfbd1f1','c230b689-af1d-5dcc-8db7-5266a0a42ffe',
      'd78fbd23-ac32-5c5c-995d-3fe5c7acd6d2','e7c62d42-62d4-5c59-89e1-d5ec228b8e79','eccfb8fa-f721-542d-833d-3a4cf19f032f',
      'f2027d2d-f5a2-550f-af71-55687f4b1f49','f558f101-e93a-5c0f-8517-86005c8b74db']::uuid[])
  ), t as (
    select a.*, p.subcategory from public.catalog_articles a join public.products p on p.id = a.product_id
    where a.brand_type = 'unbranded' and a.id not in (select id from ids)
  )
  select 'ZIEL ' || count(*) || E'\nQUELLEN ' || (select string_agg(source || '=' || n, ', ') from (select source, count(*) n from t group by 1 order by 2 desc) s)
    || E'\nVOR_0836 ' || (select count(*) from t where created_at < '2026-12-14 07:36+00')
    || E'\nVOR_0836_NAMEN ' || coalesce((select string_agg(name || ' [' || source || ', ' || created_at::date || ']', '; ') from (select * from t where created_at < '2026-12-14 07:36+00' order by created_at limit 40) s), '-')
    || E'\nNEUTRAL_LINKS ' || (select count(*) from t join public.article_packshot_links l on l.article_id = t.id where l.neutral_key is not null)
    || E'\nNEUTRAL_NAMEN ' || coalesce((select string_agg(t.name || '=' || l.neutral_key, '; ') from t join public.article_packshot_links l on l.article_id = t.id where l.neutral_key is not null), '-')
    || E'\nOBS ' || (select count(*) from public.price_observations o join t on t.id = o.article_id where o.brand_type = 'unbranded')
  into msg from t limit 1;
  raise exception '%', msg;
end;
$$;
rollback;
