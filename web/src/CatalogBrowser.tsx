import { useEffect, useRef, useState } from "react";
import {
  catalogPackshot,
  loadCatalogCategories,
  loadCatalogPage,
  loadCatalogSubcategories,
  type CatalogArticle,
  type CatalogCategory,
  type CatalogPage,
  type CatalogSubcategory
} from "./articleCatalog";
import { categories as productCategories } from "./data";
import { CategoryIcon, categorySlug, categoryTint } from "./categoryIcons";
import { formatPackageSize } from "./format";
import { displayTitle } from "./productTitle";
import { AiBadge } from "./ui";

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
  onCompare
}: {
  query: string;
  available: boolean;
  comparable: ReadonlyMap<string, string>;
  onCompare: (productId: string) => void;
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
  const subcategory = article.subcategory && article.subcategory !== article.category ? article.subcategory : null;
  const [failedUrls, setFailedUrls] = useState<string[]>([]);
  const image = packshot ? [packshot.thumb, packshot.full].find(url => !failedUrls.includes(url)) : undefined;

  const slug = categorySlug(article.category);
  const title = displayTitle({ brand: article.brand_name, name: article.name, packageSize: article.package_size });
  const size = formatPackageSize(article.package_size);

  return (
    <article className="article-catalog-card">
      <div className="article-catalog-image">
        {image ? (
          <>
            <img src={image} alt="" width="68" height="76" loading="lazy" decoding="async" onError={() => setFailedUrls(urls => [...urls, image])} />
            {packshot?.ai ? <AiBadge /> : null}
          </>
        ) : (
          <span className="visual visual-icon" style={{ background: categoryTint(slug, { surface: true }) }}>
            <CategoryIcon slug={slug} size={30} />
          </span>
        )}
      </div>
      <div className="article-catalog-copy">
        <small>{categoryLabels.get(article.category) ?? article.category}{subcategory ? ` · ${subcategory}` : null}</small>
        <h3>{title}{size ? <span className="muted"> · {size}</span> : null}</h3>
        {image && packshot ? (
          <small className="photo-credit inline">
            {packshot.ai ? "KI-Bild nach Foto von " : "Foto: "}<a href={packshot.source} target="_blank" rel="noreferrer">{packshot.attribution}</a>{" · "}
            {packshot.licenseUrl ? <a href={packshot.licenseUrl} target="_blank" rel="noreferrer">{packshot.license}</a> : packshot.license}
          </small>
        ) : null}
        <div className="article-catalog-price-state">
          {productId ? <button className="button button-soft" type="button" onClick={() => onCompare(productId)}>Preise vergleichen</button>
            : article.hasObservedPrice === false ? "Kein Preis beobachtet"
              : article.hasObservedPrice ? "Preisbeobachtung vorhanden" : "Preisstatus derzeit nicht verfügbar"}
        </div>
      </div>
    </article>
  );
}
