import { useEffect, useMemo, useRef, useState } from "react";
import { ArticleCard } from "./ArticleCard";
import { loadCatalogPage, type CatalogArticle, type CatalogCursor } from "./articleCatalog";
import type { BasicSummary } from "./basics";
import { catalogFamilyInfo, mergeFamilyDuplicates } from "./families";
import { appendArticles, unpricedCatalogExtras, type LowestBasicOffer } from "./unpriced";

type ExtrasState = { term: string; articles: CatalogArticle[]; next: CatalogCursor | null; loadingMore: boolean; error: boolean };

const noop = () => undefined;

// Bei einer Suche unter „Preise vergleichen“: passende Katalogartikel ohne Preis (catalog_page), die
// nicht schon oben stehen. Ohne Suchbegriff bleibt der Abschnitt weg, damit die Übersicht nicht mit
// Tausenden Artikeln ohne Preis vollläuft.
export function CatalogExtras({ term, shown, basics, lowestOffers, onOpenBasic }: {
  term: string;
  shown: readonly { id: string; articleId?: string }[];
  basics: readonly BasicSummary[];
  lowestOffers: Readonly<Record<string, LowestBasicOffer>>;
  onOpenBasic: (basicId: string) => void;
}) {
  const [state, setState] = useState<ExtrasState>();
  const request = useRef<AbortController | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    request.current = controller;
    const timeout = window.setTimeout(() => {
      loadCatalogPage(term, "", "", null, controller.signal).then(page => {
        if (!controller.signal.aborted) setState({ term, articles: page.articles, next: page.next, loadingMore: false, error: false });
      }).catch(() => {
        if (!controller.signal.aborted) setState({ term, articles: [], next: null, loadingMore: false, error: true });
      });
    }, 300);
    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [term]);

  const current = state?.term === term ? state : undefined;
  // Erst Dubletten zusammenführen: Hat eine Dublette einen Preis, steht das Produkt schon oben.
  const extras = useMemo(() => current
    ? unpricedCatalogExtras(mergeFamilyDuplicates(current.articles, article => catalogFamilyInfo(article, article.hasObservedPrice === true)), shown)
    : [], [current, shown]);

  async function loadMore() {
    const controller = request.current;
    if (!controller || controller.signal.aborted || !current?.next || current.loadingMore) return;
    setState({ ...current, loadingMore: true, error: false });
    try {
      const page = await loadCatalogPage(term, "", "", current.next, controller.signal);
      if (!controller.signal.aborted) setState({ ...current, articles: appendArticles(current.articles, page.articles), next: page.next, loadingMore: false });
    } catch {
      if (!controller.signal.aborted) setState({ ...current, loadingMore: false, error: true });
    }
  }

  // Erst zeigen, wenn es etwas zu zeigen gibt (kein Flackern beim Tippen).
  if (!current || (!extras.length && !current.next)) return null;
  return (
    <section className="catalog-extras" aria-labelledby="catalog-extras-title">
      <h2 id="catalog-extras-title" className="catalog-extras-title">Im Katalog, noch ohne Preis</h2>
      <p className="muted catalog-extras-note">Für diese Artikel liegt noch keine Preisbeobachtung vor. Du kannst einen Preis melden.</p>
      {extras.length ? (
        <div className="article-catalog-grid">
          {extras.map(article => (
            <ArticleCard key={article.article_id} article={article} basics={basics} lowestOffers={lowestOffers} onCompare={noop} onOpenBasic={onOpenBasic} />
          ))}
        </div>
      ) : null}
      {current.error ? <p role="alert">Weitere Katalogartikel konnten nicht geladen werden.</p> : null}
      {current.next ? (
        <button type="button" className="button button-outline article-catalog-action" disabled={current.loadingMore} onClick={loadMore}>
          {current.loadingMore ? "Weitere Artikel werden geladen …" : extras.length ? "Weitere Katalogartikel" : "Im Katalog weitersuchen"}
        </button>
      ) : null}
    </section>
  );
}
