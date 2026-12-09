-- 2026-12-09: Online-Shops als eigene Händler (Partnerfeeds, backend/jobs/partner_feed_agent.py).
--
-- Online-Preise sind keine Marktpreise: REWE Lieferservice kann anders kosten als ein REWE-Markt.
-- Deshalb hängen Partnerfeed-Preise nie an der Kette (retailer_id 'rewe'), sondern an eigenen
-- Händlern mit channel = 'online'. Die Beobachtungen bleiben vorerst is_public = false
-- (data/partner_feeds.json: "public" und "apps_show_online_shops"), bis die Apps Online-Shops
-- getrennt von Märkten zeigen (docs/PARTNERFEEDS.md, Abschnitt „Was die Apps brauchen“).
-- Additiv: bestehende Händler bekommen channel = 'store'.

alter table public.retailers
  add column if not exists channel text not null default 'store',
  add column if not exists website text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'retailers_channel_check') then
    alter table public.retailers
      add constraint retailers_channel_check check (channel in ('store', 'online'));
  end if;
end $$;

comment on column public.retailers.channel is
  'store = Kette mit Filialen (Preise am Markt), online = Online-Shop/Lieferdienst (Preise nur online, keine Filiale).';
comment on column public.retailers.website is
  'Startseite des Shops ohne Partner-Tracking (nur Information, kein Partnerlink).';

insert into public.retailers (id, name, normalized_name, channel, website) values
  ('rewe_online', 'REWE Lieferservice', 'rewe lieferservice', 'online', 'https://shop.rewe.de'),
  ('picnic', 'Picnic', 'picnic', 'online', 'https://picnic.app/de/'),
  ('mytime', 'myTime.de', 'mytime de', 'online', 'https://www.mytime.de'),
  ('flaschenpost', 'Flaschenpost', 'flaschenpost', 'online', 'https://www.flaschenpost.de')
on conflict (id) do update
  set channel = excluded.channel, website = coalesce(public.retailers.website, excluded.website);

grant select (channel, website) on public.retailers to anon, authenticated;
