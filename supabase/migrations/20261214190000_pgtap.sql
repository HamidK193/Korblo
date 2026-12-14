-- pgTAP für die SQL-Tests (Auftrag der Koordination 14.12.2026): supabase/tests/database_security.test.sql nutzt
-- plan()/ok()/finish(). Nur Testfunktionen im Schema extensions, keine Daten, keine Rechte für anon.
create extension if not exists pgtap with schema extensions;
