-- Schaltet die Kaufanzeige frei. Die offene Testphase und der Abgleich
-- bestehender Abos werden unabhängig davon gesteuert.
alter table public.plus_open_phase add column purchases_enabled boolean not null default false;

create function public.plus_purchase_enabled()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.plus_open_phase p
    join auth.users u on u.id = auth.uid()
    where p.id and p.purchases_enabled and not u.is_anonymous
  );
$$;

revoke all on function public.plus_purchase_enabled() from public, anon, service_role;
grant execute on function public.plus_purchase_enabled() to authenticated;
