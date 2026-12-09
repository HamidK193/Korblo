-- Plus-Grenzen für Gruppen und gemeinsame Listen, auf dem Server durchgesetzt
-- (docs/MONETARISIERUNG.md „Regeln für Gruppen und Plus“, docs/START_LISTE.md).
--
-- Vertrag:
-- * Kostenlos: 1 Gruppe je Person, höchstens 2 Personen je Gruppe, 1 live geteilte Liste je Gruppe.
-- * Plus: bis zu 3 Gruppen je Person, bis zu 6 Personen je Gruppe, Listen unbegrenzt.
-- * Eine Gruppe ist Plus, wenn ein Mitglied Plus hat (public.has_plus) und die Gruppe zu dessen
--   3 ältesten Gruppen gehört (nach Beitritt). Eine Auswahl in der App („diese Gruppe auf Plus heben“)
--   kann später dazukommen, ohne die Regeln zu ändern.
-- * Überschreitung → Fehler 'plus_required' (die Apps zeigen dann die Plus-Seite). Plus-Nutzer an
--   der Obergrenze bekommen 'household full' (6 Personen) bzw. 'too many groups' (3 Gruppen).
-- * Endet Plus: Niemand wird entfernt, nichts wird gelöscht. Keine neuen Einladungen, keine neuen
--   gemeinsamen Listen. Nur die älteste gemeinsame Liste der Gruppe bleibt änderbar („live“); die
--   anderen sind lesbar, Artikel dürfen entfernt, aber nicht hinzugefügt oder geändert werden.
-- * Der persönliche Haushalt ('privat', „Meine Listen“) hat keine Grenzen.
-- * public.my_household_limits() liefert den Apps je Gruppe Plus-Status, Grenzen und die Live-Liste.
--
-- Nur additiv bzw. create or replace; Signaturen und Rechte bestehender Funktionen bleiben gleich.

-- 1. Wann ist eine Gruppe Plus?
create or replace function public.plus_household_ids(p_user uuid)
returns setof uuid language sql stable security definer set search_path = '' as $$
  select m.household_id
  from public.household_members m
  join public.households h on h.id = m.household_id
  where m.user_id = p_user and h.kind <> 'privat' and public.has_plus(p_user)
  order by m.joined_at, m.household_id
  limit 3;
$$;

create or replace function public.household_has_plus(p_household uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.household_members m
    where m.household_id = p_household
      and p_household in (select public.plus_household_ids(m.user_id))
  );
$$;

create or replace function public.group_count(p_user uuid)
returns bigint language sql stable security definer set search_path = '' as $$
  select count(*) from public.household_members m
  join public.households h on h.id = m.household_id
  where m.user_id = p_user and h.kind <> 'privat';
$$;

-- Darf p_user einer weiteren Gruppe angehören? Sonst Fehler.
create or replace function public.check_group_slot(p_user uuid)
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if public.has_plus(p_user) then
    if public.group_count(p_user) >= 3 then raise exception 'too many groups'; end if;
  elsif public.group_count(p_user) >= 1 then
    raise exception 'plus_required';
  end if;
end;
$$;

-- Darf die Gruppe eine weitere Person aufnehmen (Einladung oder Beitritt)? Sonst Fehler.
create or replace function public.check_member_slot(p_household uuid)
returns void language plpgsql stable security definer set search_path = '' as $$
declare
  members bigint := (select count(*) from public.household_members where household_id = p_household);
begin
  if members >= 6 then raise exception 'household full'; end if;
  if members >= 2 and not public.household_has_plus(p_household) then raise exception 'plus_required'; end if;
end;
$$;

-- Älteste gemeinsame Liste einer Gruppe (bleibt ohne Plus live).
create or replace function public.live_list_id(p_household uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select id from public.shared_lists where household_id = p_household order by created_at, id limit 1;
$$;

-- 2. Gruppen-Funktionen mit Grenzen (sonst wie in 20261208150000 bzw. 20261208200000).
create or replace function public.create_household(p_name text, p_kind text, p_emoji text, p_display_name text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  new_id uuid;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  if p_kind = 'privat' then raise exception 'personal household is created automatically'; end if;
  perform public.check_group_slot(auth.uid());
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
  perform public.check_member_slot(p_household);
  delete from public.household_invites where expires_at < now();
  for i in 0..7 loop
    new_code := new_code || substr(alphabet, (get_byte(bytes, i) % 32) + 1, 1);
  end loop;
  insert into public.household_invites (code, household_id, created_by) values (new_code, p_household, auth.uid());
  return new_code;
end;
$$;

create or replace function public.invite_to_household_by_email(p_household uuid, p_email text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_email text := lower(trim(p_email));
  new_code text := '';
  bytes bytea := extensions.gen_random_bytes(8);
  existing text;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  if not public.is_household_member(p_household) then raise exception 'not a member'; end if;
  if exists (select 1 from public.households where id = p_household and kind = 'privat') then
    raise exception 'personal household cannot be shared';
  end if;
  if v_email is null or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or char_length(v_email) > 254 then
    raise exception 'invalid email';
  end if;
  if v_email = public.current_email() then raise exception 'cannot invite yourself'; end if;
  if exists (
    select 1 from public.household_members m join auth.users u on u.id = m.user_id
    where m.household_id = p_household and lower(u.email) = v_email
  ) then
    raise exception 'already a member';
  end if;
  perform public.check_member_slot(p_household);
  delete from public.household_invites where expires_at < now();
  select code into existing from public.household_invites
  where household_id = p_household and invited_email = v_email limit 1;
  if existing is not null then
    update public.household_invites set expires_at = now() + interval '7 days', created_by = auth.uid()
    where code = existing;
    return existing;
  end if;
  if (select count(*) from public.household_invites where household_id = p_household and invited_email is not null) >= 20 then
    raise exception 'too many invites';
  end if;
  for i in 0..7 loop
    new_code := new_code || substr(alphabet, (get_byte(bytes, i) % 32) + 1, 1);
  end loop;
  insert into public.household_invites (code, household_id, created_by, invited_email)
  values (new_code, p_household, auth.uid(), v_email);
  return new_code;
end;
$$;

create or replace function public.join_household(p_code text, p_display_name text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  target uuid;
  bound_email text;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  select household_id, invited_email into target, bound_email from public.household_invites
  where code = upper(trim(p_code)) and expires_at > now();
  if target is null then raise exception 'invalid or expired code'; end if;
  if bound_email is not null and bound_email is distinct from public.current_email() then
    raise exception 'invalid or expired code';
  end if;
  if exists (select 1 from public.households where id = target and kind = 'privat') then
    raise exception 'personal household cannot be joined';
  end if;
  if not public.is_household_member(target) then
    perform public.check_member_slot(target);
    perform public.check_group_slot(auth.uid());
  end if;
  insert into public.household_members (household_id, user_id, display_name)
  values (target, auth.uid(), trim(p_display_name))
  on conflict (household_id, user_id) do nothing;
  -- Adress-Einladungen sind nach dem Beitritt erledigt.
  if bound_email is not null then
    delete from public.household_invites where code = upper(trim(p_code));
  end if;
  return target;
end;
$$;

-- 3. Gemeinsame Listen: ohne Plus eine je Gruppe (Anlegen und Verschieben in eine Gruppe).
create or replace function public.enforce_shared_list_limit()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.household_id = old.household_id then return new; end if;
  if exists (select 1 from public.households where id = new.household_id and kind = 'privat') then return new; end if;
  if not public.household_has_plus(new.household_id)
     and exists (select 1 from public.shared_lists where household_id = new.household_id and id <> new.id) then
    raise exception 'plus_required';
  end if;
  return new;
end;
$$;
drop trigger if exists trg_shared_list_limit on public.shared_lists;
create trigger trg_shared_list_limit before insert or update of household_id on public.shared_lists
  for each row execute function public.enforce_shared_list_limit();

-- Ohne Plus bleibt nur die älteste Liste der Gruppe änderbar; Entfernen geht immer.
create or replace function public.enforce_live_list()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  target uuid;
begin
  select household_id into target from public.shared_lists where id = new.list_id;
  if target is null or exists (select 1 from public.households where id = target and kind = 'privat') then
    return new;
  end if;
  if new.list_id is distinct from public.live_list_id(target) and not public.household_has_plus(target) then
    raise exception 'plus_required';
  end if;
  return new;
end;
$$;
drop trigger if exists trg_live_list on public.shared_list_items;
create trigger trg_live_list before insert or update on public.shared_list_items
  for each row execute function public.enforce_live_list();

-- 4. Status für die Apps: je eigene Gruppe Plus, Grenzen, Belegung und Live-Liste.
create or replace function public.my_household_limits()
returns table (household_id uuid, plus boolean, members bigint, member_limit integer,
               lists bigint, list_limit integer, live_list_id uuid)
language sql stable security definer set search_path = '' as $$
  select h.id,
    public.household_has_plus(h.id),
    (select count(*) from public.household_members x where x.household_id = h.id),
    case when public.household_has_plus(h.id) then 6 else 2 end,
    (select count(*) from public.shared_lists l where l.household_id = h.id),
    case when public.household_has_plus(h.id) then null else 1 end,
    case when public.household_has_plus(h.id) then null else public.live_list_id(h.id) end
  from public.households h
  join public.household_members m on m.household_id = h.id and m.user_id = auth.uid()
  where h.kind <> 'privat';
$$;

revoke all on function public.plus_household_ids(uuid), public.household_has_plus(uuid), public.group_count(uuid),
  public.check_group_slot(uuid), public.check_member_slot(uuid), public.live_list_id(uuid),
  public.enforce_shared_list_limit(), public.enforce_live_list()
  from public, anon, authenticated;
revoke all on function public.my_household_limits() from public, anon;
grant execute on function public.my_household_limits() to authenticated, service_role;
grant execute on function public.household_has_plus(uuid) to service_role;
