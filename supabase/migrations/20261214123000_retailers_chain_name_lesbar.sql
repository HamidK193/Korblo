-- Leserecht für retailers.chain_name (20261214120000_basics_ketten.sql): retailers hat nur Spalten-Rechte, ohne
-- dieses Recht brach public_basic_prices für anon/authenticated mit „permission denied for table retailers“ ab.
grant select (chain_name) on public.retailers to anon, authenticated;
