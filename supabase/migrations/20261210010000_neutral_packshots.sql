-- Neutrale KI-Bilder (Betreiberentscheidung 09.12.2026): Artikel ohne Marke (Obst, Gemüse,
-- Frischware von der Theke) zeigen ein neutrales KI-Bild ohne Marke und Schrift, erzeugt nur aus
-- einer Beschreibung, ohne Foto-Vorlage. Mehrere Artikel können dasselbe Bild nutzen (key, z. B.
-- clementinen). Quelle der Wahrheit: data/neutral_packshots.json (Motive und Freigaben) und
-- data/ai_packshot_links.json (Zuordnung mit reason 'neutral'); geschrieben wird nur vom
-- Freigabe-Workflow (publish_packshots.py, service_role).
create table public.neutral_packshots (
  key text primary key check (key ~ '^[a-z0-9_]{3,60}$'),
  image_url text not null check (image_url like 'https://%'),
  thumb_url text not null check (thumb_url like 'https://%'),
  model text not null check (nullif(btrim(model), '') is not null),
  approved_at timestamptz not null default now()
);

comment on table public.neutral_packshots is
  'Neutrale KI-Bilder ohne Marke und ohne Foto-Vorlage, über article_packshot_links Artikeln zugeordnet.';

alter table public.neutral_packshots enable row level security;
create policy "neutral packshots are readable" on public.neutral_packshots
  for select to anon, authenticated using (true);
revoke all on public.neutral_packshots from public, anon, authenticated, service_role;
grant select on public.neutral_packshots to anon, authenticated;
grant select, insert, update, delete on public.neutral_packshots to service_role;

-- Eine Verknüpfung zeigt entweder auf ein KI-Bild einer GTIN oder auf ein neutrales Bild.
alter table public.article_packshot_links
  alter column gtin drop not null,
  add column neutral_key text references public.neutral_packshots(key) on delete cascade,
  drop constraint article_packshot_links_reason_check,
  add constraint article_packshot_links_reason_check check (reason in ('gleiches_produkt', 'sorte', 'neutral')),
  add constraint article_packshot_links_target_check check (
    (reason = 'neutral' and neutral_key is not null and gtin is null)
    or (reason <> 'neutral' and gtin is not null and neutral_key is null));
create index idx_article_packshot_links_neutral on public.article_packshot_links(neutral_key);

-- Katalog-View: Spalten bleiben gleich. Reihenfolge der Bilder: eigenes KI-Bild, verknüpftes KI-Bild,
-- geprüftes Foto, neutrales Bild. Neutrale Bilder zählen als KI-Bild (image_ai), Quelle ist die
-- Seite „Datenquellen“.
create or replace view public.public_catalog_articles with (security_invoker = true) as
select a.id as article_id, a.product_id, a.gtin, a.name, a.brand_name, a.brand_type,
       p.category, p.package_size,
       coalesce(ai.image_url, approved.image_url, neutral.image_url) as image_url,
       case when ai.gtin is not null then ai.thumb_url
            when regexp_replace(approved.image_url, '\.(100|200|400|full)\.[a-z]+$', '')
                 = regexp_replace(approved.image_thumb_url, '\.(100|200|400|full)\.[a-z]+$', '')
            then approved.image_thumb_url
            when approved.image_url is null and neutral.key is not null then neutral.thumb_url end as image_thumb_url,
       case when ai.gtin is distinct from a.gtin and ai.gtin is not null
            then 'https://world.openfoodfacts.org/product/' || ai.gtin  -- verknüpftes Bild: Vorlage-Produkt
            when ai.gtin is not null
            then coalesce(o.source_url, 'https://world.openfoodfacts.org/product/' || a.gtin)
            when approved.image_url is not null then approved.source_url
            when neutral.key is not null then 'https://korblo.de/#datenquellen' end as image_source_url,
       case when ai.gtin is not null then 'CC BY-SA 3.0'
            when approved.image_url is not null then approved.image_license
            when neutral.key is not null then 'Eigenes Bild' end as image_license,
       -- Urheber der Vorlage; dass das Bild mit KI bearbeitet ist, sagt image_ai.
       -- Neutrale Bilder entstehen ohne Vorlage, Urheber ist Korblo.
       case when ai.gtin is not null then 'Open Food Facts contributors'
            when approved.image_url is not null then approved.image_attribution
            when neutral.key is not null then 'Korblo' end as image_attribution,
       o.source_url, coalesce(o.labels_tags, '{}'::text[]) as labels_tags,
       p.subcategory,
       ai.gtin is not null or (approved.image_url is null and neutral.key is not null) as image_ai,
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
left join public.neutral_packshots neutral on neutral.key = link.neutral_key
left join lateral (
  select o.image_url, o.image_thumb_url, o.source_url, o.image_license, o.image_attribution
  where o.image_reviewed
    and o.image_url like 'https://%'
    and o.source_url like 'https://%'
    and nullif(btrim(o.image_license), '') is not null
    and nullif(btrim(o.image_attribution), '') is not null
) approved on true
where a.review_status = 'verified';
