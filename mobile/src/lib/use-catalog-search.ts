import { useEffect, useMemo, useRef, useState } from 'react';
import { catalogProducts, rememberCatalogProducts, type Product } from '@/data/products';
import { loadCatalogPage, mergeCatalogItems, searchCatalog, type CatalogCursor } from '@/lib/catalog';
import { mergeFamilyDuplicates, productFamilyInfo } from '@/lib/families';
import { supabase } from '@/lib/supabase';
import { useAppState } from '@/state/app-state';

type SearchResult = {
  query: string;
  category?: string;
  items: Product[];
  hasMore: boolean;
  loading: boolean;
  error: boolean;
};

export function useCatalogSearch(query: string, category?: string) {
  const { priceData } = useAppState();
  const server = supabase !== null;
  const local = useMemo(() => {
    return searchCatalog(catalogProducts, query, category);
    // The provider refreshes the catalog before updating priceData.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, category, priceData]);
  const [remote, setRemote] = useState<SearchResult>();
  const loadNext = useRef<() => void>(() => undefined);

  useEffect(() => {
    if (!server) return;
    const controller = new AbortController();
    const identity = { query, category };
    let next: CatalogCursor | undefined;
    let busy = false;

    async function fetchPage(cursor?: CatalogCursor) {
      if (busy || controller.signal.aborted) return;
      busy = true;
      setRemote((previous) => ({
        ...identity, items: cursor ? previous?.items ?? [] : [],
        hasMore: Boolean(cursor), loading: true, error: false,
      }));
      try {
        const page = await loadCatalogPage(query, category, cursor, controller.signal);
        if (controller.signal.aborted) return;
        next = page.next;
        rememberCatalogProducts(page.items);
        setRemote((previous) => ({
          ...identity, items: mergeCatalogItems(cursor ? previous?.items ?? [] : [], page.items),
          hasMore: Boolean(next), loading: false, error: false,
        }));
      } catch {
        if (controller.signal.aborted) return;
        setRemote((previous) => ({
          ...identity, items: cursor ? previous?.items ?? [] : [],
          hasMore: Boolean(cursor), loading: false, error: true,
        }));
      } finally {
        busy = false;
      }
    }

    loadNext.current = () => {
      if (next) void fetchPage(next);
    };
    const timer = setTimeout(() => void fetchPage(), 150);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [server, query, category, priceData]);

  const result = remote && remote.query === query && remote.category === category ? remote : undefined;
  // Dubletten (gleiches Produkt, gleiche Größe, anderer Barcode) als eine Zeile, an der Stelle des ersten Treffers.
  const merged = useMemo(() => result ? mergeFamilyDuplicates(result.items, productFamilyInfo) : [], [result]);
  return {
    items: server ? result?.error && !result.items.length ? local : merged : local,
    server,
    loading: server && (!result || result.loading),
    error: result?.error ?? false,
    hasMore: result?.hasMore ?? false,
    loadMore: () => { if (result?.hasMore) loadNext.current(); },
  };
}
