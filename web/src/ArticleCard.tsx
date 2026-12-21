import { useLanguage } from "./locales/LanguageProvider";
import { categoryLabelFromId, localizedPackage, productTypeLabel } from "./locales/catalogLabels";
import { useState } from "react";
import { Flag } from "lucide-react";
import { catalogPackshot, type CatalogArticle } from "./articleCatalog";
import type { BasicSummary } from "./basics";
import { FeedbackDialog } from "./FeedbackDialog";
import { NBSP } from "./format";
import { displayTitle } from "./productTitle";
import { ObservedDate, ProductTile } from "./ui";
import { comparableBasic, type LowestBasicOffer } from "./unpriced";

// Katalogartikel als Karte (Artikelkatalog und „Im Katalog, noch ohne Preis“ bei „Preise vergleichen“).
export function ArticleCard({
  article,
  productId,
  basics,
  lowestOffers,
  onCompare,
  onOpenBasic
}: {
  article: CatalogArticle;
  productId?: string;
  basics: readonly BasicSummary[];
  lowestOffers: Readonly<Record<string, LowestBasicOffer>>;
  onCompare: (productId: string) => void;
  onOpenBasic: (basicId: string) => void;
}) {
  const { t } = useLanguage();
  const packshot = catalogPackshot(article);
  const subcategory = article.subcategory && article.subcategory !== article.category ? article.subcategory : null;
  const [failedUrls, setFailedUrls] = useState<string[]>([]);
  const image = packshot ? [packshot.thumb, packshot.full].find(url => !failedUrls.includes(url)) : undefined;

  const title = displayTitle({ brand: article.brand_name, name: article.name, packageSize: article.package_size });
  const size = localizedPackage(t, article.package_size);

  return (
    <article className="article-catalog-card">
      <div className="article-catalog-image">
        {image ? (
          <img src={image} alt={packshot?.ai ? t("item.aiImage") : ""} width="68" height="76" loading="lazy" decoding="async" onError={() => setFailedUrls(urls => [...urls, image])} />
        ) : (
          <ProductTile product={{ category: article.category, name: article.name, brand: article.brand_name, packageSize: article.package_size }} size="mini" />
        )}
      </div>
      <div className="article-catalog-copy">
        <small>{categoryLabelFromId(t, article.category)}{subcategory ? ` · ${productTypeLabel(t, subcategory)}` : null}</small>
        <h3>{title}{size ? <span className="muted">{NBSP}· {size}</span> : null}</h3>
        {productId ? (
          <div className="article-catalog-price-state">
            <button className="button button-soft" type="button" onClick={() => onCompare(productId)}>{t("search.catalog.compare")}</button>
          </div>
        ) : article.hasObservedPrice === false ? (
          <UnpricedInfo article={article} title={[title, size].filter(Boolean).join(" ")} basics={basics} lowestOffers={lowestOffers} onOpenBasic={onOpenBasic} />
        ) : (
          <div className="article-catalog-price-state">
            {t(article.hasObservedPrice ? "search.catalog.price.known" : "search.catalog.price.unknown")}
          </div>
        )}
      </div>
    </article>
  );
}

// „Noch kein Preis“, darunter der günstigste vergleichbare Basics-Preis mit dem Datum seiner Beobachtung
// (öffnet den Typ) und „Preis melden“.
// Die Website hat kein eigenes Preismelde-Formular; gemeldet wird über den Korrektur-Dialog (Art „Preis“).
function UnpricedInfo({ article, title, basics, lowestOffers, onOpenBasic }: {
  article: CatalogArticle;
  title: string;
  basics: readonly BasicSummary[];
  lowestOffers: Readonly<Record<string, LowestBasicOffer>>;
  onOpenBasic: (basicId: string) => void;
}) {
  const { t } = useLanguage();
  const [reporting, setReporting] = useState(false);
  const comparable = comparableBasic(article.basic_type, basics, lowestOffers);
  return (
    <div className="unpriced-info">
      <span className="unpriced-label">{t("item.price.empty")}</span>
      {comparable ? (
        <span className="unpriced-compare-line">
          <button className="link-button unpriced-compare" type="button" aria-haspopup="dialog" onClick={() => onOpenBasic(comparable.basicId)}>
            {comparable.text}
          </button>
          <ObservedDate value={comparable.observedAt} />
        </span>
      ) : null}
      <button className="button button-soft unpriced-report" type="button" aria-haspopup="dialog" onClick={() => setReporting(true)}>
        <Flag size={15} aria-hidden="true" /> {t("profile.report")}
      </button>
      {reporting ? (
        <FeedbackDialog
          context={{ productRef: article.article_id, productName: title, articleId: article.article_id, gtin: article.gtin ?? undefined }}
          initialKind="price"
          title={t("profile.report")}
          intro="Du hast den Preis im Markt gesehen? Trag ihn ein und schreib in die Nachricht, in welchem Markt und wann. Ein Foto vom Preisschild hilft beim Prüfen."
          onClose={() => setReporting(false)}
        />
      ) : null}
    </div>
  );
}
