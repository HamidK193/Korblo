-- Branding: Lizenz-/Herkunftstext der Nutzermeldungen von "Preisfuchs (eigene Nutzermeldungen)"
-- auf "Korblo (Community-Meldungen)" umstellen (Betreiberentscheidung 08.12.2026).
-- Der Quellwert source = 'Nutzermeldung' bleibt unverändert, Apps erkennen ihn weiter.

-- 1. Funktion private.moderate_price_report: nur den Text ersetzen, Rest der Definition,
--    Rechte und Eigentümer bleiben erhalten (create or replace aus der aktuellen Definition).
do $$
declare
  def text;
begin
  def := pg_get_functiondef('private.moderate_price_report(uuid, text, text, text)'::regprocedure);
  if position('Preisfuchs (eigene Nutzermeldungen)' in def) > 0 then
    execute replace(def, 'Preisfuchs (eigene Nutzermeldungen)', 'Korblo (Community-Meldungen)');
  end if;
end;
$$;

-- 2. Bereits veröffentlichte Beobachtungen umbenennen.
update public.price_observations
   set source_license = 'Korblo (Community-Meldungen)'
 where source_license = 'Preisfuchs (eigene Nutzermeldungen)';
