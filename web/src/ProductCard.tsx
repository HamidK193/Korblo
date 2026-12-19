import { basicPriceNote } from "./basicProducts";
import { useState } from "react";
import { Check, Minus, Plus, ShoppingCart, createLucideIcon } from "lucide-react";
import type { GroceryProduct } from "./data";
import type { PriceWithStore } from "./comparison";
import { NBSP, formatPackageSize, formatUnitPrice } from "./format";
import { offerTitle, searchKindSubtitle } from "./productTitle";
import { retailerLabel } from "./chains";
import { AppPriceBadge, ChainName, ObservedDate, OfferPrice, ProductVisual } from "./ui";

// Korb mit Plus für den Eckknopf: lucide „shopping-basket“ auf 80 % verkleinert unten links, Plus oben rechts.
const BasketPlus = createLucideIcon("korblo-basket-plus", [
  ["path", { d: "M11.4 13.8 10.6 21", key: "inner-right" }],
  ["path", { d: "M14.6 13.8 11.4 8.2", key: "handle-right" }],
  ["path", { d: "M1 13.8h16", key: "rim" }],
  ["path", { d: "m2.2 13.8 1.28 5.92a1.6 1.6 0 0 0 1.6 1.28h7.84a1.6 1.6 0 0 0 1.6-1.28l1.36-5.92", key: "body" }],
  ["path", { d: "M3 17.4h12", key: "band" }],
  ["path", { d: "M3.4 13.8 6.6 8.2", key: "handle-left" }],
  ["path", { d: "M6.6 13.8 7.4 21", key: "inner-left" }],
  ["path", { d: "M19.5 2v6", key: "plus-v" }],
  ["path", { d: "M16.5 5h6", key: "plus-h" }]
]);

// Eckknopf der Kachel (docs/UX_V3_EINFACH.md „Produktkarte und Produktseite“), ohne eigenen Zustand:
// nicht im Korb legt er ein Stück hinein, im Korb (Haken, ab 2 die Zahl) öffnet er das Produktblatt.
export function CornerButtonView({ name, quantity, popping = false, onAdd, onSelect, onPopEnd }: {
  name: string;
  quantity: number;
  popping?: boolean;
  onAdd: () => void;
  onSelect: () => void;
  onPopEnd?: () => void;
}) {
  return (
    <button
      className={`p-card-corner${quantity ? " is-in" : ""}${popping ? " is-popping" : ""}`}
      type="button"
      aria-label={quantity ? `${name}, ${quantity} im Korb, Menge ändern` : `${name} in den Korb legen`}
      aria-haspopup={quantity ? "dialog" : undefined}
      onClick={quantity ? onSelect : onAdd}
      onAnimationEnd={onPopEnd}
    >
      {quantity > 1 ? <span className="p-card-corner-count" aria-hidden="true">{quantity}</span>
        : quantity ? <Check size={22} strokeWidth={3} aria-hidden="true" />
          : <BasketPlus size={24} aria-hidden="true" />}
    </button>
  );
}

// Kurzes Aufploppen nur nach dem Hinzufügen, nicht beim Laden (bei „Bewegung reduzieren“ keins, shop.css).
function CornerButton(props: { name: string; quantity: number; onAdd: () => void; onSelect: () => void }) {
  const [popping, setPopping] = useState(false);
  return (
    <CornerButtonView
      {...props}
      popping={popping}
      onAdd={() => {
        setPopping(true);
        props.onAdd();
      }}
      onPopEnd={() => setPopping(false)}
    />
  );
}

// Produktkarte wie „Gerade beobachtet“ in der App: weiße Karte, Foto oder Kategorie-Symbol,
// Name · Größe, Preis in Tomate, unten links die Kette und unten rechts nur das Datum.
// Der Titel öffnet das Produktblatt. Kacheln haben oben rechts den Eckknopf für den Korb,
// die Listenansicht behält die Korb-Aktion als eigene Zeile.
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
    <article className={`p-card${active ? " active" : ""}${compact ? " compact" : ""}${row ? " p-card-row" : " has-corner"}${catalogResult === "text" ? " p-card-catalog-text" : ""}`}>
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
      {!row ? (
        <>
          <CornerButton name={size ? `${title} ${size}` : title} quantity={quantity} onAdd={onAdd} onSelect={onSelect} />
          {/* Menge nach dem Hinzufügen ansagen; der Knopf behält dabei den Fokus. */}
          <span className="sr-only" aria-live="polite">{quantity ? `${quantity} im Korb` : ""}</span>
        </>
      ) : quantity ? (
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
