import { useEffect, useRef, useState } from "react";
import {
  loadCatalogCategories,
  loadCatalogPage,
  loadCatalogSubcategories,
  type CatalogCategory,
  type CatalogPage,
  type CatalogSubcategory
} from "./articleCatalog";
import { ArticleCard } from "./ArticleCard";
import type { BasicSummary } from "./basics";
import { categories as productCategories } from "./data";
import { catalogFamilyInfo, mergeFamilyDuplicates } from "./families";
import { appendArticles, pricedFirst, type LowestBasicOffer } from "./unpriced";

type CatalogResult = CatalogPage & {
  filter: string;
  loadingMore?: boolean;
  error?: boolean;
};
type SubcategoryOptions = { category: string; items: CatalogSubcategory[] };

const categoryLabels = new Map(productCategories.map(({ id, label }) => [id, label]));
const number = new Intl.NumberFormat("de-DE");

export function CatalogBrowser({
  query,
  available,
  comparable,
  basics,
  lowestOffers,
  onCompare,
  onOpenBasic
}: {
  query: string;
  available: boolean;
  comparable: ReadonlyMap<string, string>;
  basics: readonly BasicSummary[];
  lowestOffers: Readonly<Record<string, LowestBasicOffer>>;
  onCompare: (productId: string) => void;
  onOpenBasic: (basicId: string) => void;
}) {
  const [category, setCategory] = useState("");
  const [subcategory, setSubcategory] = useState("");
  const [categories, setCategories] = useState<CatalogCategory[]>([]);
  const [subcategoryOptions, setSubcategoryOptions] = useState<SubcategoryOptions>();
  const [categoriesFailed, setCategoriesFailed] = useState(false);
  const [result, setResult] = useState<CatalogResult>();
  const [attempt, setAttempt] = useState(0);
  const request = useRef<AbortController | null>(null);
  const loadingMore = useRef(false);
  const term = query.trim();
  const filter = JSON.stringify([term, category, subcategory, attempt]);
  const current = result?.filter === filter ? result : undefined;
  // Dubletten (gleiches Produkt, gleiche Größe, anderer Barcode) als eine Karte; danach erst die mit Preis.
  const hasPrice = (article: CatalogPage["articles"][number]) => comparable.has(article.article_id) || article.hasObservedPrice === true;
  const shownArticles = current
    ? pricedFirst(mergeFamilyDuplicates(current.articles, article => catalogFamilyInfo(article, hasPrice(article))), hasPrice)
    : [];
  const subcategories = subcategoryOptions && subcategoryOptions.category === category ? subcategoryOptions.items : [];
  // Gesamtzahl ohne Suchbegriff aus den schon geladenen Zählern der Kategorien („32 von 2.017“);
  // mit Suchbegriff kennt nur der Server die Treffermenge.
  const total = term
    ? undefined
    : subcategory
      ? subcategories.find(item => item.subcategory === subcategory)?.article_count
      : category
        ? categories.find(item => item.category === category)?.article_count
        : categories.reduce((sum, item) => sum + item.article_count, 0) || undefined;

  useEffect(() => {
    if (!available) return;
    const controller = new AbortController();
    loadCatalogCategories(controller.signal).then(data => {
      if (controller.signal.aborted) return;
      setCategories(data);
      setCategoriesFailed(false);
    }).catch(() => {
      if (!controller.signal.aborted) setCategoriesFailed(true);
    });
    return () => controller.abort();
  }, [available, attempt]);

  useEffect(() => {
    if (!available || !category) return;
    const controller = new AbortController();
    // Liefert ohne Unterkategorie-Ansicht (Migration fehlt) still eine leere Liste.
    loadCatalogSubcategories(category, controller.signal).then(items => {
      if (!controller.signal.aborted) setSubcategoryOptions({ category, items });
    });
    return () => controller.abort();
  }, [available, attempt, category]);

  useEffect(() => {
    if (!available) return;
    const controller = new AbortController();
    request.current = controller;
    loadingMore.current = false;
    const timeout = window.setTimeout(() => {
      loadCatalogPage(term, category, subcategory, null, controller.signal).then(page => {
        if (!controller.signal.aborted) setResult({ ...page, filter });
      }).catch(() => {
        if (!controller.signal.aborted) setResult({ filter, articles: [], next: null, error: true });
      });
    }, term ? 250 : 0);

    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [available, category, subcategory, filter, term]);

  function chooseCategory(value: string) {
    setCategory(value);
    setSubcategory("");
  }

  async function loadMore() {
    const controller = request.current;
    if (!controller || controller.signal.aborted || !current?.next || loadingMore.current) return;
    loadingMore.current = true;
    setResult({ ...current, loadingMore: true, error: false });
    try {
      const page = await loadCatalogPage(term, category, subcategory, current.next, controller.signal);
      if (controller.signal.aborted) return;
      setResult({ ...page, filter, articles: appendArticles(current.articles, page.articles) });
    } catch {
      if (!controller.signal.aborted) setResult({ ...current, error: true, loadingMore: false });
    } finally {
      if (!controller.signal.aborted) loadingMore.current = false;
    }
  }

  return (
    <section className="article-catalog" aria-labelledby="article-catalog-title">
      <div className="article-catalog-header">
        <div>
          <h1 id="article-catalog-title" className="display-title">Artikelkatalog</h1>
          <p className="muted">Alle Artikel, auch ohne Preisbeobachtung in deiner Nähe</p>
        </div>
        {available ? (
          <div className="article-catalog-filters">
            <label className="select-pill">
              Kategorie
              <select value={category} onChange={event => chooseCategory(event.target.value)} disabled={!categories.length}>
                <option value="">Alle Kategorien</option>
                {categories.map(item => (
                  <option key={item.category} value={item.category}>
                    {categoryLabels.get(item.category) ?? item.category} ({number.format(item.article_count)})
                  </option>
                ))}
              </select>
            </label>
            {subcategories.length ? (
              <label className="select-pill">
                Unterkategorie
                <select value={subcategory} onChange={event => setSubcategory(event.target.value)}>
                  <option value="">Alle Unterkategorien</option>
                  {subcategories.map(item => (
                    <option key={item.subcategory} value={item.subcategory}>
                      {item.subcategory} ({number.format(item.article_count)})
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
          </div>
        ) : null}
      </div>
      {!available ? <p>Der vollständige Artikelkatalog ist in der Online-Ansicht verfügbar.</p> : (
        <>
          {categoriesFailed && !current?.error ? (
            <p role="status">Die Kategorien konnten nicht geladen werden. <button className="button button-outline" type="button" onClick={() => setAttempt(value => value + 1)}>Erneut versuchen</button></p>
          ) : null}
          <p className="article-catalog-status" role="status">
            {current
              ? current.next && total && total > shownArticles.length
                ? `${number.format(shownArticles.length)} von ${number.format(total)} Artikeln`
                : `${number.format(shownArticles.length)} Artikel angezeigt`
              : "Artikel werden geladen …"}
          </p>
          {shownArticles.length ? (
            <div className="article-catalog-grid">
              {/* Je geladener Menge erst die Artikel mit Preis, dann die ohne (alphabetisch wie vom Server). */}
              {shownArticles.map(article => (
                <ArticleCard
                  key={article.article_id}
                  article={article}
                  productId={comparable.get(article.article_id)}
                  basics={basics}
                  lowestOffers={lowestOffers}
                  onCompare={onCompare}
                  onOpenBasic={onOpenBasic}
                />
              ))}
            </div>
          ) : null}
          {current?.error ? <p role="alert">Die Artikel konnten nicht geladen werden.</p> : null}
          {current && !current.error && !current.articles.length ? (
            <p>Keine passenden Artikel. Ändere die Kategorie oder den Suchbegriff.</p>
          ) : null}
          {current?.next ? (
            <button type="button" className="button button-outline article-catalog-action" disabled={current.loadingMore} onClick={loadMore}>
              {current.loadingMore ? "Weitere Artikel werden geladen …" : current.error ? "Weitere Artikel erneut laden" : "Weitere Artikel"}
            </button>
          ) : current?.error ? (
            <button type="button" className="button button-outline article-catalog-action" onClick={() => setAttempt(value => value + 1)}>Artikel erneut laden</button>
          ) : null}
        </>
      )}
    </section>
  );
}
