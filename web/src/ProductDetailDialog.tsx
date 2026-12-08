import { useEffect, useRef } from "react";
import { Minus, Plus, X } from "lucide-react";
import type { GroceryProduct } from "./data";
import type { PriceWithStore } from "./comparison";
import { categories } from "./data";
import { formatDate, formatEuro, formatPackageSize } from "./format";
import { displayTitle } from "./productTitle";
import { retailerLabel } from "./chains";
import { distanceLabel } from "./CartPanel";
import { AppPriceBadge, ChainLogo, ChainName, ObservedDate, PhotoCredit, PriceText, ProductVisual, discountPercent } from "./ui";

// Produktblatt wie in der App: großes Bild, Titel, „ab“-Preis in Butter und die Preise je Markt.
export function ProductDetailDialog({ product, prices, hasLocation, quantity, onAdd, onQuantity, onClose }: {
  product: GroceryProduct;
  prices: PriceWithStore[];
  hasLocation: boolean;
  quantity: number;
  onAdd: () => void;
  onQuantity: (delta: number) => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const rows = prices.slice().sort((left, right) => left.price - right.price || retailerLabel(left.retailer).localeCompare(retailerLabel(right.retailer), "de"));
  const best = rows[0];
  const title = displayTitle(product);
  const size = formatPackageSize(product.packageSize);
  const categoryLabel = categories.find((category) => category.id === product.category)?.label ?? product.category;
  const discount = best ? discountPercent(best) : 0;

  useEffect(() => {
    const dialog = ref.current;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (dialog && !dialog.open) dialog.showModal();
    return () => opener?.focus();
  }, []);

  return (
    <dialog
      ref={ref}
      className="sheet"
      aria-labelledby="product-title"
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) ref.current?.close();
      }}
    >
      <div className="sheet-body">
        <div className="sheet-top">
          <button className="round-button" type="button" onClick={() => ref.current?.close()} aria-label="Schließen">
            <X size={20} aria-hidden="true" />
          </button>
        </div>
        <div className="sheet-visual">
          <ProductVisual product={product} iconSize={72} />
        </div>
        <PhotoCredit product={product} />
        <p className="kicker-plain">{[product.brand, categoryLabel].filter(Boolean).join(" · ")}</p>
        <h2 id="product-title" className="display-title sheet-title">{title}</h2>
        <p className="muted">{[size, product.productType && product.productType !== categoryLabel && product.productType !== product.category ? product.productType : undefined].filter(Boolean).join(" · ")}</p>
        {product.reviewRequired ? <span className="tag tag-warn">Artikelzuordnung ungeprüft</span> : null}

        {best ? (
          <div className="price-hero">
            <div>
              <small>ab</small> <PriceText price={best.price} size="xl" />
            </div>
            <div className="price-hero-meta">
              <strong><ChainName chainId={best.chainId} name={retailerLabel(best.retailer)} size="md" /></strong>
              {best.unitPrice && best.unit ? <span>{formatEuro(best.unitPrice)} / {best.unit}</span> : null}
              {best.regularPrice && discount ? <span>statt {formatEuro(best.regularPrice)} (−{discount} %)</span> : null}
              <ObservedDate value={best.observedAt} />
            </div>
          </div>
        ) : null}

        <h3 className="kicker">{hasLocation ? "Preise in deiner Nähe" : "Preise je Markt"}</h3>
        {rows.length ? (
          <ol className="price-list">
            {rows.map((price, index) => {
              const first = index === 0;
              const chain = retailerLabel(price.retailer);
              const place = price.store
                ? [distanceLabel(price.store.distanceKm), price.store.address].filter(Boolean).join(" · ")
                : undefined;
              return (
                <li key={price.id} className="price-list-row">
                  <ChainLogo chainId={price.chainId} name={chain} highlight={first} />
                  <div className="price-list-copy">
                    <strong>{chain}</strong>
                    {place ? <span>{place}</span> : null}
                    {price.store ? (
                      <span className="muted">{price.observedAtStore ? "In dieser Filiale beobachtet" : "In einer anderen Filiale der Kette beobachtet"}</span>
                    ) : null}
                    {price.store?.openingHours && !/nicht hinterlegt/.test(price.store.openingHours) ? (
                      <span className="muted">{price.store.openingHours}</span>
                    ) : null}
                    <AppPriceBadge price={price} />
                    {price.requiresApp && price.discountDescription ? <span className="muted">{price.discountDescription}</span> : null}
                    {price.validUntil ? <span className="muted">Gültig bis {formatDate(price.validUntil)}</span> : null}
                  </div>
                  <div className="price-list-price">
                    <PriceText price={price.price} regularPrice={price.regularPrice} size="md" tone={first ? "green" : "ink"} />
                    <span className={first ? "best-label" : "muted"}>{first ? "günstigster" : `+${formatEuro(price.price - best.price)}`}</span>
                    <ObservedDate value={price.observedAt} />
                  </div>
                </li>
              );
            })}
          </ol>
        ) : (
          <p className="note">
            {hasLocation
              ? "Für dieses Produkt gibt es in deinem Umkreis noch keine passende Preisbeobachtung."
              : "Für dieses Produkt gibt es noch keine passende Preisbeobachtung."}
          </p>
        )}
        <p className="note">Preise sind Beobachtungen, keine garantierten Filialpreise – im Markt kann der Preis abweichen.</p>
      </div>
      <div className="sheet-actions">
        {quantity ? (
          <div className="stepper stepper-lg" role="group" aria-label={`Menge ${title}`}>
            <button type="button" onClick={() => onQuantity(-1)} aria-label={quantity === 1 ? `${title} entfernen` : `Eins weniger ${title}`}>
              <Minus size={18} aria-hidden="true" />
            </button>
            <span>{quantity} im Korb</span>
            <button type="button" onClick={() => onQuantity(1)} aria-label={`Eins mehr ${title}`}>
              <Plus size={18} aria-hidden="true" />
            </button>
          </div>
        ) : (
          <button className="button button-primary button-block" type="button" onClick={onAdd}>
            <Plus size={18} aria-hidden="true" /> In den Warenkorb
          </button>
        )}
      </div>
    </dialog>
  );
}
