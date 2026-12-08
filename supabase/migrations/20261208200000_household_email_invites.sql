-- Einladungen an eine E-Mail-Adresse (Website: Profil → Gruppen; App folgt).
--
-- Vertrag:
-- * household_invites.invited_email (klein geschrieben) = Einladung für genau diese Adresse.
--   Ohne Adresse bleibt es ein Code/Link für alle, die ihn haben (wie bisher).
-- * Die eingeladene Person sieht offene Einladungen an ihre Anmelde-Adresse über
--   public.my_household_invites() und kann beitreten (join_household mit dem Code) oder
--   ablehnen (decline_household_invite). Eine E-Mail verschickt der Server nicht.
-- * Mitglieder sehen offene Adress-Einladungen ihrer Gruppe (household_email_invites) und
--   können sie zurückziehen (revoke_household_invite).
-- * Adress-Einladungen gelten nur für diese Adresse und nur einmal; 7 Tage gültig.
--
-- Nur additiv bzw. create or replace; Signaturen bestehender Funktionen bleiben gleich.

alter table public.household_invites add column if not exists invited_email text;
alter table public.household_invites add column if not exists created_at timestamptz not null default now();
alter table public.household_invites drop constraint if exists household_invites_invited_email_check;
alter table public.household_invites add constraint household_invites_invited_email_check
  check (invited_email is null or (invited_email = lower(invited_email) and invited_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(invited_email) <= 254));
create index if not exists idx_household_invites_email on public.household_invites(invited_email) where invited_email is not null;

create or replace function public.current_email()
returns text language sql stable set search_path = '' as $$
  select lower(nullif(trim(coalesce(auth.jwt() ->> 'email', '')), ''));
$$;

-- Neuer Code für eine Adresse; gibt es schon eine offene Einladung, wird sie verlängert.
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
  if (select count(*) from public.household_members where household_id = p_household) >= 6 then
    raise exception 'household full';
  end if;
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

-- Offene Einladungen an die eigene Anmelde-Adresse (ohne Gruppen, in denen man schon ist).
create or replace function public.my_household_invites()
returns table (code text, household_id uuid, name text, kind text, emoji text, member_count bigint, invited_by text, expires_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select i.code, h.id, h.name, h.kind, h.emoji,
    (select count(*) from public.household_members m where m.household_id = h.id),
    (select m.display_name from public.household_members m where m.household_id = h.id and m.user_id = i.created_by),
    i.expires_at
  from public.household_invites i
  join public.households h on h.id = i.household_id
  where auth.uid() is not null
    and i.invited_email is not null
    and i.invited_email = public.current_email()
    and i.expires_at > now()
    and h.kind <> 'privat'
    and not public.is_household_member(h.id)
  order by i.created_at desc;
$$;

create or replace function public.decline_household_invite(p_code text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  delete from public.household_invites
  where code = upper(trim(p_code)) and invited_email is not null and invited_email = public.current_email();
end;
$$;

-- Offene Adress-Einladungen einer Gruppe (nur für Mitglieder).
create or replace function public.household_email_invites(p_household uuid)
returns table (code text, invited_email text, invited_by text, expires_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select i.code, i.invited_email,
    (select m.display_name from public.household_members m where m.household_id = i.household_id and m.user_id = i.created_by),
    i.expires_at
  from public.household_invites i
  where i.household_id = p_household
    and i.invited_email is not null
    and i.expires_at > now()
    and public.is_household_member(p_household)
  order by i.created_at desc;
$$;

create or replace function public.revoke_household_invite(p_code text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  delete from public.household_invites i
  where i.code = upper(trim(p_code)) and public.is_household_member(i.household_id);
end;
$$;

-- Adress-Einladungen gelten nur für die eingeladene Adresse (Vorschau und Beitritt).
create or replace function public.preview_household_invite(p_code text)
returns table (household_id uuid, name text, kind text, emoji text, member_count bigint)
language sql stable security definer set search_path = '' as $$
  select h.id, h.name, h.kind, h.emoji,
    (select count(*) from public.household_members m where m.household_id = h.id)
  from public.household_invites i
  join public.households h on h.id = i.household_id
  where i.code = upper(trim(p_code)) and i.expires_at > now() and auth.uid() is not null
    and h.kind <> 'privat'
    and (i.invited_email is null or i.invited_email = public.current_email());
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
  if (select count(*) from public.household_members where household_id = target) >= 6
     and not public.is_household_member(target) then
    raise exception 'household full';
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

revoke execute on function public.current_email(), public.invite_to_household_by_email(uuid, text),
  public.my_household_invites(), public.decline_household_invite(text),
  public.household_email_invites(uuid), public.revoke_household_invite(text)
  from public, anon;
grant execute on function public.current_email(), public.invite_to_household_by_email(uuid, text),
  public.my_household_invites(), public.decline_household_invite(text),
  public.household_email_invites(uuid), public.revoke_household_invite(text)
  to authenticated;
