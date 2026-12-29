import { useEffect, useRef, useState } from "react";
import { loadCatalogPage, type CatalogCursor } from "./articleCatalog";
import { articleProduct } from "./cloudLists";
import type { GroceryProduct } from "./data";
import { articleWebId } from "./listIds";
import { loadCatalogProductPrices } from "./supabase";

type SearchPage = { products: GroceryProduct[]; withoutPrices: ReadonlySet<string>; next: CatalogCursor | null };
type SearchResult = SearchPage & { key: string; loadingMore?: boolean; pageFailed?: boolean; failed?: boolean };

async function fetchPage(term: string, category: string, onlyPriced: boolean, cursor: CatalogCursor | null, signal: AbortSignal): Promise<SearchPage> {
  const { articles, next } = await loadCatalogPage(term, category, "", cursor, signal, undefined, onlyPriced);
  const products = articles.map(articleProduct);
  const withoutPrices = new Set(articles.filter(article => article.hasObservedPrice === false)
    .map(article => articleWebId(article.article_id)));
  const withPrices = await loadCatalogProductPrices(products.filter(product => !withoutPrices.has(product.id)), signal);
  const loaded = new Map(withPrices.map(product => [product.id, product]));
  return { products: products.map(product => loaded.get(product.id) ?? product), withoutPrices, next };
}

export function useCatalogSearch(term: string, category: string, enabled: boolean, onlyPriced: boolean) {
  const [result, setResult] = useState<SearchResult>();
  const [attempt, setAttempt] = useState(0);
  const request = useRef<AbortController | null>(null);
  const morePending = useRef(false);
  const key = JSON.stringify([term, category, enabled, onlyPriced, attempt]);
  const current = result?.key === key ? result : undefined;

  useEffect(() => {
    if (!enabled || !term) return;
    const controller = new AbortController();
    request.current = controller;
    morePending.current = false;
    const timeout = window.setTimeout(async () => {
      try {
        const page = await fetchPage(term, category, onlyPriced, null, controller.signal);
        if (!controller.signal.aborted) setResult({ ...page, key });
      } catch {
        if (!controller.signal.aborted) setResult({ products: [], withoutPrices: new Set(), next: null, key, failed: true });
      }
    }, 250);
    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [term, category, enabled, onlyPriced, key]);

  async function loadMore() {
    const controller = request.current;
    if (!controller || controller.signal.aborted || !current?.next || morePending.current) return;
    morePending.current = true;
    setResult({ ...current, loadingMore: true, pageFailed: false });
    try {
      const page = await fetchPage(term, category, onlyPriced, current.next, controller.signal);
      if (controller.signal.aborted) return;
      const seen = new Set(current.products.map((product) => product.id));
      setResult({
        ...page, key,
        products: [...current.products, ...page.products.filter(product => !seen.has(product.id))],
        withoutPrices: new Set([...current.withoutPrices, ...Array.from(page.withoutPrices).filter(id => !seen.has(id))])
      });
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
