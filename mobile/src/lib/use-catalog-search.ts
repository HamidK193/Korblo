import { useEffect, useMemo, useRef, useState } from 'react';
import { catalogProducts, rememberCatalogProducts, type Product } from '@/data/products';
import { loadCatalogPage, mergeCatalogItems, searchCatalog, type CatalogCursor } from '@/lib/catalog';
import { mergeFamilyDuplicates, productFamilyInfo } from '@/lib/families';
import { supabase } from '@/lib/supabase';
import { hasAnyPrice, withPriceOnly } from '@/lib/unpriced';
import { useAppState } from '@/state/app-state';

type SearchResult = {
  query: string;
  category?: string;
  items: Product[];
  hasMore: boolean;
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
// `pricedOnly`: Artikel ohne Preis weglassen (Suche und Kategorie, Betreiberentscheidung 14.12.2026; die
// Zuordnung beim Kassenbon sucht weiter im ganzen Katalog). Dann blättert die Suche nur weiter, solange eine
// Seite einen Artikel mit Preis bringt, der nicht schon unter den lokalen Treffern steht: Der Server sortiert
// ohne Suchwort nur nach Namen, sonst liefen die Seiten voller Artikel ohne Preis bis zum Ende des Katalogs.
export function useCatalogSearch(
  query: string,
  category?: string,
  { enabled = true, pricedOnly = false }: { enabled?: boolean; pricedOnly?: boolean } = {},
) {
  const { priceData } = useAppState();
  const configured = supabase !== null;
  const server = configured && enabled;
  const local = useMemo(() => searchCatalog(catalogFor(priceData), query, category), [priceData, query, category]);
  const [remote, setRemote] = useState<SearchResult>();
  // „Erneut versuchen“ nach einem Fehler auf der ersten Seite: die Abfrage noch einmal starten.
  const [attempt, setAttempt] = useState(0);
  const loadNext = useRef<() => void>(() => undefined);

  useEffect(() => {
    if (!server) return;
    const controller = new AbortController();
    const identity = { query, category };
    const localPriced = new Set(local.filter(hasLivePrice).map((product) => product.id));
    let next: CatalogCursor | undefined;
    let busy = false;

    const fetchPage = async (cursor?: CatalogCursor) => {
      if (busy || controller.signal.aborted) return;
      busy = true;
      setRemote((previous) => ({
        ...identity, items: cursor ? previous?.items ?? [] : [],
        hasMore: Boolean(cursor), loading: true, error: false,
      }));
      const page = await loadCatalogPage(query, category, cursor, controller.signal).catch(() => null);
      busy = false;
      if (controller.signal.aborted) return;
      if (!page) {
        setRemote((previous) => ({
          ...identity, items: cursor ? previous?.items ?? [] : [],
          hasMore: Boolean(cursor), loading: false, error: true,
        }));
        return;
      }
      const useful = !pricedOnly || page.items.some((item) => hasAnyPrice(item) && !localPriced.has(item.id));
      next = useful ? page.next : undefined;
      rememberCatalogProducts(page.items);
      setRemote((previous) => ({
        ...identity, items: mergeCatalogItems(cursor ? previous?.items ?? [] : [], page.items),
        hasMore: Boolean(next), loading: false, error: false,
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
  }, [server, query, category, priceData, attempt, local, pricedOnly]);

  const result = server && remote && remote.query === query && remote.category === category ? remote : undefined;
  const merged = useMemo(() => pricedThenCatalog(local, result?.items ?? []), [result, local]);
  // Ohne Server alle lokalen Treffer; mit Server, aber ohne Abfrage nur die lokalen mit Preis.
  const items = configured ? result?.error && !result.items.length ? local : merged : local;
  return {
    items: pricedOnly ? withPriceOnly(items) : items,
    server,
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
