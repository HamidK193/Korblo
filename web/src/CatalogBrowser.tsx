import { useLanguage } from "./locales/LanguageProvider";
import { useEffect, useRef, useState } from "react";
import {
  loadCatalogCategories,
  loadPricedCatalogPage,
  loadCatalogSubcategories,
  type CatalogCategory,
  type CatalogPage,
  type CatalogSubcategory
} from "./articleCatalog";
import { ArticleCard } from "./ArticleCard";
import type { BasicSummary } from "./basics";
import { categoryLabelFromId, productTypeLabel } from "./locales/catalogLabels";
import { catalogFamilyInfo, mergeFamilyDuplicates } from "./families";
import { appendArticles, pricedFirst, type LowestBasicOffer } from "./unpriced";

type CatalogResult = CatalogPage & {
  filter: string;
  loadingMore?: boolean;
  error?: boolean;
};
type SubcategoryOptions = { category: string; items: CatalogSubcategory[] };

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
  const { t } = useLanguage();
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
      loadPricedCatalogPage(term, category, subcategory, null, controller.signal).then(page => {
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
      const page = await loadPricedCatalogPage(term, category, subcategory, current.next, controller.signal);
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
          <h1 id="article-catalog-title" className="display-title">{t("search.catalog.title")}</h1>
          <p className="muted">{t("search.catalog.detail")}</p>
        </div>
        {available ? (
          <div className="article-catalog-filters">
            <label className="select-pill">
              {t("search.category")}
              <select value={category} onChange={event => chooseCategory(event.target.value)} disabled={!categories.length}>
                <option value="">{t("search.categories.all")}</option>
                {categories.map(item => (
                  <option key={item.category} value={item.category}>
                    {categoryLabelFromId(t, item.category)}
                  </option>
                ))}
              </select>
            </label>
            {subcategories.length ? (
              <label className="select-pill">
                {t("search.catalog.subcategory")}
                <select value={subcategory} onChange={event => setSubcategory(event.target.value)}>
                  <option value="">{t("search.catalog.subcategories")}</option>
                  {subcategories.map(item => (
                    <option key={item.subcategory} value={item.subcategory}>
                      {productTypeLabel(t, item.subcategory)}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
          </div>
        ) : null}
      </div>
      {!available ? <p>{t("search.catalog.offline")}</p> : (
        <>
          {categoriesFailed && !current?.error ? (
            <p role="status">{t("search.catalog.categories.failed")} <button className="button button-outline" type="button" onClick={() => setAttempt(value => value + 1)}>{t("common.retry")}</button></p>
          ) : null}
          <p className="article-catalog-status" role="status">
            {/* Die Zähler der Kategorien enthalten Artikel ohne Preis: deshalb nur die angezeigte Zahl. */}
            {current
              ? t(shownArticles.every(hasPrice) ? "search.catalog.count.priced" : "search.catalog.count", { count: number.format(shownArticles.length) })
              : t("search.more.loading")}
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
          {current?.error ? <p role="alert">{t("search.catalog.articles.failed")}</p> : null}
          {current && !current.error && !current.articles.length && !current.next ? (
            <p>{t("search.catalog.filtered")}</p>
          ) : null}
          {current?.next ? (
            <button type="button" className="button button-outline article-catalog-action" disabled={current.loadingMore} onClick={loadMore}>
              {current.loadingMore ? t("search.catalog.more.loading") : current.error ? t("search.catalog.more.retry") : t("search.catalog.more")}
            </button>
          ) : current?.error ? (
            <button type="button" className="button button-outline article-catalog-action" onClick={() => setAttempt(value => value + 1)}>{t("search.catalog.retry")}</button>
          ) : null}
        </>
      )}
    </section>
  );
}
