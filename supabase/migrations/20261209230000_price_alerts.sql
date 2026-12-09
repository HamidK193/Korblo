-- Preisalarme (docs/PREISALARME.md, Plan: docs/MONETARISIERUNG.md, docs/START_LISTE.md).
--
-- Vertrag:
-- * public.price_alerts: ein Alarm je Konto und Artikel (item_id wie shared_list_items.product_id:
--   Katalogartikel → article_id als Text, Basics-Typ → Typ-ID, z. B. butter_250).
-- * Wunschpreis max_price (optional). Ohne Wunschpreis meldet der Alarm jeden Preis unter dem
--   günstigsten Preis beim Anlegen (baseline_price, setzt der Server). Ohne aktuellen Preis braucht
--   der Alarm einen Wunschpreis (Fehler 'no_price').
-- * Vergleichspreis: Katalogartikel = niedrigster Packungspreis, Basics = niedrigster Preis je
--   Bezugsmenge (comparable_price). Gezählt werden nur öffentliche, aktuelle Preise ohne App-Pflicht
--   und ohne personalisierte Coupons, deutschlandweit.
-- * Kostenlos 3 Alarme, mit Plus unbegrenzt (Fehler 'plus_required'). Endet Plus, bleiben alle
--   Alarme gespeichert; geprüft werden nur die 3 ältesten, die anderen sind pausiert.
-- * Treffer: match_* (aktueller Treffer), matched_at; ungelesen, solange seen_at < matched_at.
--   Clients setzen nur max_price, seen_at und löschen; Treffer schreibt nur der Server.
-- * public.my_price_alerts() liefert den Apps Alarme mit aktuellem Bestpreis und Status.
-- * public.refresh_price_alerts() prüft alle Alarme (täglicher Job, Service-Rolle) und gibt neue
--   Treffer zurück (für Push).
-- * public.push_tokens: Geräte für Push-Nachrichten (vorbereitet; Versand erst mit Store-Konten).
--   Anmelden über public.register_push_token(token, platform); Löschen direkt (eigene Zeilen).

create table if not exists public.price_alerts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  item_id text not null check (char_length(item_id) between 1 and 80),
  item_name text not null check (char_length(item_name) between 1 and 120),
  max_price numeric(8,2) check (max_price is null or (max_price > 0 and max_price < 10000)),
  baseline_price numeric(8,2),
  created_at timestamptz not null default now(),
  checked_at timestamptz,
  match_price numeric(8,2),
  match_retailer text,
  match_observation_id uuid,
  match_observed_at timestamptz,
  matched_at timestamptz,
  seen_at timestamptz,
  unique (user_id, item_id),
  check (max_price is not null or baseline_price is not null)
);
create index if not exists idx_price_alerts_user on public.price_alerts(user_id, created_at);

create table if not exists public.push_tokens (
  token text primary key check (char_length(token) between 10 and 400),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  platform text not null check (platform in ('expo', 'apns', 'fcm')),
  updated_at timestamptz not null default now()
);
create index if not exists idx_push_tokens_user on public.push_tokens(user_id);

-- Günstigster aktueller Preis für einen Alarm-Artikel (ohne App-Pflicht und Personalisierung).
create or replace function public.alert_best_price(p_item text)
returns table (price numeric, retailer text, observation_id uuid, observed_at timestamptz, valid_until date)
language sql stable security definer set search_path = '' as $$
  select * from (
    select o.price, o.retailer_name, o.id, o.observed_at, o.valid_until
    from public.current_price_observations o
    where p_item ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      and o.article_id = p_item::uuid and not o.requires_app and not o.is_personalized
    union all
    select b.comparable_price, b.retailer_name, b.observation_id, b.observed_at, b.valid_until
    from public.public_basic_prices b
    where p_item !~ '^[0-9a-f]{8}-' and b.basic_type = p_item and not b.requires_app
      and b.comparable_price is not null
  ) best
  order by 1, 4 desc, 3
  limit 1;
$$;

-- Wird der Alarm geprüft? Ohne Plus nur die 3 ältesten eines Kontos.
create or replace function public.price_alert_active(p_alert uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.has_plus(a.user_id) or a.id in (
    select x.id from public.price_alerts x where x.user_id = a.user_id order by x.created_at, x.id limit 3)
  from public.price_alerts a where a.id = p_alert;
$$;

-- Prüft Alarme (alle oder einen) und gibt neue Treffer zurück.
create or replace function public.refresh_price_alerts(p_alert uuid default null)
returns table (alert_id uuid, user_id uuid, item_name text, price numeric, retailer text)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  a record;
  best record;
  hit boolean;
begin
  for a in select * from public.price_alerts x where p_alert is null or x.id = p_alert loop
    if not public.price_alert_active(a.id) then continue; end if;
    select * into best from public.alert_best_price(a.item_id);
    hit := best.price is not null and (
      (a.max_price is not null and best.price <= a.max_price)
      or (a.max_price is null and best.price < a.baseline_price));
    if hit then
      if a.match_observation_id is distinct from best.observation_id or a.match_price is distinct from best.price then
        update public.price_alerts set match_price = best.price, match_retailer = best.retailer,
          match_observation_id = best.observation_id, match_observed_at = best.observed_at,
          matched_at = now(), checked_at = now()
        where id = a.id;
        -- Nur ein günstigerer Treffer (oder der erste) ist eine Nachricht wert.
        if a.match_price is null or best.price < a.match_price then
          alert_id := a.id; user_id := a.user_id; item_name := a.item_name;
          price := best.price; retailer := best.retailer;
          return next;
        end if;
      else
        update public.price_alerts set checked_at = now() where id = a.id;
      end if;
    else
      update public.price_alerts set match_price = null, match_retailer = null, match_observation_id = null,
        match_observed_at = null, matched_at = null, checked_at = now()
      where id = a.id;
    end if;
  end loop;
end;
$$;

-- Anlegen: Konto, Ausgangspreis und Grenze setzt der Server.
create or replace function public.prepare_price_alert()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  best record;
begin
  if tg_op = 'INSERT' then
    new.user_id := coalesce(auth.uid(), new.user_id);
    if new.user_id is null then raise exception 'not authenticated'; end if;
    if not public.has_plus(new.user_id)
       and (select count(*) from public.price_alerts where user_id = new.user_id) >= 3 then
      raise exception 'plus_required';
    end if;
    select * into best from public.alert_best_price(new.item_id);
    new.baseline_price := best.price;
    if new.max_price is null and new.baseline_price is null then raise exception 'no_price'; end if;
    new.created_at := now();
    new.seen_at := null;
  elsif new.max_price is distinct from old.max_price then
    if new.max_price is null and new.baseline_price is null then raise exception 'no_price'; end if;
  end if;
  return new;
end;
$$;
drop trigger if exists trg_prepare_price_alert on public.price_alerts;
create trigger trg_prepare_price_alert before insert or update on public.price_alerts
  for each row execute function public.prepare_price_alert();

-- Nach Anlegen oder neuem Wunschpreis sofort prüfen (kein Warten auf den nächsten Tag).
create or replace function public.recheck_price_alert()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform public.refresh_price_alerts(new.id);
  return null;
end;
$$;
drop trigger if exists trg_recheck_price_alert on public.price_alerts;
create trigger trg_recheck_price_alert after insert or update of max_price on public.price_alerts
  for each row execute function public.recheck_price_alert();

-- Push-Gerät anmelden (vorbereitet). Ein Gerät gehört immer dem zuletzt angemeldeten Konto.
create or replace function public.register_push_token(p_token text, p_platform text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  insert into public.push_tokens (token, user_id, platform, updated_at)
  values (trim(p_token), auth.uid(), p_platform, now())
  on conflict (token) do update set user_id = excluded.user_id, platform = excluded.platform, updated_at = now();
end;
$$;

-- Alarme des Kontos für die Apps.
create or replace function public.my_price_alerts()
returns table (id uuid, item_id text, item_name text, max_price numeric, baseline_price numeric,
               created_at timestamptz, best_price numeric, best_retailer text, best_observed_at timestamptz,
               match_price numeric, match_retailer text, match_observed_at timestamptz, matched_at timestamptz,
               unread boolean, paused boolean)
language sql stable security definer set search_path = '' as $$
  select a.id, a.item_id, a.item_name, a.max_price, a.baseline_price, a.created_at,
    b.price, b.retailer, b.observed_at,
    a.match_price, a.match_retailer, a.match_observed_at, a.matched_at,
    a.matched_at is not null and (a.seen_at is null or a.seen_at < a.matched_at),
    not coalesce(public.price_alert_active(a.id), false)
  from public.price_alerts a
  left join lateral public.alert_best_price(a.item_id) b on true
  where a.user_id = auth.uid()
  order by a.matched_at desc nulls last, a.created_at;
$$;

alter table public.price_alerts enable row level security;
alter table public.push_tokens enable row level security;
revoke all on public.price_alerts, public.push_tokens from anon, authenticated;
grant select, delete on public.price_alerts to authenticated;
grant insert (item_id, item_name, max_price) on public.price_alerts to authenticated;
grant update (max_price, seen_at) on public.price_alerts to authenticated;
grant select, delete on public.push_tokens to authenticated;
grant select, insert, update, delete on public.price_alerts, public.push_tokens to service_role;

drop policy if exists price_alerts_own on public.price_alerts;
create policy price_alerts_own on public.price_alerts for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists push_tokens_own on public.push_tokens;
create policy push_tokens_own on public.push_tokens for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

revoke all on function public.alert_best_price(text), public.price_alert_active(uuid),
  public.refresh_price_alerts(uuid), public.prepare_price_alert(), public.recheck_price_alert()
  from public, anon, authenticated;
grant execute on function public.refresh_price_alerts(uuid) to service_role;
revoke all on function public.my_price_alerts(), public.register_push_token(text, text) from public, anon;
grant execute on function public.my_price_alerts(), public.register_push_token(text, text) to authenticated, service_role;
