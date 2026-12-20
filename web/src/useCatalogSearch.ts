import { useEffect, useRef, useState } from "react";
import { loadPricedCatalogPage, type CatalogCursor } from "./articleCatalog";
import { articleProduct } from "./cloudLists";
import type { GroceryProduct } from "./data";
import { loadCatalogProductPrices } from "./supabase";

type SearchPage = { products: GroceryProduct[]; next: CatalogCursor | null };
type SearchResult = SearchPage & { key: string; loadingMore?: boolean; pageFailed?: boolean; failed?: boolean };

async function fetchPage(term: string, category: string, cursor: CatalogCursor | null, signal: AbortSignal): Promise<SearchPage> {
  const { articles, next } = await loadPricedCatalogPage(term, category, "", cursor, signal);
  const products = articles.map((article) => ({
    ...articleProduct(article),
    gtin: article.gtin ?? undefined,
    productType: article.subcategory ?? undefined,
    searchKind: article.search_kind
  }));
  return { products: await loadCatalogProductPrices(products, signal), next };
}

export function useCatalogSearch(term: string, category: string, enabled: boolean) {
  const [result, setResult] = useState<SearchResult>();
  const [attempt, setAttempt] = useState(0);
  const request = useRef<AbortController | null>(null);
  const morePending = useRef(false);
  const key = JSON.stringify([term, category, enabled, attempt]);
  const current = result?.key === key ? result : undefined;

  useEffect(() => {
    if (!enabled || !term) return;
    const controller = new AbortController();
    request.current = controller;
    morePending.current = false;
    const timeout = window.setTimeout(async () => {
      try {
        const page = await fetchPage(term, category, null, controller.signal);
        if (!controller.signal.aborted) setResult({ ...page, key });
      } catch {
        if (!controller.signal.aborted) setResult({ products: [], next: null, key, failed: true });
      }
    }, 250);
    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [term, category, enabled, key]);

  async function loadMore() {
    const controller = request.current;
    if (!controller || controller.signal.aborted || !current?.next || morePending.current) return;
    morePending.current = true;
    setResult({ ...current, loadingMore: true, pageFailed: false });
    try {
      const page = await fetchPage(term, category, current.next, controller.signal);
      if (controller.signal.aborted) return;
      const seen = new Set(current.products.map((product) => product.id));
      setResult({ ...page, key, products: [...current.products, ...page.products.filter((product) => !seen.has(product.id))] });
    } catch {
      if (!controller.signal.aborted) setResult({ ...current, loadingMore: false, pageFailed: true });
    } finally {
      if (!controller.signal.aborted) morePending.current = false;
    }
  }

  return {
    result: enabled && !current?.failed ? current : undefined,
    loading: enabled && !current,
    failed: Boolean(current?.failed),
    retry: () => setAttempt((previous) => previous + 1),
    loadMore
  };
}
