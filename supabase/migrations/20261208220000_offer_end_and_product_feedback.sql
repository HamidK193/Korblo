-- 2026-12-08: Angebote bleiben nicht hängen + Korrekturen und Vorschläge von Nutzern.
--
-- 1. Angebote ohne bekanntes Enddatum (z. B. Open-Prices-Fotos eines Aktionspreises) zählen
--    höchstens 7 Tage ab Beobachtung; danach greift wieder der Normalpreis. Angebote mit
--    valid_until gelten bis zu diesem Tag (bisher galten undatierte Angebote 90 Tage).
-- 2. public.product_feedback: Nutzer melden Fehler an Produkt, Preis oder Angebot oder schlagen
--    etwas vor, optional mit Foto als Beleg (privater Bucket "feedback-photos", eigener Ordner).
--    Schreiben nur über public.send_product_feedback (angemeldet, nicht anonym, 5/Minute,
--    30/Tag). Prüfen nur Betreiber (service_role) über public.review_product_feedback.

-- 1. Preis-Ansicht -----------------------------------------------------------------------------
create or replace view public.current_price_observations
with (security_invoker = true) as
select distinct on (
    p.article_id, p.product_id, lower(trim(both from p.product_name)), lower(trim(both from p.retailer_name)),
    coalesce(p.location_source_ref, p.store_id::text, p.id::text), p.requires_app, p.is_personalized,
    p.app_name, p.coupon_activation_required, p.discount_description)
  p.id, p.product_id, p.retailer_id, p.store_id, p.product_name, p.retailer_name, p.price, p.currency,
  p.unit_price, p.unit, p.observed_at, p.valid_from, p.valid_until, p.offer_type, p.requires_app,
  p.app_name, p.coupon_activation_required, p.is_personalized, p.regular_price, p.discount_description,
  p.source, p.source_url, p.source_license, p.confidence, p.created_at, p.brand_name, p.brand_type,
  p.article_id, p.source_ref, p.price_basis, p.country_code, p.region, p.location_label,
  p.location_source_ref,
  a.name as article_name, a.product_type, a.package, a.comparison_key,
  a.review_status as article_review_status
from public.price_observations p
join public.catalog_articles a on a.id = p.article_id
where p.is_public
  and a.review_status = 'verified'
  and p.country_code = 'DE'
  and p.price_basis = 'pack'
  and p.observed_at <= now()
  and (p.valid_until is not null or p.observed_at >= now() - interval '90 days')
  -- Angebot ohne Enddatum: höchstens 7 Tage (Wochenangebote laufen Mo–Sa).
  and (p.offer_type = 'regular' or p.valid_until is not null or p.observed_at >= now() - interval '7 days')
  and (p.valid_from is null or p.valid_from <= current_date)
  and (p.valid_until is null or p.valid_until >= current_date)
order by
  p.article_id, p.product_id, lower(trim(both from p.product_name)), lower(trim(both from p.retailer_name)),
  coalesce(p.location_source_ref, p.store_id::text, p.id::text), p.requires_app, p.is_personalized,
  p.app_name, p.coupon_activation_required, p.discount_description, p.observed_at desc, p.price, p.id;

-- 2. Korrekturen und Vorschläge ----------------------------------------------------------------
create table if not exists public.product_feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  kind text not null check (kind in (
    'price', 'offer_ended', 'offer_end_date', 'name', 'package', 'image', 'category', 'other')),
  product_ref text not null check (char_length(product_ref) between 1 and 200),
  product_name text not null check (char_length(product_name) between 1 and 200),
  article_id uuid references public.catalog_articles(id) on delete set null,
  observation_id uuid references public.price_observations(id) on delete set null,
  gtin text check (gtin is null or gtin ~ '^[0-9]{8,14}$'),
  retailer_name text check (retailer_name is null or char_length(retailer_name) <= 120),
  message text check (message is null or char_length(message) <= 1000),
  suggested_text text check (suggested_text is null or char_length(suggested_text) <= 200),
  suggested_price numeric(10, 2) check (suggested_price is null or (suggested_price > 0 and suggested_price < 1000)),
  suggested_date date,
  photo_path text check (photo_path is null or photo_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|webp)$'),
  has_photo boolean generated always as (photo_path is not null) stored,
  status text not null default 'open' check (status in ('open', 'accepted', 'rejected')),
  review_note text,
  reviewed_by text,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  constraint product_feedback_review_check check ((status = 'open') = (reviewed_at is null))
);

create index if not exists idx_product_feedback_user_created on public.product_feedback (user_id, created_at desc);
create index if not exists idx_product_feedback_queue on public.product_feedback (created_at) where status = 'open';
create index if not exists idx_product_feedback_observation on public.product_feedback (observation_id)
  where observation_id is not null;
create index if not exists idx_product_feedback_article on public.product_feedback (article_id)
  where article_id is not null;

alter table public.product_feedback enable row level security;
revoke all on public.product_feedback from anon, authenticated;
grant select, insert, update, delete on public.product_feedback to service_role;
-- Nutzer sehen nur ihre eigenen Meldungen, ohne Foto-Pfad und Prüfnotiz.
grant select (id, kind, product_ref, product_name, has_photo, status, created_at, reviewed_at)
  on public.product_feedback to authenticated;
drop policy if exists product_feedback_own_read on public.product_feedback;
create policy product_feedback_own_read on public.product_feedback for select to authenticated
  using (user_id = (select auth.uid()));

-- Fotos: privat, nur der eigene Ordner "<auth.uid()>/<uuid>.<jpg|png|webp>", höchstens 3 MB.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('feedback-photos', 'feedback-photos', false, 3145728, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists feedback_photos_insert_own on storage.objects;
create policy feedback_photos_insert_own on storage.objects for insert to authenticated
  with check (
    bucket_id = 'feedback-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|webp)$');
drop policy if exists feedback_photos_select_own on storage.objects;
create policy feedback_photos_select_own on storage.objects for select to authenticated
  using (bucket_id = 'feedback-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- Senden. Fehler kommen als Meldungstext zurück: login_required, rate_limited, duplicate,
-- photo_missing, invalid_field:<feld>.
create or replace function public.send_product_feedback(
  p_kind text,
  p_product_ref text,
  p_product_name text,
  p_article_id uuid default null,
  p_observation_id uuid default null,
  p_gtin text default null,
  p_retailer_name text default null,
  p_message text default null,
  p_suggested_text text default null,
  p_suggested_price numeric default null,
  p_suggested_date date default null,
  p_photo_path text default null)
returns table (id uuid, status text, created_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  uid uuid := auth.uid();
  v_message text := nullif(btrim(p_message), '');
  v_suggested text := nullif(btrim(p_suggested_text), '');
  v_photo text := nullif(btrim(p_photo_path), '');
  v_article uuid := p_article_id;
  v_observation uuid := p_observation_id;
  new_id uuid;
  new_created timestamptz;
begin
  if uid is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then
    raise exception 'login_required';
  end if;
  if p_kind is null or p_kind not in ('price', 'offer_ended', 'offer_end_date', 'name', 'package', 'image',
                                      'category', 'other') then
    raise exception 'invalid_field:kind';
  end if;
  if char_length(coalesce(btrim(p_product_ref), '')) not between 1 and 200 then
    raise exception 'invalid_field:product_ref';
  end if;
  if char_length(coalesce(btrim(p_product_name), '')) not between 1 and 200 then
    raise exception 'invalid_field:product_name';
  end if;
  if p_gtin is not null and p_gtin !~ '^[0-9]{8,14}$' then raise exception 'invalid_field:gtin'; end if;
  if char_length(p_retailer_name) > 120 then raise exception 'invalid_field:retailer_name'; end if;
  if char_length(v_message) > 1000 then raise exception 'invalid_field:message'; end if;
  if char_length(v_suggested) > 200 then raise exception 'invalid_field:suggested_text'; end if;
  if p_suggested_price is not null and not (p_suggested_price > 0 and p_suggested_price < 1000) then
    raise exception 'invalid_field:suggested_price';
  end if;
  if p_suggested_date is not null
     and p_suggested_date not between current_date - 30 and current_date + 120 then
    raise exception 'invalid_field:suggested_date';
  end if;
  if p_kind = 'offer_end_date' and p_suggested_date is null then
    raise exception 'invalid_field:suggested_date';
  end if;
  -- Ohne Angabe ist eine Meldung nicht prüfbar (Ausnahme: „Angebot ist vorbei“).
  if p_kind not in ('offer_ended', 'offer_end_date')
     and v_message is null and v_suggested is null and p_suggested_price is null and v_photo is null then
    raise exception 'invalid_field:message';
  end if;
  if v_photo is not null then
    if v_photo !~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|webp)$' or split_part(v_photo, '/', 1) <> uid::text then
      raise exception 'invalid_field:photo_path';
    end if;
    if not exists (select 1 from storage.objects o where o.bucket_id = 'feedback-photos' and o.name = v_photo) then
      raise exception 'photo_missing';
    end if;
  end if;
  -- Veraltete Verweise der App nicht als Fehler werten.
  if v_article is not null and not exists (select 1 from public.catalog_articles a where a.id = v_article) then
    v_article := null;
  end if;
  if v_observation is not null and not exists (select 1 from public.price_observations o where o.id = v_observation) then
    v_observation := null;
  end if;

  perform pg_advisory_xact_lock(hashtext('product_feedback:' || uid::text));
  if (select count(*) from public.product_feedback f
       where f.user_id = uid and f.created_at > now() - interval '1 minute') >= 5
     or (select count(*) from public.product_feedback f
          where f.user_id = uid and f.created_at > now() - interval '1 day') >= 30 then
    raise exception 'rate_limited';
  end if;
  if exists (select 1 from public.product_feedback f
              where f.user_id = uid and f.product_ref = btrim(p_product_ref) and f.kind = p_kind
                and f.status = 'open' and f.created_at > now() - interval '1 hour') then
    raise exception 'duplicate';
  end if;

  insert into public.product_feedback as f (
    user_id, kind, product_ref, product_name, article_id, observation_id, gtin, retailer_name, message,
    suggested_text, suggested_price, suggested_date, photo_path)
  values (
    uid, p_kind, btrim(p_product_ref), btrim(p_product_name), v_article, v_observation, p_gtin,
    nullif(btrim(p_retailer_name), ''), v_message, v_suggested, p_suggested_price, p_suggested_date, v_photo)
  returning f.id, f.created_at into new_id, new_created;

  return query select new_id, 'open'::text, new_created;
end;
$$;
revoke all on function public.send_product_feedback(text, text, text, uuid, uuid, text, text, text, text, numeric, date, text)
  from public, anon;
grant execute on function public.send_product_feedback(text, text, text, uuid, uuid, text, text, text, text, numeric, date, text)
  to authenticated;

-- Prüfen (nur Betreiber). Angenommen + „Angebot ist vorbei“/„Angebot gilt bis“ korrigiert
-- direkt das Enddatum der Preisbeobachtung; alle anderen Arten korrigiert der Betreiber von Hand.
create or replace function private.review_product_feedback(
  p_id uuid, p_decision text, p_reviewer text default 'manual', p_note text default null)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  f record;
  changed integer := 0;
begin
  if p_decision not in ('accepted', 'rejected') then
    raise exception 'decision must be accepted or rejected';
  end if;
  select * into f from public.product_feedback where id = p_id for update;
  if not found then raise exception 'feedback not found'; end if;
  if f.status <> 'open' then raise exception 'feedback already reviewed (%)', f.status; end if;

  if p_decision = 'accepted' and f.observation_id is not null then
    if f.kind = 'offer_ended' then
      update public.price_observations o
         set valid_until = greatest(current_date - 1, coalesce(o.valid_from, current_date - 1))
       where o.id = f.observation_id and o.offer_type <> 'regular'
         and (o.valid_until is null or o.valid_until >= current_date);
      get diagnostics changed = row_count;
    elsif f.kind = 'offer_end_date' and f.suggested_date is not null then
      update public.price_observations o
         set valid_until = f.suggested_date
       where o.id = f.observation_id and o.offer_type <> 'regular';
      get diagnostics changed = row_count;
    end if;
  end if;

  update public.product_feedback
     set status = p_decision, review_note = p_note, reviewed_by = p_reviewer, reviewed_at = now()
   where id = f.id;
  return case when changed > 0 then 'offer_updated' else p_decision end;
end;
$$;
revoke all on function private.review_product_feedback(uuid, text, text, text) from public, anon, authenticated;
grant execute on function private.review_product_feedback(uuid, text, text, text) to service_role;

create or replace function public.review_product_feedback(
  p_id uuid, p_decision text, p_reviewer text default 'manual', p_note text default null)
returns text
language sql security invoker set search_path = '' as $$
  select private.review_product_feedback(p_id, p_decision, p_reviewer, p_note);
$$;
revoke all on function public.review_product_feedback(uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.review_product_feedback(uuid, text, text, text) to service_role;
