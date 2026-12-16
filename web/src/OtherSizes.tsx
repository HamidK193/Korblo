import { useEffect, useState } from "react";
import { loadFamilySizes, type SizeOption } from "./families";
import { formatUnitPrice } from "./format";
import { ObservedDate, PriceText } from "./ui";
import { NO_PRICE_LABEL } from "./unpriced";

// „Andere Größen“ im Produktblatt: dieselbe Familie (family_key) in anderen Packungen, nach Grundpreis.
// Öffnen geht nur bei Artikeln, die die Website als Produkt mit Preisen kennt (productForArticle).
export function OtherSizes({ articleId, productForArticle, onOpenProduct }: {
  articleId: string;
  productForArticle: (articleId: string) => string | undefined;
  onOpenProduct: (productId: string) => void;
}) {
  const [sizes, setSizes] = useState<SizeOption[]>([]);

  useEffect(() => {
    const controller = new AbortController();
    // Fehler still: der Abschnitt ist eine Ergänzung und bleibt dann einfach weg.
    loadFamilySizes(articleId, controller.signal)
      .then(items => { if (!controller.signal.aborted) setSizes(items); })
      .catch(() => undefined);
    return () => controller.abort();
  }, [articleId]);

  if (!sizes.length) return null;
  return (
    <>
      <h3 className="detail-heading">Andere Größen</h3>
      <ol className="price-list">
        {sizes.map(size => {
          const productId = productForArticle(size.articleId);
          const content = (
            <>
              <span className="size-row-copy">
                <strong>{size.size}</strong>
                {size.unitPrice && size.unit ? <span>{formatUnitPrice(size.unitPrice, size.unit)}</span> : null}
              </span>
              <span className="price-list-price">
                {size.price !== undefined ? (
                  <>
                    <PriceText price={size.price} size="md" tone="ink" />
                    {size.observedAt ? <ObservedDate value={size.observedAt} /> : null}
                  </>
                ) : <span className="muted">{NO_PRICE_LABEL}</span>}
              </span>
            </>
          );
          return (
            <li key={size.articleId}>
              {productId ? (
                <button className="size-row" type="button" onClick={() => onOpenProduct(productId)}>{content}</button>
              ) : (
                <div className="size-row">{content}</div>
              )}
            </li>
          );
        })}
      </ol>
    </>
  );
}
