-- 2026-12-09: Kassenbon-Scan (docs/KASSENBON_PLAN.md, Vertrag in docs/KASSENBON.md).
--
--   public.receipts / receipt_items   Bons und Positionen angemeldeter Nutzer, Status open|accepted|rejected
--   public.receipt_aliases            bestätigte Zuordnung „Bon-Text je Kette → Katalogartikel“
--   receipt-photos                    privater Bucket, eigener Ordner "<auth.uid()>/<uuid>.<jpg|png|webp>", 3 MB
--   public.receipt_preview(lines)     Zeilen der Texterkennung → Markt, Datum, Positionen, Artikelvorschläge
--   public.submit_receipt(receipt)    speichert Bon + Positionen als „offen“ (10 Bons/Tag)
--   private.review_receipt(...)       Betreiber: angenommen → Preisbeobachtungen (Quelle „Kassenbon“)
--
-- Die Zeilenregeln stehen auch in Python (backend/jobs/receipt_lines.py, mit Tests). Wer eine Regel
-- ändert, ändert beide Stellen. Nutzer schreiben nie direkt in die Tabellen, nur über die RPCs.

-- 1. Tabellen ------------------------------------------------------------------------------------
create table if not exists public.receipts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  retailer_id text references public.retailers(id),
  store_id uuid references public.stores(id) on delete set null,
  purchased_on date not null,
  photo_path text check (photo_path is null or photo_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|webp)$'),
  has_photo boolean generated always as (photo_path is not null) stored,
  status text not null default 'open' check (status in ('open', 'accepted', 'rejected')),
  review_note text check (review_note is null or char_length(review_note) <= 1000),
  reviewed_by text,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  constraint receipts_review_check check ((status = 'open') = (reviewed_at is null))
);

create table if not exists public.receipt_items (
  id uuid primary key default gen_random_uuid(),
  receipt_id uuid not null references public.receipts(id) on delete cascade,
  position smallint not null check (position between 1 and 100),
  line_text text not null check (char_length(line_text) between 1 and 200),
  name text not null check (char_length(name) between 1 and 200),
  -- Schlüssel für receipt_aliases: private.receipt_fold(name), mit Größe („saskia still 15l“).
  line_key text not null check (char_length(line_key) between 1 and 200),
  -- Stück (ganzzahlig) oder kg bei Wiegeware; unit_price ist Einzel- bzw. Kilopreis vor Rabatt.
  quantity numeric(8, 3) not null check (quantity > 0 and quantity <= 100),
  unit_price numeric(10, 2) not null check (unit_price > 0 and unit_price < 200),
  is_weighed boolean not null default false,
  -- Rabatt auf die ganze Zeile (Betrag, positiv); bezahlt = round(quantity * unit_price, 2) - discount.
  discount numeric(10, 2) not null default 0,
  discount_text text check (discount_text is null or char_length(discount_text) <= 200),
  article_id uuid references public.catalog_articles(id) on delete set null,
  status text not null default 'open' check (status in ('open', 'accepted', 'rejected')),
  observation_id uuid references public.price_observations(id) on delete set null,
  unique (receipt_id, position),
  constraint receipt_items_discount_check check (discount >= 0 and discount < round(quantity * unit_price, 2)),
  constraint receipt_items_whole_pieces check (is_weighed or quantity = trunc(quantity))
);

create table if not exists public.receipt_aliases (
  retailer_id text not null references public.retailers(id) on delete cascade,
  line_key text not null check (char_length(line_key) between 1 and 200),
  article_id uuid not null references public.catalog_articles(id) on delete cascade,
  confirmations integer not null default 1 check (confirmations >= 1),
  updated_at timestamptz not null default now(),
  primary key (retailer_id, line_key)
);

create index if not exists idx_receipts_user_created on public.receipts (user_id, created_at desc);
create index if not exists idx_receipts_queue on public.receipts (created_at) where status = 'open';
create unique index if not exists idx_receipts_photo on public.receipts (photo_path) where photo_path is not null;
create index if not exists idx_receipts_store on public.receipts (store_id) where store_id is not null;
create index if not exists idx_receipt_items_article on public.receipt_items (article_id) where article_id is not null;
create index if not exists idx_receipt_items_observation on public.receipt_items (observation_id)
  where observation_id is not null;
create index if not exists idx_receipt_aliases_article on public.receipt_aliases (article_id);

-- 2. RLS und Rechte --------------------------------------------------------------------------------
alter table public.receipts enable row level security;
alter table public.receipt_items enable row level security;
alter table public.receipt_aliases enable row level security;
revoke all on public.receipts, public.receipt_items, public.receipt_aliases from anon, authenticated;
grant select, insert, update, delete on public.receipts, public.receipt_items, public.receipt_aliases to service_role;

-- Nutzer sehen nur eigene Bons, ohne Foto-Pfad und Prüfnotiz. user_id ist freigegeben, weil die
-- Richtlinie der Positionen sie im Unterabfrage-Kontext des Nutzers liest (sonst 401); sichtbar ist
-- ohnehin nur die eigene ID.
grant select (id, user_id, retailer_id, store_id, purchased_on, has_photo, status, created_at, reviewed_at)
  on public.receipts to authenticated;
grant select (id, receipt_id, position, line_text, name, quantity, unit_price, is_weighed, discount,
              discount_text, article_id, status)
  on public.receipt_items to authenticated;

drop policy if exists receipts_own_read on public.receipts;
create policy receipts_own_read on public.receipts for select to authenticated
  using (user_id = (select auth.uid()));
drop policy if exists receipt_items_own_read on public.receipt_items;
create policy receipt_items_own_read on public.receipt_items for select to authenticated
  using (exists (select 1 from public.receipts r
                  where r.id = receipt_items.receipt_id and r.user_id = (select auth.uid())));
-- Keine Schreib-Richtlinien: Schreiben nur über submit_receipt / review_receipt.
-- receipt_aliases: keine Richtlinie für Nutzer, nur service_role und die RPCs.

-- 3. Fotos: privat, nur der eigene Ordner, höchstens 3 MB ----------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('receipt-photos', 'receipt-photos', false, 3145728, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists receipt_photos_insert_own on storage.objects;
create policy receipt_photos_insert_own on storage.objects for insert to authenticated
  with check (
    bucket_id = 'receipt-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|webp)$');
drop policy if exists receipt_photos_select_own on storage.objects;
create policy receipt_photos_select_own on storage.objects for select to authenticated
  using (bucket_id = 'receipt-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- 4. Normalisierung ----------------------------------------------------------------------------------
-- Vergleichstext: klein, ß→ss, Akzente weg, ä/ae→a, ö/oe→o, ü/ue→u („KAESE“, „Käse“, „KASE“ → kase),
-- Dezimalzahlen ohne Trenner (3,5 % → 35), sonst nur a-z0-9 und einzelne Leerzeichen.
-- ACHTUNG: steckt im Index idx_catalog_articles_receipt_key. Nach einer Änderung neu indexieren.
create or replace function private.receipt_fold(p_text text)
returns text
language sql immutable parallel safe
set search_path = ''
as $$
  select pg_catalog.btrim(pg_catalog.regexp_replace(
    pg_catalog.regexp_replace(
      pg_catalog.replace(pg_catalog.replace(pg_catalog.replace(
        pg_catalog.translate(
          pg_catalog.replace(pg_catalog.replace(pg_catalog.lower(coalesce(p_text, '')), 'ß', 'ss'), 'ẞ', 'ss'),
          'äöüàáâãåçèéêëìíîïñòóôõùúûýÿÄÖÜÀÁÂÃÅÇÈÉÊËÌÍÎÏÑÒÓÔÕÙÚÛÝ',
          'aouaaaaaceeeeiiiinoooouuuyyaouaaaaaceeeeiiiinoooouuuy'),
        'ae', 'a'), 'oe', 'o'), 'ue', 'u'),
      '([0-9])[,.]([0-9])', '\1\2', 'g'),
    '[^a-z0-9]+', ' ', 'g'));
$$;

create or replace function private.receipt_article_key(p_name text, p_brand text)
returns text
language sql immutable parallel safe
set search_path = ''
as $$
  select private.receipt_fold(coalesce(p_brand || ' ', '') || coalesce(p_name, ''));
$$;

-- Index-Ausdrücke laufen mit den Rechten dessen, der schreibt (Katalog-Jobs als service_role).
grant execute on function private.receipt_fold(text), private.receipt_article_key(text, text)
  to anon, authenticated, service_role;

create index if not exists idx_catalog_articles_receipt_key
  on public.catalog_articles using gin (private.receipt_article_key(name, brand_name) extensions.gin_trgm_ops)
  where review_status = 'verified';

create or replace function private.receipt_money(p_value text)
returns numeric
language sql immutable parallel safe
set search_path = ''
as $$
  select pg_catalog.replace(p_value, ',', '.')::numeric;
$$;

-- package.total ist Text aus Python-Decimal, auch „1E+3“.
create or replace function private.receipt_package_total(p_package jsonb)
returns numeric
language sql immutable parallel safe
set search_path = ''
as $$
  select case when (p_package ->> 'total') ~ '^[0-9]+(\.[0-9]+)?([eE][+]?[0-9]+)?$'
              then (p_package ->> 'total')::numeric end;
$$;

-- Suchschlüssel einer Bonzeile: Größen heraus (die letzte wird gemeldet), Kürzel ausgeschrieben,
-- Füllwörter (Stk, Fl, Btl …) weg. Python: receipt_lines.line_key.
create or replace function private.receipt_line_key(
  p_name text, out search_key text, out size_text text, out size_unit text, out size_total numeric)
language plpgsql immutable parallel safe
set search_path = ''
as $$
declare
  c_size constant text :=
    '((?:([0-9]{1,3})\s*[x×]\s*)?([0-9]{1,4}(?:[.,][0-9]{1,3})?)\s*(kg|gr|g|mg|ltr|l|ml|cl|stk|st|er)\M)';
  v_lower text := pg_catalog.lower(coalesce(p_name, ''));
  v_m text[];
begin
  select r.m into v_m
  from pg_catalog.regexp_matches(v_lower, c_size, 'g') with ordinality as r(m, n)
  order by r.n desc
  limit 1;
  if v_m is not null then
    size_text := pg_catalog.btrim(v_m[1]);
    size_unit := case v_m[4] when 'kg' then 'g' when 'gr' then 'g' when 'g' then 'g' when 'mg' then 'g'
                             when 'ltr' then 'ml' when 'l' then 'ml' when 'ml' then 'ml' when 'cl' then 'ml'
                             else 'each' end;
    size_total := pg_catalog.trim_scale(
      private.receipt_money(v_m[3])
      * case v_m[4] when 'kg' then 1000 when 'ltr' then 1000 when 'l' then 1000 when 'cl' then 10
                    when 'mg' then 0.001 else 1 end
      * coalesce(v_m[2]::integer, 1));
    v_lower := pg_catalog.regexp_replace(v_lower, c_size, ' ', 'g');
  end if;

  select coalesce(pg_catalog.string_agg(coalesce(a.full_word, w.word), ' ' order by w.n), '')
    into search_key
  from pg_catalog.regexp_split_to_table(private.receipt_fold(v_lower), ' ') with ordinality as w(word, n)
  left join (values
    ('mineralw', 'mineralwasser'), ('minw', 'mineralwasser'), ('vollm', 'vollmilch'), ('frischm', 'frischmilch'),
    ('jog', 'joghurt'), ('jogh', 'joghurt'), ('joghu', 'joghurt'), ('frischk', 'frischkase'),
    ('schlags', 'schlagsahne'), ('schlagsa', 'schlagsahne'), ('mozz', 'mozzarella'), ('mozzar', 'mozzarella'),
    ('tom', 'tomaten'), ('tomat', 'tomaten'), ('kart', 'kartoffeln'), ('kartof', 'kartoffeln'),
    ('kartoff', 'kartoffeln'), ('zwieb', 'zwiebeln'), ('ban', 'bananen'), ('gurk', 'gurke'),
    ('paprik', 'paprika'), ('orangens', 'orangensaft'), ('apfels', 'apfelsaft'), ('multivit', 'multivitamin'),
    ('hahnch', 'hahnchen'), ('hahnchenbr', 'hahnchenbrust'), ('hahnchbr', 'hahnchenbrust'),
    ('putenbr', 'putenbrust'), ('hackfl', 'hackfleisch'), ('gem', 'gemischt'), ('schw', 'schwein'),
    ('schweinef', 'schweinefleisch'), ('spag', 'spaghetti'), ('spaghet', 'spaghetti'), ('nud', 'nudeln'),
    ('zuck', 'zucker'), ('weizenm', 'weizenmehl'), ('vollk', 'vollkorn'), ('toastbr', 'toastbrot'),
    ('schok', 'schokolade'), ('schoko', 'schokolade'), ('nat', 'natur'), ('scheib', 'scheiben'),
    ('schb', 'scheiben'), ('ger', 'gerieben'), ('geschn', 'geschnitten'),
    ('stk', ''), ('stck', ''), ('st', ''), ('gr', ''), ('mw', ''), ('ew', ''), ('fl', ''), ('pck', ''),
    ('pkg', ''), ('btl', ''), ('bt', ''), ('ds', ''), ('x', '')
  ) as a(abbr, full_word) on a.abbr = w.word
  where w.word <> '' and coalesce(a.full_word, w.word) <> '';
end;
$$;

-- Kette aus einer gefalteten Zeile; spezielle Muster vor allgemeinen. Python: RETAILERS.
create or replace function private.receipt_retailer_key(p_folded text)
returns text
language sql immutable parallel safe
set search_path = ''
as $$
  select case
    when p_folded ~ '\maldi sud\M' then 'aldi_sued'
    when p_folded ~ '\maldi nord\M' then 'aldi_nord'
    when p_folded ~ '\mnetto (marken|md)\M' then 'netto_md'
    when p_folded ~ '\mnetto (aps|stavenhagen)\M' then 'netto_dansk'
    when p_folded ~ '\mlidl\M' then 'lidl'
    when p_folded ~ '\mrewe\M' then 'rewe'
    when p_folded ~ '\medeka\M' then 'edeka'
    when p_folded ~ '\mkaufland\M' then 'kaufland'
    when p_folded ~ '\mpenny\M' then 'penny'
    when p_folded ~ '\mnorma\M' then 'norma'
    when p_folded ~ '\mrossmann\M' then 'rossmann'
    when p_folded ~ '\mdm drogerie\M|^dm\M' then 'dm'
    when p_folded ~ '\mglobus\M' then 'globus'
    when p_folded ~ '\mmarktkauf\M' then 'marktkauf'
    when p_folded ~ '\mtegut\M' then 'tegut'
    when p_folded ~ '\mfamila\M' then 'famila'
    when p_folded ~ '\mnahkauf\M' then 'nahkauf'
    when p_folded ~ '\maldi\M' then 'aldi'
  end;
$$;

-- Erstes gültiges Datum (TT.MM.JJ oder TT.MM.JJJJ), nicht nach p_today. Python: detect_date.
create or replace function private.receipt_date(p_text text, p_today date)
returns date
language plpgsql immutable parallel safe
set search_path = ''
as $$
declare
  v_m text[];
  v_day integer;
  v_month integer;
  v_year integer;
  v_date date;
begin
  for v_m in
    select r.m from pg_catalog.regexp_matches(
      coalesce(p_text, ''), '(?:^|[^0-9])([0-9]{1,2})\.([0-9]{1,2})\.([0-9]{4}|[0-9]{2})(?:[^0-9]|$)', 'g') as r(m)
  loop
    v_day := v_m[1]::integer;
    v_month := v_m[2]::integer;
    v_year := v_m[3]::integer;
    if v_year < 100 then
      v_year := v_year + 2000;
    end if;
    -- Verschachtelt, weil SQL keine Auswertungsreihenfolge für and garantiert (make_date wirft).
    if v_year >= 2000 and v_month between 1 and 12 and v_day >= 1 then
      if v_day <= extract(day from pg_catalog.make_date(v_year, v_month, 1) + interval '1 month - 1 day')::integer then
        v_date := pg_catalog.make_date(v_year, v_month, v_day);
        if v_date <= p_today then
          return v_date;
        end if;
      end if;
    end if;
  end loop;
  return null;
end;
$$;

create or replace function private.receipt_new_item(
  p_position integer, p_line_text text, p_name text, p_total numeric, p_quantity numeric,
  p_unit_price numeric, p_weighed boolean)
returns jsonb
language sql immutable parallel safe
set search_path = ''
as $$
  select pg_catalog.jsonb_build_object(
    'position', p_position, 'line_text', pg_catalog.left(p_line_text, 200), 'name', pg_catalog.left(p_name, 200),
    'quantity', p_quantity, 'unit_price', coalesce(p_unit_price, p_total), 'is_weighed', p_weighed,
    'total', p_total, 'discount', 0, 'discount_text', null);
$$;

-- 5. Zeilen auswerten (ohne Katalog). Gleiche Regeln und Reihenfolge wie receipt_lines.parse_lines.
create or replace function private.receipt_parse(p_lines text[], p_today date)
returns jsonb
language plpgsql immutable
set search_path = ''
as $$
declare
  c_price constant text := '[0-9]{1,4}[,.][0-9]{2}';
  c_tail constant text := '(?:\s*(?:eur|€))?(?:\s*[a-d12])?(?:\s*\*)?\s*$';
  re_item constant text := '^(.*\S)\s+(-?)(' || c_price || ')(-?)' || c_tail;
  re_price_only constant text := '^(-?)(' || c_price || ')(-?)' || c_tail;
  re_qty constant text := '^([0-9]{1,3})\s*(?:stk\.?|st\.?|stück)?\s*[x*×]\s*(' || c_price || ')(?:\s*(?:eur|€))?'
    || '(?:\s+(' || c_price || ')(?:\s*(?:eur|€))?(?:\s*[a-d12])?(?:\s*\*)?)?\s*$';
  re_weight constant text := '^([0-9]{1,3}[,.][0-9]{1,3})\s*kg\s*[x*×]\s*(' || c_price || ')\s*(?:eur|€)?\s*/\s*kg'
    || '(?:\s+(' || c_price || ')(?:\s*[a-d12])?(?:\s*\*)?)?\s*$';
  re_inline_qty constant text := '^(.*\S)\s+([0-9]{1,3})\s*(?:stk\.?|st\.?|stück)?\s*[x*×]\s*(' || c_price
    || ')(?:\s*(?:eur|€))?$';
  re_inline_weight constant text := '^(.*\S)\s+([0-9]{1,3}[,.][0-9]{1,3})\s*kg\s*[x*×]\s*(' || c_price
    || ')\s*(?:eur|€)?\s*/\s*kg$';
  re_date constant text := '(?:^|[^0-9])([0-9]{1,2})\.([0-9]{1,2})\.([0-9]{4}|[0-9]{2})(?:[^0-9]|$)';
  re_tax_table constant text := '^[a-d]\s*[=:]?\s*[0-9]{1,2}(?:[,.][0-9]{1,2})?\s*%';
  -- Auf den gefalteten Text:
  re_total constant text := '^(eur )?(zu zahlen|summe|gesamtsumme|gesamtbetrag|gesamt|endsumme|total)\M';
  re_deposit constant text := '(pfand|leergut|leerg\M)';
  re_storno constant text := '^storno\M';
  re_discount constant text :=
    '\m(rabatt|preisvorteil|sofortrabatt|nachlass|coupon|aktionsrabatt|mengenrabatt|preisnachlass)\M';
  re_meta constant text :=
    '^(zwischensumme|geg|gegeben|bar|ruckgeld|ruckgabe|wechselgeld|zuruck|ec|ec cash|girocard|maestro'
    || '|mastercard|visa|v pay|vpay|kreditkarte|karte|kartenzahlung|kartenzahlg|debit|apple pay|google pay'
    || '|kontaktlos|payback|punkte|steuer|mwst|ust|netto|brutto|nettobetrag|datum|uhrzeit|bon|beleg|kasse'
    || '|kassierer|bediener|terminal|trace|tse|signatur|seriennummer|transaktion|vielen dank|danke'
    || '|wir danken|ihr einkauf|offnungszeiten|tel|telefon|fax|www|http|https|uid|st nr|steuernr|steuer nr'
    || '|anzahl|artikel|posten|positionen|kundenbeleg|genehmigung|autorisierung|betrag|eur)\M'
    || '|\m(mwst|ust id|ust idnr|steuernummer|steuer nr|ust nr)\M';
  re_address constant text := '^[0-9]{5} [a-z]|(str|strasse|weg|platz|allee|gasse|ring|damm) [0-9]+';

  v_items jsonb[] := '{}';
  v_skipped jsonb[] := '{}';
  v_retailer text;
  v_found text;
  v_date date;
  v_after_total boolean := false;
  v_pending jsonb;
  v_previous jsonb;
  v_last_item_line integer := -1;
  v_line_no integer := 0;
  v_n integer;
  v_last_ok boolean;
  v_raw text;
  v_text text;
  v_folded text;
  v_m text[];
  v_mi text[];
  v_name text;
  v_name_folded text;
  v_price numeric;
  v_total numeric;
  v_qty numeric;
  v_unit numeric;
  v_count numeric;
  v_kg numeric;
  v_per_kg numeric;
  v_weighed boolean;
begin
  foreach v_raw in array coalesce(p_lines, '{}'::text[]) loop
    v_text := pg_catalog.btrim(pg_catalog.regexp_replace(coalesce(v_raw, ''), '\s+', ' ', 'g'));
    continue when v_text = '';
    v_line_no := v_line_no + 1;
    v_folded := private.receipt_fold(v_text);
    -- Gemerkte Zeile (Name, Menge, Gewicht) gilt nur für die direkt folgende Zeile.
    v_previous := v_pending;
    v_pending := null;

    v_found := private.receipt_retailer_key(v_folded);
    if v_found is not null
       and (v_retailer is null or (v_retailer = 'aldi' and v_found in ('aldi_sued', 'aldi_nord'))) then
      v_retailer := v_found;
    end if;
    if v_date is null then
      v_date := private.receipt_date(v_text, p_today);
    end if;

    if v_after_total then
      v_skipped := pg_catalog.array_append(v_skipped, pg_catalog.jsonb_build_object('line_text', v_text, 'reason', 'after_total'));
      continue;
    end if;
    if v_folded ~ re_total then
      v_after_total := true;
      v_skipped := pg_catalog.array_append(v_skipped, pg_catalog.jsonb_build_object('line_text', v_text, 'reason', 'total'));
      continue;
    end if;
    if v_folded ~ re_deposit then
      v_skipped := pg_catalog.array_append(v_skipped, pg_catalog.jsonb_build_object('line_text', v_text, 'reason', 'deposit'));
      continue;
    end if;
    if v_folded ~ re_meta or v_text ~* re_tax_table then
      v_skipped := pg_catalog.array_append(v_skipped, pg_catalog.jsonb_build_object('line_text', v_text, 'reason', 'meta'));
      continue;
    end if;
    if v_text ~ re_date then
      v_skipped := pg_catalog.array_append(v_skipped, pg_catalog.jsonb_build_object('line_text', v_text, 'reason', 'date'));
      continue;
    end if;

    v_n := coalesce(pg_catalog.array_length(v_items, 1), 0);
    -- Nachzeilen (Menge, Gewicht) gehören nur zur Position der direkt vorigen Zeile.
    v_last_ok := v_n > 0 and v_last_item_line = v_line_no - 1;

    -- Gewichtszeile „0,756 kg x 1,49 EUR/kg [1,13 A]“
    v_m := pg_catalog.regexp_match(v_text, re_weight, 'i');
    if v_m is not null then
      v_kg := private.receipt_money(v_m[1]);
      v_per_kg := private.receipt_money(v_m[2]);
      v_total := coalesce(private.receipt_money(v_m[3]), round(v_kg * v_per_kg, 2));
      if v_last_ok and not (v_items[v_n] ->> 'is_weighed')::boolean
         and (v_items[v_n] ->> 'quantity')::numeric = 1
         and abs((v_items[v_n] ->> 'total')::numeric - round(v_kg * v_per_kg, 2)) <= 0.01 then
        v_items[v_n] := v_items[v_n]
          || pg_catalog.jsonb_build_object('quantity', v_kg, 'unit_price', v_per_kg, 'is_weighed', true);
        v_last_item_line := v_line_no;
      elsif v_previous ->> 'kind' = 'name' and v_kg > 0 and v_per_kg > 0 and v_per_kg < 200 then
        v_skipped := v_skipped[1:pg_catalog.array_length(v_skipped, 1) - 1];
        v_items := pg_catalog.array_append(v_items, private.receipt_new_item(
          v_n + 1, (v_previous ->> 'text') || ' ' || v_text, v_previous ->> 'text', v_total, v_kg, v_per_kg, true));
        v_last_item_line := v_line_no;
      else
        v_pending := pg_catalog.jsonb_build_object('kind', 'weight', 'kg', v_kg, 'per_kg', v_per_kg);
        v_skipped := pg_catalog.array_append(v_skipped, pg_catalog.jsonb_build_object('line_text', v_text, 'reason', 'weight'));
      end if;
      continue;
    end if;

    -- Mengenzeile „2 x 0,89“ oder „6 x 0,19 1,14 A“
    v_m := pg_catalog.regexp_match(v_text, re_qty, 'i');
    if v_m is not null then
      v_count := v_m[1]::numeric;
      v_unit := private.receipt_money(v_m[2]);
      v_total := round(v_count * v_unit, 2);
      if v_m[3] is not null and v_previous ->> 'kind' = 'name' and v_count > 0
         and v_unit > 0 and v_unit < 200 then
        v_skipped := v_skipped[1:pg_catalog.array_length(v_skipped, 1) - 1];
        v_items := pg_catalog.array_append(v_items, private.receipt_new_item(
          v_n + 1, (v_previous ->> 'text') || ' ' || v_text, v_previous ->> 'text', v_total, v_count, v_unit, false));
        v_last_item_line := v_line_no;
      elsif v_last_ok and not (v_items[v_n] ->> 'is_weighed')::boolean
            and (v_items[v_n] ->> 'quantity')::numeric = 1 and v_count > 0
            and abs((v_items[v_n] ->> 'total')::numeric - v_total) <= 0.01 then
        v_items[v_n] := v_items[v_n] || pg_catalog.jsonb_build_object('quantity', v_count, 'unit_price', v_unit);
        v_last_item_line := v_line_no;
      else
        v_pending := pg_catalog.jsonb_build_object('kind', 'qty', 'count', v_count, 'unit', v_unit);
        v_skipped := pg_catalog.array_append(v_skipped, pg_catalog.jsonb_build_object('line_text', v_text, 'reason', 'quantity'));
      end if;
      continue;
    end if;

    -- Nur ein Preis (Texterkennung trennt Spalten): gehört zur Namenszeile davor.
    v_m := pg_catalog.regexp_match(v_text, re_price_only, 'i');
    if v_m is not null then
      v_price := private.receipt_money(v_m[2]);
      if v_previous ->> 'kind' = 'name' and v_m[1] = '' and v_m[3] = '' and v_price > 0 and v_price < 200 then
        v_skipped := v_skipped[1:pg_catalog.array_length(v_skipped, 1) - 1];
        v_items := pg_catalog.array_append(v_items, private.receipt_new_item(
          v_n + 1, (v_previous ->> 'text') || ' ' || v_text, v_previous ->> 'text', v_price, 1, null, false));
        v_last_item_line := v_line_no;
      else
        v_skipped := pg_catalog.array_append(v_skipped, pg_catalog.jsonb_build_object('line_text', v_text, 'reason', 'price_only'));
      end if;
      continue;
    end if;

    -- Position „Name … Preis [Steuerkennzeichen]“
    v_m := pg_catalog.regexp_match(v_text, re_item, 'i');
    if v_m is not null then
      v_name := pg_catalog.btrim(v_m[1]);
      v_price := private.receipt_money(v_m[3]);
      v_name_folded := private.receipt_fold(v_name);

      if v_name_folded ~ re_storno then
        if v_n > 0 and abs((v_items[v_n] ->> 'total')::numeric - v_price) <= 0.01 then
          v_items := v_items[1:v_n - 1];
          v_skipped := pg_catalog.array_append(v_skipped, pg_catalog.jsonb_build_object('line_text', v_text, 'reason', 'storno'));
        else
          v_skipped := pg_catalog.array_append(v_skipped, pg_catalog.jsonb_build_object('line_text', v_text, 'reason', 'storno_unmatched'));
        end if;
        continue;
      end if;

      if v_m[2] = '-' or v_m[4] = '-' or v_name_folded ~ re_discount then
        if v_n > 0 and (v_items[v_n] ->> 'discount')::numeric + v_price < (v_items[v_n] ->> 'total')::numeric then
          v_items[v_n] := v_items[v_n] || pg_catalog.jsonb_build_object(
            'discount', (v_items[v_n] ->> 'discount')::numeric + v_price, 'discount_text', pg_catalog.left(v_name, 200));
          v_skipped := pg_catalog.array_append(v_skipped, pg_catalog.jsonb_build_object('line_text', v_text, 'reason', 'discount'));
        else
          v_skipped := pg_catalog.array_append(v_skipped, pg_catalog.jsonb_build_object('line_text', v_text, 'reason', 'discount_unmatched'));
        end if;
        continue;
      end if;

      v_qty := 1;
      v_unit := null;
      v_weighed := false;
      v_mi := pg_catalog.regexp_match(v_name, re_inline_weight, 'i');
      if v_mi is not null then
        v_name := pg_catalog.btrim(v_mi[1]);
        if abs(round(private.receipt_money(v_mi[2]) * private.receipt_money(v_mi[3]), 2) - v_price) <= 0.01 then
          v_qty := private.receipt_money(v_mi[2]);
          v_unit := private.receipt_money(v_mi[3]);
          v_weighed := true;
        end if;
      else
        v_mi := pg_catalog.regexp_match(v_name, re_inline_qty, 'i');
        if v_mi is not null then
          v_name := pg_catalog.btrim(v_mi[1]);
          if abs(round(v_mi[2]::numeric * private.receipt_money(v_mi[3]), 2) - v_price) <= 0.01 then
            v_qty := v_mi[2]::numeric;
            v_unit := private.receipt_money(v_mi[3]);
          end if;
        end if;
      end if;

      if private.receipt_fold(v_name) !~ '[a-z]{2}' then
        v_skipped := pg_catalog.array_append(v_skipped, pg_catalog.jsonb_build_object('line_text', v_text, 'reason', 'no_name'));
        continue;
      end if;
      if not (v_price > 0 and v_price < 200) then
        v_skipped := pg_catalog.array_append(v_skipped, pg_catalog.jsonb_build_object('line_text', v_text, 'reason', 'price_out_of_range'));
        continue;
      end if;

      -- Mengen- oder Gewichtszeile direkt davor
      if v_qty = 1 and not v_weighed and v_previous is not null then
        if v_previous ->> 'kind' = 'qty'
           and abs(round((v_previous ->> 'count')::numeric * (v_previous ->> 'unit')::numeric, 2) - v_price) <= 0.01 then
          v_skipped := v_skipped[1:pg_catalog.array_length(v_skipped, 1) - 1];
          v_qty := (v_previous ->> 'count')::numeric;
          v_unit := (v_previous ->> 'unit')::numeric;
        elsif v_previous ->> 'kind' = 'weight'
              and abs(round((v_previous ->> 'kg')::numeric * (v_previous ->> 'per_kg')::numeric, 2) - v_price) <= 0.01 then
          v_skipped := v_skipped[1:pg_catalog.array_length(v_skipped, 1) - 1];
          v_qty := (v_previous ->> 'kg')::numeric;
          v_unit := (v_previous ->> 'per_kg')::numeric;
          v_weighed := true;
        end if;
      end if;
      if v_qty <= 0 or (v_unit is not null and not (v_unit > 0 and v_unit < 200)) then
        v_qty := 1;
        v_unit := null;
        v_weighed := false;
      end if;

      v_items := pg_catalog.array_append(v_items,
        private.receipt_new_item(v_n + 1, v_text, v_name, v_price, v_qty, v_unit, v_weighed));
      v_last_item_line := v_line_no;
      continue;
    end if;

    -- Zeile ohne Preis
    if v_folded ~ re_address then
      v_skipped := pg_catalog.array_append(v_skipped, pg_catalog.jsonb_build_object('line_text', v_text, 'reason', 'address'));
    elsif v_found is not null then
      v_skipped := pg_catalog.array_append(v_skipped, pg_catalog.jsonb_build_object('line_text', v_text, 'reason', 'header'));
    else
      if v_folded ~ '[a-z]{3}' then
        v_pending := pg_catalog.jsonb_build_object('kind', 'name', 'text', v_text);
      end if;
      v_skipped := pg_catalog.array_append(v_skipped, pg_catalog.jsonb_build_object('line_text', v_text, 'reason', 'text'));
    end if;
  end loop;

  return pg_catalog.jsonb_build_object(
    'retailer_key', v_retailer,
    'purchased_on', v_date,
    'items', coalesce(pg_catalog.to_jsonb(v_items), '[]'::jsonb),
    'skipped', coalesce(pg_catalog.to_jsonb(v_skipped), '[]'::jsonb));
end;
$$;

-- 6. Artikelvorschläge je Position --------------------------------------------------------------------
-- Zuerst bestätigte Zuordnungen dieser Kette (score 1, source "alias"), dann Ähnlichkeit (pg_trgm) des
-- Suchschlüssels mit Marke + Name geprüfter Artikel: grob über den Index (Schwelle 0,3), dann je Wort
-- nachgerechnet, +0,1 bei gleicher Packungsgröße. Höchstens p_limit Vorschläge, score ab 0,3.
create or replace function private.receipt_candidates(p_name text, p_retailer_id text default null, p_limit integer default 3)
returns jsonb
language plpgsql stable
set search_path = ''
set pg_trgm.word_similarity_threshold = '0.3'
as $$
declare
  v_key record;
  v_fold text := private.receipt_fold(p_name);
  v_limit integer := greatest(1, least(coalesce(p_limit, 3), 10));
  v_result jsonb;
begin
  select * into v_key from private.receipt_line_key(p_name);
  with known as (
    select a.id, a.name, a.brand_name, a.package, 1.0::numeric as score, 'alias'::text as source
    from public.receipt_aliases ra
    join public.catalog_articles a on a.id = ra.article_id and a.review_status = 'verified'
    where p_retailer_id is not null and ra.retailer_id = p_retailer_id and ra.line_key = v_fold
  ), coarse as (
    select a.id, a.name, a.brand_name, a.package, k.article_key,
           extensions.word_similarity(v_key.search_key, k.article_key)::numeric as whole
    from public.catalog_articles a
    cross join lateral (select private.receipt_article_key(a.name, a.brand_name) as article_key) k
    where a.review_status = 'verified'
      and pg_catalog.char_length(v_key.search_key) >= 3
      and v_key.search_key OPERATOR(extensions.<%) private.receipt_article_key(a.name, a.brand_name)
    order by whole desc, a.id
    limit 30
  ), scored as (
    select c.id, c.name, c.brand_name, c.package,
           least(0.99,
             0.5 * c.whole
             + 0.5 * coalesce((
                 select pg_catalog.avg(extensions.word_similarity(w.word, c.article_key))::numeric
                 from pg_catalog.regexp_split_to_table(v_key.search_key, ' ') as w(word)
                 where pg_catalog.char_length(w.word) >= 2), c.whole)
             + case when v_key.size_total is not null
                         and c.package ->> 'unit' = v_key.size_unit
                         and private.receipt_package_total(c.package) = v_key.size_total
                    then 0.1 else 0 end) as score,
           'match'::text as source
    from coarse c
    where not exists (select 1 from known where known.id = c.id)
  ), picked as (
    select * from known
    union all
    select * from scored where scored.score >= 0.3
  )
  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
           'article_id', p.id, 'name', p.name, 'brand_name', p.brand_name,
           'package_size', p.package ->> 'original', 'score', round(p.score, 2), 'source', p.source)
           order by p.source = 'match', p.score desc, p.id), '[]'::jsonb)
    into v_result
  from (select * from picked order by picked.source = 'match', picked.score desc, picked.id limit v_limit) p;
  return v_result;
end;
$$;

-- receipt_fold und receipt_article_key bleiben für alle ausführbar (Index-Ausdruck, siehe oben).
revoke all on function private.receipt_money(text), private.receipt_package_total(jsonb),
  private.receipt_line_key(text), private.receipt_retailer_key(text), private.receipt_date(text, date),
  private.receipt_new_item(integer, text, text, numeric, numeric, numeric, boolean),
  private.receipt_parse(text[], date), private.receipt_candidates(text, text, integer)
  from public, anon, authenticated;
grant execute on function private.receipt_money(text), private.receipt_package_total(jsonb),
  private.receipt_line_key(text), private.receipt_retailer_key(text), private.receipt_date(text, date),
  private.receipt_new_item(integer, text, text, numeric, numeric, numeric, boolean),
  private.receipt_parse(text[], date), private.receipt_candidates(text, text, integer)
  to service_role;

-- 7. Vorschau für die App ---------------------------------------------------------------------------
-- Fehler als Meldungstext: login_required, invalid_field:lines, invalid_field:retailer_id.
create or replace function public.receipt_preview(p_lines text[], p_retailer_id text default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  v_today date := (pg_catalog.now() at time zone 'Europe/Berlin')::date;
  v_retailer text := nullif(pg_catalog.btrim(p_retailer_id), '');
  v_parsed jsonb;
  v_hint text;
  v_item jsonb;
  v_items jsonb := '[]'::jsonb;
begin
  if uid is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then
    raise exception 'login_required';
  end if;
  if p_lines is null or pg_catalog.array_ndims(p_lines) is distinct from 1
     or pg_catalog.array_length(p_lines, 1) > 200 then
    raise exception 'invalid_field:lines';
  end if;
  if exists (select 1 from pg_catalog.unnest(p_lines) as l(line) where pg_catalog.char_length(l.line) > 200) then
    raise exception 'invalid_field:lines';
  end if;
  if v_retailer is not null and not exists (select 1 from public.retailers r where r.id = v_retailer) then
    raise exception 'invalid_field:retailer_id';
  end if;

  v_parsed := private.receipt_parse(p_lines, v_today);
  v_hint := v_parsed ->> 'retailer_key';
  if v_retailer is null then
    select r.id into v_retailer from public.retailers r where r.id = v_hint;
  end if;

  for v_item in select e.value from pg_catalog.jsonb_array_elements(v_parsed -> 'items') as e(value) loop
    v_items := v_items || pg_catalog.jsonb_build_array(v_item || pg_catalog.jsonb_build_object(
      'candidates', private.receipt_candidates(v_item ->> 'name', v_retailer, 3)));
  end loop;

  return pg_catalog.jsonb_build_object(
    'retailer_id', v_retailer,
    'retailer_hint', v_hint,
    'purchased_on', v_parsed -> 'purchased_on',
    'items', v_items,
    'skipped', v_parsed -> 'skipped');
end;
$$;
revoke all on function public.receipt_preview(text[], text) from public, anon;
grant execute on function public.receipt_preview(text[], text) to authenticated, service_role;

-- 8. Bon einreichen ---------------------------------------------------------------------------------
-- Fehler als Meldungstext: login_required, rate_limited, duplicate, photo_required, photo_missing,
-- invalid_field:<feld> und invalid_field:items.<n>.<feld> (n = Stelle im Array ab 1).
create or replace function public.submit_receipt(p_receipt jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  v_today date := (pg_catalog.now() at time zone 'Europe/Berlin')::date;
  v_retailer text;
  v_store uuid;
  v_store_retailer text;
  v_date date;
  v_photo text;
  v_items jsonb;
  v_item jsonb;
  v_count integer;
  v_i integer := 0;
  v_name text;
  v_line text;
  v_qty numeric;
  v_unit numeric;
  v_discount numeric;
  v_discount_text text;
  v_weighed boolean;
  v_article uuid;
  v_sum numeric := 0;
  v_rows jsonb[] := '{}';
  v_id uuid;
begin
  if uid is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then
    raise exception 'login_required';
  end if;
  if p_receipt is null or pg_catalog.jsonb_typeof(p_receipt) <> 'object' then
    raise exception 'invalid_field:receipt';
  end if;

  -- Kette und Filiale (beide freiwillig; die Filiale bestimmt die Kette, wenn sie fehlt)
  if coalesce(pg_catalog.jsonb_typeof(p_receipt -> 'retailer_id'), 'null') not in ('null', 'string') then
    raise exception 'invalid_field:retailer_id';
  end if;
  v_retailer := nullif(pg_catalog.btrim(p_receipt ->> 'retailer_id'), '');
  if v_retailer is not null and not exists (select 1 from public.retailers r where r.id = v_retailer) then
    raise exception 'invalid_field:retailer_id';
  end if;
  if coalesce(pg_catalog.jsonb_typeof(p_receipt -> 'store_id'), 'null') not in ('null', 'string') then
    raise exception 'invalid_field:store_id';
  end if;
  if nullif(p_receipt ->> 'store_id', '') is not null then
    if (p_receipt ->> 'store_id') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
      raise exception 'invalid_field:store_id';
    end if;
    v_store := (p_receipt ->> 'store_id')::uuid;
    select s.retailer_id into v_store_retailer from public.stores s where s.id = v_store;
    if not found then
      raise exception 'invalid_field:store_id';
    end if;
    if v_retailer is null then
      v_retailer := v_store_retailer;
    elsif v_retailer <> v_store_retailer then
      raise exception 'invalid_field:store_id';
    end if;
  end if;

  -- Kaufdatum: höchstens 30 Tage alt, nicht in der Zukunft (deutsche Zeit)
  if coalesce(pg_catalog.jsonb_typeof(p_receipt -> 'purchased_on'), '') <> 'string'
     or (p_receipt ->> 'purchased_on') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then
    raise exception 'invalid_field:purchased_on';
  end if;
  begin
    v_date := (p_receipt ->> 'purchased_on')::date;
  exception when others then
    raise exception 'invalid_field:purchased_on';
  end;
  if v_date > v_today or v_date < v_today - 30 then
    raise exception 'invalid_field:purchased_on';
  end if;

  -- Foto als Beleg (Pflicht): eigener Ordner, hochgeladen, noch nicht verwendet
  v_photo := nullif(pg_catalog.btrim(p_receipt ->> 'photo_path'), '');
  if v_photo is null then
    raise exception 'photo_required';
  end if;
  if v_photo !~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|webp)$' or pg_catalog.split_part(v_photo, '/', 1) <> uid::text then
    raise exception 'invalid_field:photo_path';
  end if;
  if not exists (select 1 from storage.objects o where o.bucket_id = 'receipt-photos' and o.name = v_photo) then
    raise exception 'photo_missing';
  end if;

  -- Positionen
  v_items := p_receipt -> 'items';
  if coalesce(pg_catalog.jsonb_typeof(v_items), '') <> 'array' then
    raise exception 'invalid_field:items';
  end if;
  v_count := pg_catalog.jsonb_array_length(v_items);
  if v_count < 1 or v_count > 100 then
    raise exception 'invalid_field:items';
  end if;

  for v_item in select e.value from pg_catalog.jsonb_array_elements(v_items) with ordinality as e(value, n) order by e.n loop
    v_i := v_i + 1;
    if pg_catalog.jsonb_typeof(v_item) <> 'object' then
      raise exception 'invalid_field:items.%', v_i;
    end if;

    v_name := pg_catalog.btrim(coalesce(v_item ->> 'name', ''));
    if coalesce(pg_catalog.jsonb_typeof(v_item -> 'name'), '') <> 'string'
       or pg_catalog.char_length(v_name) not between 1 and 200 or private.receipt_fold(v_name) = '' then
      raise exception 'invalid_field:items.%.name', v_i;
    end if;
    if coalesce(pg_catalog.jsonb_typeof(v_item -> 'line_text'), 'null') not in ('null', 'string') then
      raise exception 'invalid_field:items.%.line_text', v_i;
    end if;
    v_line := coalesce(nullif(pg_catalog.btrim(v_item ->> 'line_text'), ''), v_name);
    if pg_catalog.char_length(v_line) > 200 then
      raise exception 'invalid_field:items.%.line_text', v_i;
    end if;

    if coalesce(pg_catalog.jsonb_typeof(v_item -> 'is_weighed'), 'null') not in ('null', 'boolean') then
      raise exception 'invalid_field:items.%.is_weighed', v_i;
    end if;
    v_weighed := coalesce((v_item ->> 'is_weighed')::boolean, false);

    if coalesce(pg_catalog.jsonb_typeof(v_item -> 'quantity'), 'null') = 'null' then
      v_qty := 1;
    elsif pg_catalog.jsonb_typeof(v_item -> 'quantity') = 'number' then
      v_qty := (v_item ->> 'quantity')::numeric;
    else
      raise exception 'invalid_field:items.%.quantity', v_i;
    end if;
    if v_qty <= 0 or v_qty > 100 or v_qty <> round(v_qty, 3) or (not v_weighed and v_qty <> trunc(v_qty)) then
      raise exception 'invalid_field:items.%.quantity', v_i;
    end if;

    if coalesce(pg_catalog.jsonb_typeof(v_item -> 'unit_price'), '') <> 'number' then
      raise exception 'invalid_field:items.%.unit_price', v_i;
    end if;
    v_unit := (v_item ->> 'unit_price')::numeric;
    if not (v_unit > 0 and v_unit < 200) or v_unit <> round(v_unit, 2) then
      raise exception 'invalid_field:items.%.unit_price', v_i;
    end if;

    if coalesce(pg_catalog.jsonb_typeof(v_item -> 'discount'), 'null') = 'null' then
      v_discount := 0;
    elsif pg_catalog.jsonb_typeof(v_item -> 'discount') = 'number' then
      v_discount := (v_item ->> 'discount')::numeric;
    else
      raise exception 'invalid_field:items.%.discount', v_i;
    end if;
    if v_discount < 0 or v_discount <> round(v_discount, 2) or v_discount >= round(v_qty * v_unit, 2) then
      raise exception 'invalid_field:items.%.discount', v_i;
    end if;
    if coalesce(pg_catalog.jsonb_typeof(v_item -> 'discount_text'), 'null') not in ('null', 'string') then
      raise exception 'invalid_field:items.%.discount_text', v_i;
    end if;
    v_discount_text := nullif(pg_catalog.btrim(v_item ->> 'discount_text'), '');
    if pg_catalog.char_length(v_discount_text) > 200 then
      raise exception 'invalid_field:items.%.discount_text', v_i;
    end if;

    if coalesce(pg_catalog.jsonb_typeof(v_item -> 'article_id'), 'null') = 'null' then
      v_article := null;
    elsif pg_catalog.jsonb_typeof(v_item -> 'article_id') = 'string'
          and (v_item ->> 'article_id') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
      v_article := (v_item ->> 'article_id')::uuid;
      if not exists (select 1 from public.catalog_articles a where a.id = v_article and a.review_status = 'verified') then
        raise exception 'invalid_field:items.%.article_id', v_i;
      end if;
    else
      raise exception 'invalid_field:items.%.article_id', v_i;
    end if;

    v_sum := v_sum + round(v_qty * v_unit, 2) - v_discount;
    v_rows := pg_catalog.array_append(v_rows, pg_catalog.jsonb_build_object(
      'line_text', v_line, 'name', v_name, 'quantity', v_qty, 'unit_price', v_unit, 'is_weighed', v_weighed,
      'discount', v_discount, 'discount_text', v_discount_text, 'article_id', v_article));
  end loop;

  -- Grenzen je Nutzer
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('receipts:' || uid::text));
  if (select count(*) from public.receipts r
       where r.user_id = uid and r.created_at > pg_catalog.now() - interval '1 day') >= 10 then
    raise exception 'rate_limited';
  end if;
  if exists (select 1 from public.receipts r where r.photo_path = v_photo) then
    raise exception 'duplicate';
  end if;
  -- Derselbe Bon noch einmal (gleicher Tag, Kette, Anzahl und Summe)
  if exists (
    select 1 from public.receipts r
    where r.user_id = uid and r.status <> 'rejected' and r.purchased_on = v_date
      and r.retailer_id is not distinct from v_retailer
      and (select count(*) from public.receipt_items i where i.receipt_id = r.id) = v_count
      and (select coalesce(sum(round(i.quantity * i.unit_price, 2) - i.discount), 0)
             from public.receipt_items i where i.receipt_id = r.id) = v_sum) then
    raise exception 'duplicate';
  end if;

  insert into public.receipts (user_id, retailer_id, store_id, purchased_on, photo_path)
  values (uid, v_retailer, v_store, v_date, v_photo)
  returning id into v_id;

  insert into public.receipt_items (
    receipt_id, position, line_text, name, line_key, quantity, unit_price, is_weighed, discount, discount_text,
    article_id)
  select v_id, x.n::smallint, x.r ->> 'line_text', x.r ->> 'name', pg_catalog.left(private.receipt_fold(x.r ->> 'name'), 200),
         (x.r ->> 'quantity')::numeric, (x.r ->> 'unit_price')::numeric, (x.r ->> 'is_weighed')::boolean,
         (x.r ->> 'discount')::numeric, x.r ->> 'discount_text', (x.r ->> 'article_id')::uuid
  from pg_catalog.unnest(v_rows) with ordinality as x(r, n);

  return v_id;
end;
$$;
revoke all on function public.submit_receipt(jsonb) from public, anon;
grant execute on function public.submit_receipt(jsonb) to authenticated;

-- 9. Prüfen (nur Betreiber) --------------------------------------------------------------------------
-- accepted: jede offene Position mit geprüftem Artikel wird eine Preisbeobachtung (Quelle „Kassenbon“,
-- Kaufdatum 12:00, Filiale des Bons), die Zuordnung Bon-Text → Artikel wird je Kette gemerkt.
-- Positionen ohne Artikel werden abgelehnt. Rabatte werden nicht übernommen: es zählt der Regalpreis davor.
-- Wiegeware: Kilopreis; als Packungspreis nur bei einem 1-kg-Artikel, sonst price_basis kg.
create or replace function private.review_receipt(
  p_receipt uuid, p_decision text, p_note text default null, p_reviewer text default 'manual')
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.receipts%rowtype;
  it record;
  v_retailer_name text;
  v_state text;
  v_city text;
  v_observed timestamptz;
  v_regular numeric;
  v_paid numeric;
  v_offer text;
  v_basis text;
  v_obs uuid;
  v_created integer := 0;
  v_rejected integer := 0;
begin
  if p_decision is null or p_decision not in ('accepted', 'rejected') then
    raise exception 'decision must be accepted or rejected';
  end if;
  select * into r from public.receipts where id = p_receipt for update;
  if not found then raise exception 'receipt not found'; end if;
  if r.status <> 'open' then raise exception 'receipt already reviewed (%)', r.status; end if;

  if p_decision = 'rejected' then
    update public.receipt_items set status = 'rejected' where receipt_id = r.id and status = 'open';
    get diagnostics v_rejected = row_count;
    update public.receipts
       set status = 'rejected', review_note = p_note, reviewed_by = p_reviewer, reviewed_at = pg_catalog.now()
     where id = r.id;
    return pg_catalog.jsonb_build_object('status', 'rejected', 'observations', 0, 'rejected_items', v_rejected);
  end if;

  if r.retailer_id is null then
    raise exception 'receipt has no retailer: reject it or set retailer_id first';
  end if;
  select rt.name into v_retailer_name from public.retailers rt where rt.id = r.retailer_id;
  select s.state, s.city into v_state, v_city from public.stores s where s.id = r.store_id;
  v_observed := least(pg_catalog.now(), (r.purchased_on::timestamp + interval '12 hours') at time zone 'UTC');

  for it in
    select i.id, i.line_key, i.quantity, i.unit_price, i.is_weighed, i.discount, i.discount_text, i.article_id,
           a.product_id, a.name as article_name, a.brand_name, a.package
    from public.receipt_items i
    left join public.catalog_articles a on a.id = i.article_id and a.review_status = 'verified'
    where i.receipt_id = r.id and i.status = 'open'
    order by i.position
  loop
    if it.product_id is null then
      update public.receipt_items set status = 'rejected' where id = it.id;
      v_rejected := v_rejected + 1;
      continue;
    end if;

    -- Rabatte auf dem Bon sind oft App- oder persönliche Coupons (Lidl Plus, Payback): übernommen wird
    -- immer der Regalpreis vor Rabatt als Normalpreis (Betreiberentscheidung 09.12.2026).
    v_regular := it.unit_price;
    v_paid := v_regular;
    v_offer := 'regular';
    v_basis := 'pack';
    if it.is_weighed and not (it.package ->> 'unit' = 'g'
                              and private.receipt_package_total(it.package) = 1000
                              and coalesce(it.package ->> 'count', '1') = '1') then
      v_basis := 'kg';
    end if;

    insert into public.price_observations (
      product_id, article_id, retailer_id, store_id, product_name, brand_name, retailer_name,
      price, currency, unit_price, unit, observed_at, offer_type, regular_price, discount_description,
      source, source_license, source_ref, price_basis, country_code, region, location_label,
      confidence, is_public, review_reasons)
    values (
      it.product_id, it.article_id, r.retailer_id, r.store_id, it.article_name, it.brand_name,
      coalesce(v_retailer_name, r.retailer_id),
      v_paid, 'EUR', case when it.is_weighed then v_paid end, case when it.is_weighed then 'kg' end,
      v_observed, v_offer, case when v_offer = 'sale' then v_regular end,
      case when v_offer = 'sale' then it.discount_text end,
      'Kassenbon', 'Preisfuchs (eigene Nutzermeldungen)', it.id::text, v_basis, 'DE', v_state,
      concat_ws(', ', coalesce(v_retailer_name, r.retailer_id), v_city), 0.75, true, '[]'::jsonb)
    returning id into v_obs;

    update public.receipt_items set status = 'accepted', observation_id = v_obs where id = it.id;

    insert into public.receipt_aliases as ra (retailer_id, line_key, article_id, confirmations, updated_at)
    values (r.retailer_id, it.line_key, it.article_id, 1, pg_catalog.now())
    on conflict (retailer_id, line_key) do update
      set article_id = excluded.article_id,
          confirmations = case when ra.article_id = excluded.article_id then ra.confirmations + 1 else 1 end,
          updated_at = excluded.updated_at;
    v_created := v_created + 1;
  end loop;

  update public.receipts
     set status = 'accepted', review_note = p_note, reviewed_by = p_reviewer, reviewed_at = pg_catalog.now()
   where id = r.id;
  return pg_catalog.jsonb_build_object('status', 'accepted', 'observations', v_created, 'rejected_items', v_rejected);
end;
$$;
revoke all on function private.review_receipt(uuid, text, text, text) from public, anon, authenticated;
grant execute on function private.review_receipt(uuid, text, text, text) to service_role;

-- Aufruf über PostgREST (Schema private ist nicht freigegeben), nur service_role.
create or replace function public.review_receipt(
  p_receipt uuid, p_decision text, p_note text default null, p_reviewer text default 'manual')
returns jsonb
language sql security invoker set search_path = '' as $$
  select private.review_receipt(p_receipt, p_decision, p_note, p_reviewer);
$$;
revoke all on function public.review_receipt(uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.review_receipt(uuid, text, text, text) to service_role;

-- Positionen eines Bons mit gewähltem Artikel und aktuellen Vorschlägen (Betreiber-CLI „show“).
create or replace function public.receipt_review_items(p_receipt uuid)
returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
           'id', i.id, 'position', i.position, 'line_text', i.line_text, 'name', i.name,
           'quantity', i.quantity, 'unit_price', i.unit_price, 'is_weighed', i.is_weighed,
           'discount', i.discount, 'discount_text', i.discount_text, 'status', i.status,
           'article_id', i.article_id, 'article_name', a.name, 'article_brand', a.brand_name,
           'article_package', a.package ->> 'original', 'article_verified', a.review_status = 'verified',
           'candidates', private.receipt_candidates(i.name, r.retailer_id, 3))
         order by i.position), '[]'::jsonb)
  from public.receipt_items i
  join public.receipts r on r.id = i.receipt_id
  left join public.catalog_articles a on a.id = i.article_id
  where i.receipt_id = p_receipt;
$$;
revoke all on function public.receipt_review_items(uuid) from public, anon, authenticated;
grant execute on function public.receipt_review_items(uuid) to service_role;
