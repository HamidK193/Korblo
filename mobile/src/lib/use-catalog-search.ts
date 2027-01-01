import { useEffect, useMemo, useRef, useState } from 'react';
import { catalogProducts, rememberCatalogProducts, type Product } from '@/data/products';
import { loadCatalogPage, mergeCatalogItems, searchCatalog, type CatalogCursor } from '@/lib/catalog';
import { mergeFamilyDuplicates, productFamilyInfo } from '@/lib/families';
import { supabase } from '@/lib/supabase';
import { withPriceOnly } from '@/lib/unpriced';
import { useAppState } from '@/state/app-state';

type SearchIdentity = {
  query: string;
  category?: string;
  pricedOnly: boolean;
  fallbackToUnpriced: boolean;
};

type SearchResult = SearchIdentity & {
  includesUnpriced: boolean;
  items: Product[];
  hasMore: boolean;
  received: boolean;
  loading: boolean;
  error: boolean;
};

function matchesSearch(result: SearchResult | undefined, identity: SearchIdentity): result is SearchResult {
  if (!result || result.query !== identity.query || result.category !== identity.category
    || result.pricedOnly !== identity.pricedOnly) return false;
  // Ein neuer Preisfilter kann vorhandene Preistreffer sofort weiterverwenden.
  return result.fallbackToUnpriced === identity.fallbackToUnpriced
    || (result.received && !result.includesUnpriced && result.items.length > 0);
}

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
// `pricedOnly` beginnt mit Artikeln mit Preis. Nur die Textsuche darf bei einer leeren Preisseite
// mit `fallbackToUnpriced` auch Artikel ohne Preis laden. Kategorieseiten bleiben bei Preisen,
// die Zuordnung beim Kassenbon sucht wie bisher direkt den ganzen Katalog.
export function useCatalogSearch(
  query: string,
  category?: string,
  { enabled = true, pricedOnly = false, preferServerOrder = false, fallbackToUnpriced = false }: {
    enabled?: boolean; pricedOnly?: boolean; preferServerOrder?: boolean; fallbackToUnpriced?: boolean;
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
    const identity = { query, category, pricedOnly, fallbackToUnpriced };
    const matches = (previous?: SearchResult) => matchesSearch(previous, identity);
    let next: CatalogCursor | undefined;
    let busy = false;
    let requestPriced = pricedOnly;

    const requestPage = (cursor: CatalogCursor | undefined) =>
      loadCatalogPage(query, category, cursor, controller.signal, { onlyPriced: requestPriced }).catch(() => null);

    const fetchPage = async (cursor?: CatalogCursor) => {
      if (busy || controller.signal.aborted) return;
      busy = true;
      setRemote((previous) => ({
        ...identity, items: matches(previous) ? previous.items : [],
        includesUnpriced: matches(previous) ? previous.includesUnpriced : !pricedOnly,
        hasMore: Boolean(cursor), received: matches(previous) && previous.received, loading: true, error: false,
      }));
      let page = await requestPage(cursor);
      if (!controller.signal.aborted && fallbackToUnpriced && requestPriced && !cursor && page && !page.next && !page.items.length) {
        requestPriced = false;
        page = await requestPage(undefined);
      }
      busy = false;
      if (controller.signal.aborted) return;
      if (!page) {
        setRemote((previous) => ({
          ...identity, items: matches(previous) ? previous.items : [],
          includesUnpriced: matches(previous) ? previous.includesUnpriced : !pricedOnly,
          hasMore: Boolean(cursor), received: matches(previous) && previous.received, loading: false, error: true,
        }));
        return;
      }
      const { items, next: nextCursor } = page;
      next = nextCursor;
      rememberCatalogProducts(items);
      setRemote((previous) => ({
        ...identity, items: mergeCatalogItems(cursor && matches(previous) ? previous.items : [], items),
        includesUnpriced: !requestPriced,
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
  }, [server, query, category, loadedAt, attempt, pricedOnly, fallbackToUnpriced]);

  const result = server && matchesSearch(remote, { query, category, pricedOnly, fallbackToUnpriced }) ? remote : undefined;
  const includesUnpriced = !pricedOnly || result?.includesUnpriced === true;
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
    items: includesUnpriced ? items : withPriceOnly(items),
    includesUnpriced,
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
