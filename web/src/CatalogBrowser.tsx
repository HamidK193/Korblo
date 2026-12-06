import { useEffect, useRef, useState } from "react";
import { Package } from "lucide-react";
import {
  catalogPackshot,
  loadCatalogCategories,
  loadCatalogPage,
  type CatalogArticle,
  type CatalogCategory,
  type CatalogPage
} from "./articleCatalog";
import { categories as productCategories } from "./data";

type CatalogResult = CatalogPage & {
  filter: string;
  loadingMore?: boolean;
  error?: boolean;
};

const categoryLabels = new Map(productCategories.map(({ id, label }) => [id, label]));
const number = new Intl.NumberFormat("de-DE");

export function CatalogBrowser({
  query,
  available,
  comparable,
  onCompare
}: {
  query: string;
  available: boolean;
  comparable: ReadonlyMap<string, string>;
  onCompare: (productId: string) => void;
}) {
  const [category, setCategory] = useState("");
  const [categories, setCategories] = useState<CatalogCategory[]>([]);
  const [categoriesFailed, setCategoriesFailed] = useState(false);
  const [result, setResult] = useState<CatalogResult>();
  const [attempt, setAttempt] = useState(0);
  const request = useRef<AbortController | null>(null);
  const loadingMore = useRef(false);
  const term = query.trim();
  const filter = JSON.stringify([term, category, attempt]);
  const current = result?.filter === filter ? result : undefined;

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
    if (!available) return;
    const controller = new AbortController();
    request.current = controller;
    loadingMore.current = false;
    const timeout = window.setTimeout(() => {
      loadCatalogPage(term, category, null, controller.signal).then(page => {
        if (!controller.signal.aborted) setResult({ ...page, filter });
      }).catch(() => {
        if (!controller.signal.aborted) setResult({ filter, articles: [], next: null, error: true });
      });
    }, term ? 250 : 0);

    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [available, category, filter, term]);

  async function loadMore() {
    const controller = request.current;
    if (!controller || controller.signal.aborted || !current?.next || loadingMore.current) return;
    loadingMore.current = true;
    setResult({ ...current, loadingMore: true, error: false });
    try {
      const page = await loadCatalogPage(term, category, current.next, controller.signal);
      if (controller.signal.aborted) return;
      const seen = new Set(current.articles.map(article => article.article_id));
      setResult({
        ...page,
        filter,
        articles: [...current.articles, ...page.articles.filter(article => !seen.has(article.article_id))]
      });
    } catch {
      if (!controller.signal.aborted) setResult({ ...current, error: true, loadingMore: false });
    } finally {
      if (!controller.signal.aborted) loadingMore.current = false;
    }
  }

  return (
    <section className="article-catalog" aria-labelledby="article-catalog-title">
      <div className="article-catalog-header">
        <h2 id="article-catalog-title">Alle Artikel</h2>
        {available ? (
          <label className="top-select">
            Kategorie
            <select value={category} onChange={event => setCategory(event.target.value)} disabled={!categories.length}>
              <option value="">Alle Kategorien</option>
              {categories.map(item => (
                <option key={item.category} value={item.category}>
                  {categoryLabels.get(item.category) ?? item.category} ({number.format(item.article_count)})
                </option>
              ))}
            </select>
          </label>
        ) : null}
      </div>
      {!available ? <p>Der vollständige Artikelkatalog ist in der Online-Ansicht verfügbar.</p> : (
        <>
          {categoriesFailed && !current?.error ? (
            <p role="status">Die Kategorien konnten nicht geladen werden. <button type="button" onClick={() => setAttempt(value => value + 1)}>Erneut versuchen</button></p>
          ) : null}
          <p className="article-catalog-status" role="status">
            {current ? number.format(current.articles.length) + " Artikel angezeigt" : "Artikel werden geladen …"}
          </p>
          {current?.articles.length ? (
            <div className="article-catalog-grid">
              {current.articles.map(article => (
                <ArticleCard key={article.article_id} article={article} productId={comparable.get(article.article_id)} onCompare={onCompare} />
              ))}
            </div>
          ) : null}
          {current?.error ? <p role="alert">Die Artikel konnten nicht geladen werden.</p> : null}
          {current && !current.error && !current.articles.length ? (
            <p>Keine passenden Artikel. Ändere die Kategorie oder den Suchbegriff.</p>
          ) : null}
          {current?.next ? (
            <button type="button" className="article-catalog-action" disabled={current.loadingMore} onClick={loadMore}>
              {current.loadingMore ? "Weitere Artikel werden geladen …" : current.error ? "Weitere Artikel erneut laden" : "Weitere Artikel"}
            </button>
          ) : current?.error ? (
            <button type="button" className="article-catalog-action" onClick={() => setAttempt(value => value + 1)}>Artikel erneut laden</button>
          ) : null}
        </>
      )}
    </section>
  );
}

function ArticleCard({
  article,
  productId,
  onCompare
}: {
  article: CatalogArticle;
  productId?: string;
  onCompare: (productId: string) => void;
}) {
  const packshot = catalogPackshot(article);
  const [failedUrls, setFailedUrls] = useState<string[]>([]);
  const image = packshot ? [packshot.thumb, packshot.full].find(url => !failedUrls.includes(url)) : undefined;

  return (
    <article className="article-catalog-card">
      <div className="article-catalog-image">
        {image ? (
          <img src={image} alt="" width="68" height="76" loading="lazy" decoding="async" onError={() => setFailedUrls(urls => [...urls, image])} />
        ) : <Package size={28} aria-hidden="true" />}
      </div>
      <div className="article-catalog-copy">
        <small>{categoryLabels.get(article.category) ?? article.category}</small>
        <h3>{article.name}</h3>
        {article.brand_name || article.package_size ? <small>{[article.brand_name, article.package_size].filter(Boolean).join(" · ")}</small> : null}
        {image && packshot ? (
          <small className="image-credit">
            Foto: <a href={packshot.source} target="_blank" rel="noreferrer">{packshot.attribution}</a>{" · "}
            {packshot.licenseUrl ? <a href={packshot.licenseUrl} target="_blank" rel="noreferrer">{packshot.license}</a> : packshot.license}
          </small>
        ) : <small>Kein Packungsfoto</small>}
        <div className="article-catalog-price-state">
          {productId ? <button type="button" onClick={() => onCompare(productId)}>Preise vergleichen</button>
            : article.hasObservedPrice === false ? "Kein Preis beobachtet"
              : article.hasObservedPrice ? "Preisbeobachtung vorhanden" : "Preisstatus derzeit nicht verfügbar"}
        </div>
      </div>
    </article>
  );
}
