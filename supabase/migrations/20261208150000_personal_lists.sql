-- Eigene Listen im Konto: App und Website zeigen für angemeldete Nutzer dieselben Listen.
--
-- Vertrag (App mobile/ und Website web/):
-- * Jeder Nutzer hat genau einen persönlichen Haushalt: kind = 'privat', Name „Meine Listen“,
--   Emoji 🧺. Er ist nie beitretbar und wird nie als Gruppe angezeigt. Angelegt wird er nur
--   über public.ensure_personal_household (idempotent).
-- * Listen (shared_lists) im 'privat'-Haushalt = eigene Listen des Nutzers; Listen in anderen
--   Haushalten = gemeinsame Gruppenlisten (wie bisher).
-- * Die Policies shared_lists_all und shared_list_items_all (über is_household_member bzw.
--   can_access_shared_list) gelten unverändert. Einziges Mitglied des 'privat'-Haushalts ist
--   der Nutzer selbst, also sieht und ändert nur er diese Listen.
-- * Artikel-IDs in shared_list_items.product_id: Katalogartikel → article_id (UUID als Text),
--   Standardprodukt bzw. Produkttyp → Typ-ID (z. B. milk_15, bananas_1kg), alles andere so,
--   wie die App es heute speichert.
--
-- Für die Live-Datenbank: nur additiv bzw. create or replace; Signaturen und Rechte der
-- bestehenden Funktionen bleiben gleich. Bestehende Haushalte erfüllen den neuen Check.

-- 1. 'privat' als Haushaltsart. Der Check entstand inline (Name households_kind_check);
--    zur Sicherheit wird jeder Check auf kind ersetzt, damit kein alter Check 'privat' blockiert.
do $$
declare
  constraint_name text;
begin
  for constraint_name in
    select conname from pg_constraint
    where conrelid = 'public.households'::regclass and contype = 'c'
      and pg_get_constraintdef(oid) like '%kind%'
  loop
    execute format('alter table public.households drop constraint if exists %I', constraint_name);
  end loop;
end $$;
alter table public.households drop constraint if exists households_kind_check;
alter table public.households add constraint households_kind_check
  check (kind in ('familie', 'wg', 'freunde', 'privat'));

-- Genau ein persönlicher Haushalt je Nutzer (auch bei parallelen Aufrufen).
create unique index if not exists households_one_privat_per_user
  on public.households (created_by) where kind = 'privat';

-- 2. Persönlichen Haushalt holen oder anlegen (gleiche Inserts wie create_household, Rolle admin).
create or replace function public.ensure_personal_household(p_display_name text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  found uuid;
  member_name text := left(coalesce(nullif(trim(p_display_name), ''), 'Ich'), 30);
begin
  if me is null then raise exception 'not authenticated'; end if;

  select h.id into found
  from public.households h
  join public.household_members m on m.household_id = h.id and m.user_id = me
  where h.kind = 'privat' and h.created_by = me
  order by h.created_at
  limit 1;
  if found is not null then return found; end if;

  begin
    insert into public.households (name, kind, emoji, created_by)
    values ('Meine Listen', 'privat', '🧺', me) returning id into found;
  exception when unique_violation then
    -- Paralleler Aufruf oder fehlende Mitgliedschaft: vorhandenen Haushalt nehmen.
    select id into found from public.households where kind = 'privat' and created_by = me;
  end;

  insert into public.household_members (household_id, user_id, display_name, role)
  values (found, me, member_name, 'admin')
  on conflict (household_id, user_id) do nothing;
  return found;
end;
$$;

revoke execute on function public.ensure_personal_household(text) from public, anon, service_role;
grant execute on function public.ensure_personal_household(text) to authenticated;

-- 3. Gruppen-Funktionen: 'privat' nur über ensure_personal_household, nie einladen oder beitreten.
create or replace function public.create_household(p_name text, p_kind text, p_emoji text, p_display_name text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  new_id uuid;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  if p_kind = 'privat' then raise exception 'personal household is created automatically'; end if;
  insert into public.households (name, kind, emoji, created_by)
  values (trim(p_name), p_kind, p_emoji, auth.uid()) returning id into new_id;
  insert into public.household_members (household_id, user_id, display_name, role)
  values (new_id, auth.uid(), trim(p_display_name), 'admin');
  return new_id;
end;
$$;

create or replace function public.create_household_invite(p_household uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  new_code text := '';
  bytes bytea := extensions.gen_random_bytes(8);
begin
  if not public.is_household_member(p_household) then raise exception 'not a member'; end if;
  if exists (select 1 from public.households where id = p_household and kind = 'privat') then
    raise exception 'personal household cannot be shared';
  end if;
  delete from public.household_invites where expires_at < now();
  for i in 0..7 loop
    new_code := new_code || substr(alphabet, (get_byte(bytes, i) % 32) + 1, 1);
  end loop;
  insert into public.household_invites (code, household_id, created_by) values (new_code, p_household, auth.uid());
  return new_code;
end;
$$;

create or replace function public.preview_household_invite(p_code text)
returns table (household_id uuid, name text, kind text, emoji text, member_count bigint)
language sql stable security definer set search_path = '' as $$
  select h.id, h.name, h.kind, h.emoji,
    (select count(*) from public.household_members m where m.household_id = h.id)
  from public.household_invites i
  join public.households h on h.id = i.household_id
  where i.code = upper(trim(p_code)) and i.expires_at > now() and auth.uid() is not null
    and h.kind <> 'privat';
$$;

create or replace function public.join_household(p_code text, p_display_name text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  target uuid;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  select household_id into target from public.household_invites
  where code = upper(trim(p_code)) and expires_at > now();
  if target is null then raise exception 'invalid or expired code'; end if;
  if exists (select 1 from public.households where id = target and kind = 'privat') then
    raise exception 'personal household cannot be joined';
  end if;
  if (select count(*) from public.household_members where household_id = target) >= 6 then
    raise exception 'household full';
  end if;
  insert into public.household_members (household_id, user_id, display_name)
  values (target, auth.uid(), trim(p_display_name))
  on conflict (household_id, user_id) do nothing;
  return target;
end;
$$;
