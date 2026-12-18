import { basicPriceNote } from "./basicProducts";
import { Minus, Plus, ShoppingCart } from "lucide-react";
import type { GroceryProduct } from "./data";
import type { PriceWithStore } from "./comparison";
import { NBSP, formatPackageSize, formatUnitPrice } from "./format";
import { offerTitle, searchKindSubtitle } from "./productTitle";
import { retailerLabel } from "./chains";
import { AppPriceBadge, ChainName, ObservedDate, OfferPrice, ProductVisual } from "./ui";

// Produktkarte wie „Gerade beobachtet“ in der App: weiße Karte, Foto oder Kategorie-Symbol,
// Name · Größe, Preis in Tomate, unten links die Kette und unten rechts nur das Datum.
// Der Titel öffnet das Produktblatt; die Korb-Aktion steht als eigene Zeile am Kartenfuß.
export function ProductCard({
  product,
  price,
  quantity,
  active = false,
  compact = false,
  row = false,
  headingLevel = 3,
  catalogResult,
  onSelect,
  onAdd,
  onQuantity
}: {
  product: GroceryProduct;
  price?: PriceWithStore;
  quantity: number;
  active?: boolean;
  compact?: boolean;
  // Listenansicht (Umschalter Kacheln ↔ Liste): Bild links, Name und Preis daneben.
  row?: boolean;
  // 2 in Trefferlisten direkt unter der h1 (Suche, Kategorie), 3 in Reihen unter einer h2 (Start).
  headingLevel?: 2 | 3;
  catalogResult?: "text" | "barcode";
  onSelect: () => void;
  onAdd: () => void;
  onQuantity: (delta: number) => void;
}) {
  const title = offerTitle(product, price);
  const subtype = catalogResult ? searchKindSubtitle(
    catalogResult === "text" ? product.searchKind : undefined,
    title,
    product.productType !== product.category ? product.productType : undefined
  ) : undefined;
  const Heading = headingLevel === 2 ? "h2" : "h3";
  const size = formatPackageSize(product.packageSize);

  return (
    <article className={`p-card${active ? " active" : ""}${compact ? " compact" : ""}${row ? " p-card-row" : ""}${catalogResult === "text" ? " p-card-catalog-text" : ""}`}>
      <div className="p-card-media">
        {/* Kein eigener Knopf: Der Titel öffnet das Produktblatt und deckt die ganze Karte ab; so bleibt der
            Alt-Text („KI-Bild“) des Bildes für Screenreader lesbar. */}
        <div className="p-card-visual">
          <ProductVisual product={product} iconSize={row ? 30 : compact ? 46 : 54} />
        </div>
      </div>
      <Heading className="p-card-title">
        <button className="p-card-open" type="button" aria-haspopup="dialog" onClick={onSelect}>
          <span className="p-card-title-text">
            {title}
            {size ? <span className="p-card-size">{NBSP}· {size}</span> : null}
          </span>
          {subtype ? <span className="search-subtype">{subtype}</span> : null}
        </button>
      </Heading>
      {product.reviewRequired ? <span className="tag tag-warn">Artikelzuordnung ungeprüft</span> : null}
      <div className="p-card-bottom">
        {price ? (
          <>
            <div className="p-card-price">
              <OfferPrice price={price} />
              {product.basicType && size ? (
                // Basics: Preis auf die Vergleichsmenge umgerechnet, nicht der Packungspreis (W36).
                <small className="unit-price">{basicPriceNote(size, price)}</small>
              ) : price.unitPrice && price.unit && !compact ? (
                <small className="unit-price">{formatUnitPrice(price.unitPrice, price.unit)}</small>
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
      {quantity ? (
        <div className="stepper p-card-stepper" role="group" aria-label={`Menge ${title}`}>
          <button type="button" onClick={() => onQuantity(-1)} aria-label={quantity === 1 ? `${title} aus dem Korb nehmen` : `Eins weniger ${title}`}>
            <Minus size={15} aria-hidden="true" />
          </button>
          <span className="p-card-count" aria-live="polite"><strong>{quantity}</strong><small>Im Korb</small></span>
          <button type="button" onClick={() => onQuantity(1)} aria-label={`Eins mehr ${title}`}>
            <Plus size={15} aria-hidden="true" />
          </button>
        </div>
      ) : (
        <button className="p-card-add" type="button" onClick={onAdd} aria-label={`${title} in den Korb legen`}>
          <ShoppingCart size={17} aria-hidden="true" />
          <span>In den Korb</span>
        </button>
      )}
    </article>
  );
}
