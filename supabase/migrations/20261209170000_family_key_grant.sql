-- catalog_articles ist für anon/authenticated nur spaltenweise lesbar (20260905180235_structured_catalog.sql).
-- Die Katalogansicht (security_invoker) liest seit 20261209160000 auch family_key, also Freigabe nachziehen.
grant select (family_key) on public.catalog_articles to anon, authenticated;
