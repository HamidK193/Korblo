-- Bild-Verknüpfung für Artikel ohne eigenes KI-Bild (Betreiberentscheidung 09.12.2026):
-- Angebote ohne Barcode oder über mehrere Sorten zeigen das freigegebene KI-Bild eines passenden
-- Produkts. reason: 'gleiches_produkt' (dasselbe Produkt, im Angebot nur ohne Barcode) oder
-- 'sorte' (Angebot über mehrere Sorten, das Bild zeigt eine davon).
-- Quelle der Wahrheit ist data/ai_packshot_links.json; geschrieben wird nur vom Freigabe-Workflow
-- (publish_packshots.py, service_role). Ein eigenes KI-Bild des Artikels hat immer Vorrang.
create table public.article_packshot_links (
  article_id uuid primary key references public.catalog_articles(id) on delete cascade,
  gtin text not null references public.ai_packshots(gtin) on delete cascade,
  reason text not null check (reason in ('gleiches_produkt', 'sorte')),
  created_at timestamptz not null default now()
);
create index idx_article_packshot_links_gtin on public.article_packshot_links(gtin);

comment on table public.article_packshot_links is
  'Artikel ohne eigenes KI-Bild, die das KI-Bild eines passenden Produkts (gtin) zeigen.';

alter table public.article_packshot_links enable row level security;
create policy "packshot links are readable" on public.article_packshot_links
  for select to anon, authenticated using (true);
revoke all on public.article_packshot_links from public, anon, authenticated, service_role;
grant select on public.article_packshot_links to anon, authenticated;
grant select, insert, update, delete on public.article_packshot_links to service_role;

-- Katalog-View: Spalten bleiben gleich (catalog_page hängt daran); nur das KI-Bild kommt jetzt
-- entweder vom eigenen Barcode oder über die Verknüpfung. image_source_url zeigt bei einem
-- verknüpften Bild auf die Produktseite der Vorlage.
create or replace view public.public_catalog_articles with (security_invoker = true) as
select a.id as article_id, a.product_id, a.gtin, a.name, a.brand_name, a.brand_type,
       p.category, p.package_size,
       coalesce(ai.image_url, approved.image_url) as image_url,
       case when ai.gtin is not null then ai.thumb_url
            when regexp_replace(approved.image_url, '\.(100|200|400|full)\.[a-z]+$', '')
                 = regexp_replace(approved.image_thumb_url, '\.(100|200|400|full)\.[a-z]+$', '')
            then approved.image_thumb_url end as image_thumb_url,
       case when ai.gtin is distinct from a.gtin and ai.gtin is not null
            then 'https://world.openfoodfacts.org/product/' || ai.gtin  -- verknüpftes Bild: Vorlage-Produkt
            when ai.gtin is not null
            then coalesce(o.source_url, 'https://world.openfoodfacts.org/product/' || a.gtin)
            else approved.source_url end as image_source_url,
       case when ai.gtin is not null then 'CC BY-SA 3.0' else approved.image_license end as image_license,
       -- Urheber der Vorlage; dass das Bild mit KI bearbeitet ist, sagt image_ai.
       case when ai.gtin is not null then 'Open Food Facts contributors'
            else approved.image_attribution end as image_attribution,
       o.source_url, coalesce(o.labels_tags, '{}'::text[]) as labels_tags,
       p.subcategory,
       ai.gtin is not null as image_ai,
       coalesce(p.extra_categories, '{}'::text[]) as extra_categories,
       -- Produkttyp für „vergleichbar ab …“ bei Artikeln ohne eigenen Preis.
       p.basic_type,
       -- Gibt es gerade einen öffentlichen Preis? Gleiche Regeln wie current_price_observations.
       exists (
         select 1 from public.price_observations po
         where po.article_id = a.id and po.is_public and po.country_code = 'DE' and po.price_basis = 'pack'
           and po.observed_at <= now()
           and (po.valid_until is not null or po.observed_at >= now() - interval '90 days')
           and (po.offer_type = 'regular' or po.valid_until is not null or po.observed_at >= now() - interval '7 days')
           and (po.valid_from is null or po.valid_from <= current_date)
           and (po.valid_until is null or po.valid_until >= current_date)
       ) as has_price,
       -- Gleiches Produkt (andere Barcodes, andere Größen) hat denselben family_key.
       a.family_key,
       a.package
from public.catalog_articles a
join public.products p on p.id = a.product_id
left join public.off_products o on o.gtin = a.gtin
left join public.ai_packshots own on own.gtin = a.gtin
left join public.article_packshot_links link on own.gtin is null and link.article_id = a.id
left join public.ai_packshots ai on ai.gtin = coalesce(own.gtin, link.gtin)
left join lateral (
  select o.image_url, o.image_thumb_url, o.source_url, o.image_license, o.image_attribution
  where o.image_reviewed
    and o.image_url like 'https://%'
    and o.source_url like 'https://%'
    and nullif(btrim(o.image_license), '') is not null
    and nullif(btrim(o.image_attribution), '') is not null
) approved on true
where a.review_status = 'verified';
