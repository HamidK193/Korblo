-- Eigene Bilder (Betreiber 16.12.2026): Jedes Produktbild wird auf dem eigenen PC neu gerendert; echte Fotos
-- (Open Food Facts, Prospektbild des kaufDA-Angebots) dienen nur noch als Vorlage und werden nie selbst
-- veröffentlicht. Für Artikel ohne Barcode liegt das Bild wie ein neutrales Bild in neutral_packshots (ohne
-- source_gtin, also „Eigenes Bild“, Urheber Korblo, image_ai) und hängt über den neuen Grund 'eigenes_bild'
-- an genau seinem Artikel. Anders als 'neutral' darf es eine Marke zeigen, weil es das Produkt selbst zeigt;
-- das prüft publish_packshots.py (data/eigene_bilder.json). Die View bleibt unverändert.

alter table public.article_packshot_links
  drop constraint article_packshot_links_reason_check,
  add constraint article_packshot_links_reason_check
    check (reason in ('gleiches_produkt', 'sorte', 'neutral', 'kasten', 'eigenes_bild')),
  drop constraint article_packshot_links_target_check,
  add constraint article_packshot_links_target_check check (
    (reason in ('neutral', 'kasten', 'eigenes_bild') and neutral_key is not null and gtin is null and photo_gtin is null)
    or (reason not in ('neutral', 'kasten', 'eigenes_bild') and neutral_key is null and num_nonnulls(gtin, photo_gtin) = 1));
