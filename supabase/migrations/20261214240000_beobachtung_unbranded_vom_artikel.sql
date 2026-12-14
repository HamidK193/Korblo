-- Preise ohne Marke übernehmen „unbranded“ vom Katalogartikel (Basics-Prüfung 14.12.2026).
--
-- Die Bilder-KI hat 26 lose Artikel geprüft und auf unbranded gesetzt (20261214100000_frischware_unbranded.sql).
-- kaufDA liefert für Angebote ohne Marke aber fast immer brand_type „manufacturer“; der tägliche Lauf schrieb das
-- bei Wild-Bratwurst (Unterkategorie Wurst, keine Frischware-Regel) wieder in die Preisbeobachtung. Ein Trigger
-- übernimmt deshalb den Typ des Artikels, solange die Beobachtung selbst keine Marke trägt. Verpackte Ware mit
-- Marke bleibt unberührt: Der Artikel muss unbranded sein und die Beobachtung ohne Markennamen.

create or replace function public.price_observation_unbranded_from_article()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.article_id is not null
     and nullif(btrim(new.brand_name), '') is null
     and new.brand_type is distinct from 'unbranded'
     and exists (select 1 from public.catalog_articles a where a.id = new.article_id and a.brand_type = 'unbranded') then
    new.brand_type := 'unbranded';
  end if;
  return new;
end;
$$;

revoke all on function public.price_observation_unbranded_from_article() from public, anon, authenticated;

drop trigger if exists price_observation_unbranded on public.price_observations;
create trigger price_observation_unbranded
  before insert or update of brand_type, brand_name, article_id on public.price_observations
  for each row execute function public.price_observation_unbranded_from_article();

update public.price_observations o set brand_type = 'unbranded'
from public.catalog_articles a
where a.id = o.article_id
  and a.brand_type = 'unbranded'
  and nullif(btrim(o.brand_name), '') is null
  and o.brand_type is distinct from 'unbranded';
