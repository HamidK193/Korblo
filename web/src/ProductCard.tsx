import { Minus, Plus } from "lucide-react";
import type { GroceryProduct } from "./data";
import type { PriceWithStore } from "./comparison";
import { formatPackageSize, formatEuro } from "./format";
import { displayTitle } from "./productTitle";
import { retailerLabel } from "./chains";
import { AppPriceBadge, ChainName, ObservedDate, PhotoCredit, PriceText, ProductVisual, discountPercent } from "./ui";

// Produktkarte wie „Gerade beobachtet“ in der App: weiße Karte, Foto oder Kategorie-Symbol,
// Name · Größe, Preis in Tomate, unten links die Kette und unten rechts nur das Datum.
export function ProductCard({
  product,
  price,
  quantity,
  active = false,
  compact = false,
  onSelect,
  onAdd,
  onQuantity
}: {
  product: GroceryProduct;
  price?: PriceWithStore;
  quantity: number;
  active?: boolean;
  compact?: boolean;
  onSelect: () => void;
  onAdd: () => void;
  onQuantity: (delta: number) => void;
}) {
  const title = displayTitle(product);
  const size = formatPackageSize(product.packageSize);
  const discount = price ? discountPercent(price) : 0;

  return (
    <article className={`p-card${active ? " active" : ""}${compact ? " compact" : ""}`}>
      <div className="p-card-media">
        <button
          className="p-card-visual"
          type="button"
          onClick={onSelect}
          aria-label={`Preise für ${title} vergleichen`}
          aria-pressed={active}
        >
          <ProductVisual product={product} iconSize={compact ? 46 : 54} />
        </button>
        {discount ? <span className="pill pill-butter p-card-discount">-{discount} %</span> : null}
        {quantity ? (
          <div className="stepper p-card-stepper" role="group" aria-label={`Menge ${title}`}>
            <button type="button" onClick={() => onQuantity(-1)} aria-label={quantity === 1 ? `${title} entfernen` : `Eins weniger ${title}`}>
              <Minus size={15} aria-hidden="true" />
            </button>
            <span aria-live="polite">{quantity}</span>
            <button type="button" onClick={() => onQuantity(1)} aria-label={`Eins mehr ${title}`}>
              <Plus size={15} aria-hidden="true" />
            </button>
          </div>
        ) : (
          <button className="round-add" type="button" onClick={onAdd} aria-label={`${title} in den Warenkorb`}>
            <Plus size={17} aria-hidden="true" />
          </button>
        )}
      </div>
      <PhotoCredit product={product} />
      <h3 className="p-card-title">
        {title}
        {size ? <span className="p-card-size"> · {size}</span> : null}
      </h3>
      {product.reviewRequired ? <span className="tag tag-warn">Artikelzuordnung ungeprüft</span> : null}
      <div className="p-card-bottom">
        {price ? (
          <>
            <div className="p-card-price">
              <PriceText price={price.price} regularPrice={price.regularPrice} />
              {price.unitPrice && price.unit && !compact ? (
                <small className="unit-price">{formatEuro(price.unitPrice)} / {price.unit}</small>
              ) : null}
            </div>
            <AppPriceBadge price={price} />
            <div className="card-meta">
              <span className="card-meta-chain"><ChainName chainId={price.chainId} name={retailerLabel(price.retailer)} /></span>
              <ObservedDate value={price.observedAt} />
            </div>
          </>
        ) : (
          <p className="p-card-missing">Noch kein Preis in deiner Nähe</p>
        )}
      </div>
    </article>
  );
}
