import { useEffect, useMemo, useRef, useState } from 'react';
import { catalogProducts, rememberCatalogProducts, type Product } from '@/data/products';
import { loadCatalogPage, mergeCatalogItems, searchCatalog, type CatalogCursor } from '@/lib/catalog';
import { mergeFamilyDuplicates, productFamilyInfo } from '@/lib/families';
import { supabase } from '@/lib/supabase';
import { withPriceOnly } from '@/lib/unpriced';
import { useAppState } from '@/state/app-state';

type SearchResult = {
  query: string;
  category?: string;
  pricedOnly: boolean;
  items: Product[];
  hasMore: boolean;
  received: boolean;
  loading: boolean;
  error: boolean;
};

const hasLivePrice = (product: Product) => product.prices.some((price) => !price.demo);

// Artikel mit Preis zuerst: Alle aktuellen Preise lädt die App beim Start, die passenden lokalen Treffer
// stehen deshalb vorn (auch solange der Katalog noch lädt), selbst wenn sie im alphabetischen Katalog erst
// auf späteren Seiten kämen. Danach die geladenen Katalogseiten (meist ohne Preis), jeder Artikel nur einmal.
// Dubletten (gleiches Produkt, gleiche Größe, anderer Barcode) als eine Zeile, an der Stelle des ersten Treffers.
export function pricedThenCatalog(local: readonly Product[], remote: readonly Product[]): Product[] {
  const priced = local.filter(hasLivePrice);
  return mergeFamilyDuplicates(mergeCatalogItems(priced, remote), productFamilyInfo);
}

// Der lokale Katalog zum Preisstand `_version` (priceData): Der Provider erneuert den Katalog, bevor er
// priceData ersetzt; so rechnet die Suche mit neuen Preisen neu.
function catalogFor(_version: unknown): Product[] {
  return catalogProducts;
}

// `enabled`: Katalog-Abfrage beim Server erlaubt. Die Suche fragt nur mit Suchwort (nie den ganzen Katalog
// ohne Suchwort); die lokalen Treffer mit Preis stehen immer bereit.
// `pricedOnly`: Artikel ohne Preis weglassen (Suche und Kategorie, Betreiberentscheidung 14.12.2026): Der Server
// liefert dann nur Artikel mit Preis (catalog_page.only_priced), die lokalen Treffer werden ebenso gefiltert. Die
// Zuordnung beim Kassenbon sucht weiter im ganzen Katalog.
export function useCatalogSearch(
  query: string,
  category?: string,
  { enabled = true, pricedOnly = false, preferServerOrder = false }: {
    enabled?: boolean; pricedOnly?: boolean; preferServerOrder?: boolean;
  } = {},
) {
  const { priceData } = useAppState();
  const { loadedAt } = priceData;
  const configured = supabase !== null;
  const server = configured && enabled;
  const [remote, setRemote] = useState<SearchResult>();
  // „Erneut versuchen“ nach einem Fehler auf der ersten Seite: die Abfrage noch einmal starten.
  const [attempt, setAttempt] = useState(0);
  const loadNext = useRef<() => void>(() => undefined);

  useEffect(() => {
    if (!server) return;
    const controller = new AbortController();
    const identity = { query, category, pricedOnly };
    const matches = (previous?: SearchResult) =>
      previous?.query === query && previous.category === category && previous.pricedOnly === pricedOnly;
    let next: CatalogCursor | undefined;
    let busy = false;

    const fetchPage = async (cursor?: CatalogCursor) => {
      if (busy || controller.signal.aborted) return;
      busy = true;
      setRemote((previous) => ({
        ...identity, items: matches(previous) ? previous?.items ?? [] : [],
        hasMore: Boolean(cursor), received: matches(previous) && Boolean(previous?.received), loading: true, error: false,
      }));
      const page = await loadCatalogPage(query, category, cursor, controller.signal, { onlyPriced: pricedOnly }).catch(() => null);
      busy = false;
      if (controller.signal.aborted) return;
      if (!page) {
        setRemote((previous) => ({
          ...identity, items: matches(previous) ? previous?.items ?? [] : [],
          hasMore: Boolean(cursor), received: matches(previous) && Boolean(previous?.received), loading: false, error: true,
        }));
        return;
      }
      next = page.next;
      rememberCatalogProducts(page.items);
      setRemote((previous) => ({
        ...identity, items: mergeCatalogItems(cursor ? previous?.items ?? [] : [], page.items),
        hasMore: Boolean(next), received: true, loading: false, error: false,
      }));
    };

    loadNext.current = () => {
      if (next) void fetchPage(next);
    };
    const timer = setTimeout(() => void fetchPage(), 150);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [server, query, category, loadedAt, attempt, pricedOnly]);

  const result = server && remote && remote.query === query && remote.category === category && remote.pricedOnly === pricedOnly ? remote : undefined;
  // Für Textsuche sind die gelieferten Katalogseiten maßgeblich, auch eine leere erste Seite.
  // Beim Nachladen und bei einem Fehler danach bleiben die bereits gelieferten Seiten sichtbar.
  const usesServerOrder = preferServerOrder && Boolean(query.trim()) && Boolean(result?.received);
  const items = useMemo(() => {
    if (usesServerOrder && result) return result.items;
    const local = searchCatalog(catalogFor(priceData), query, category);
    if (!configured || (result?.error && !result.received)) return local;
    return pricedThenCatalog(local, result?.items ?? []);
  }, [usesServerOrder, result, priceData, query, category, configured]);
  return {
    items: pricedOnly ? withPriceOnly(items) : items,
    server,
    usesServerOrder,
    loading: server && (!result || result.loading),
    error: result?.error ?? false,
    hasMore: result?.hasMore ?? false,
    loadMore: () => { if (result?.hasMore && !result.loading) loadNext.current(); },
    retry: () => {
      if (result?.hasMore) loadNext.current();
      else setAttempt((value) => value + 1);
    },
  };
}
