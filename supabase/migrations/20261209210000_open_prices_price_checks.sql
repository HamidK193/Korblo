-- Alte Open-Prices-Beobachtungen nach derselben Regel wie backend/jobs/price_checks.py korrigieren
-- (Betreiberentscheidung 09.12.2026; neue Importe prüfen seitdem selbst). Der Preis bleibt immer.
--
-- - Grundpreis: weicht er um mehr als 5 % (mindestens einen halben Cent) von Preis ÷ Menge der Packung ab,
--   wird er aus Preis und Packung neu berechnet (Open Prices liest die Menge verlässlich aus Open Food Facts).
--   Ein Grundpreis von 0 oder weniger fällt weg. Ohne vergleichbare Packung bleibt er unverändert.
-- - Normalpreis: ergibt er 50 % Rabatt oder mehr, fällt er weg.
--
-- Die alten Werte stehen danach intern in raw_payload.price_checks (für anon nicht lesbar), im selben
-- Format wie beim Import. Lesend geprüft am 09.12.2026: 40 öffentliche Zeilen mit Normalpreis ab 50 % Rabatt,
-- 1 mit falschem Grundpreis (dazu ggf. nicht öffentliche Zeilen derselben Quelle).

do $$
declare
  changed integer;
begin
  with checked as (
    select
      o.id,
      o.price,
      o.regular_price,
      o.unit_price,
      o.unit,
      case a.package->>'unit' when 'g' then 'kg' when 'ml' then 'l' when 'each' then 'Stück' end as base_unit,
      case
        when a.package->>'unit' in ('g', 'ml', 'each')
          and (a.package->>'total') ~ '^[0-9]+(\.[0-9]+)?([eE][+-]?[0-9]+)?$'
          and (a.package->>'total')::numeric > 0
          and o.price > 0
        then o.price / (a.package->>'total')::numeric
          * case a.package->>'unit' when 'each' then 1 else 1000 end
      end as exact,
      case lower(coalesce(o.unit, ''))
        when 'kg' then 'kg' when 'l' then 'l' when 'liter' then 'l'
        when 'stück' then 'Stück' when 'stk' then 'Stück' when 'stk.' then 'Stück'
      end as stored_unit
    from public.price_observations o
    left join public.catalog_articles a on a.id = o.article_id
    where o.source = 'Open Prices'
  ),
  decided as (
    select
      id,
      unit_price,
      unit,
      regular_price,
      case
        when unit_price is null then null
        when unit_price <= 0 then 'unit_price_dropped'
        when exact is not null and stored_unit = base_unit
          and abs(unit_price - exact) > greatest(exact * 0.05, 0.005) then 'unit_price_recomputed'
      end as unit_fix,
      case
        when regular_price > 0 and price < regular_price
          and (regular_price - price) / regular_price >= 0.50 then 'regular_price_dropped'
      end as regular_fix,
      round(exact, 2) as new_unit_price,
      base_unit
    from checked
  ),
  fixes as (
    select
      id,
      unit_fix,
      regular_fix,
      new_unit_price,
      base_unit,
      jsonb_build_object(
        'corrections', to_jsonb(array_remove(array[unit_fix, regular_fix], null)),
        'before', jsonb_strip_nulls(jsonb_build_object(
          'unit_price', case when unit_fix is not null then to_jsonb(unit_price) end,
          'unit', case when unit_fix is not null then to_jsonb(unit) end,
          'regular_price', case when regular_fix is not null then to_jsonb(regular_price) end
        )),
        'checked_by', 'migration 20261209210000'
      ) as price_checks
    from decided
    where unit_fix is not null or regular_fix is not null
  )
  update public.price_observations o
  set
    unit_price = case f.unit_fix
      when 'unit_price_recomputed' then f.new_unit_price
      when 'unit_price_dropped' then null
      else o.unit_price end,
    unit = case f.unit_fix
      when 'unit_price_recomputed' then f.base_unit
      when 'unit_price_dropped' then null
      else o.unit end,
    regular_price = case when f.regular_fix is not null then null else o.regular_price end,
    raw_payload = case
      when jsonb_typeof(o.raw_payload) = 'object' then jsonb_set(o.raw_payload, '{price_checks}', f.price_checks)
      else o.raw_payload end
  from fixes f
  where o.id = f.id;

  get diagnostics changed = row_count;
  raise notice 'Open Prices: % Beobachtungen nach price_checks korrigiert', changed;
end
$$;
