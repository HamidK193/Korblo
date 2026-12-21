import { useLanguage } from "./locales/LanguageProvider";
import { categoryLabelFromId, localizedPackage, localizedUnit, productTypeLabel } from "./locales/catalogLabels";
import { translator, type Translate } from "./locales/messages";
import { basicPriceNote } from "./basicProducts";
import { useEffect, useRef, useState, type RefObject } from "react";
import "./einkauf.css";
import { BellRing, ChevronRight, Flag, Heart, Minus, Plus, ReceiptText, X } from "lucide-react";
import type { GroceryProduct } from "./data";
import type { PriceWithStore } from "./comparison";
import { formatDate, formatEuro, formatUnitPrice } from "./format";
import { displayTitle } from "./productTitle";
import { retailerLabel } from "./chains";
import { distanceLabel } from "./basketText";
import { AppPriceBadge, ChainLogo, ChainName, ObservedDate, OfferPrice, PriceText, ProductVisual, isOfferPrice } from "./ui";
import { FeedbackDialog } from "./FeedbackDialog";
import { ReceiptScanDialog } from "./ReceiptScanDialog";
import "./korb-profil.css";
import { OtherSizes } from "./OtherSizes";
import { ProductInfoSection } from "./ProductInfoSection";
import { PriceHistorySection } from "./PriceHistorySection";
import { packComparison } from "./packSizes";
import type { FeedbackContext, FeedbackKind } from "./feedback";
import type { AuthController } from "./useAccount";
import { alertItemFor, type PriceAlerts } from "./priceAlerts";
import { PriceAlertDialog } from "./PriceAlerts";
import { MAX_QUANTITY } from "./cart";

// GTIN aus Katalog-IDs wie „gtin_4001234567890“ (für die Meldung).
function gtinOf(product: GroceryProduct) {
  return product.gtin ?? [product.id, product.sourceProductId].map((id) => /^gtin_(\d{8,14})$/.exec(id ?? "")?.[1]).find(Boolean);
}

// Produktblatt wie in der App: großes Bild, Titel, „ab“-Preis in Butter und die Preise je Markt.
// auth optional: ohne Angabe meldet sich der Melde-Dialog selbst über dieselbe Supabase-Sitzung an.
export function ProductDetailDialog({ product, cardImage, prices, hasLocation, quantity, auth, alerts, productForArticle, onOpenProduct, onAdd, onQuantity, onClose, favorite }: {
  product: GroceryProduct;
  cardImage?: Pick<GroceryProduct, "imageUrl" | "imageKind">;
  prices: PriceWithStore[];
  hasLocation: boolean;
  quantity: number;
  auth?: AuthController;
  // Preisalarm (Katalogartikel und Basics); ohne Angabe gibt es keinen Knopf.
  alerts?: { controller: PriceAlerts; auth: AuthController };
  // „Andere Größen“: Produkt-ID zu einem Katalogartikel (nur wenn die Website ihn mit Preisen kennt).
  productForArticle?: (articleId: string) => string | undefined;
  onOpenProduct?: (productId: string) => void;
  onAdd: () => void;
  onQuantity: (delta: number) => void;
  onClose: () => void;
  // Herz oben rechts (Favoriten im Korb); ohne Angabe kein Herz.
  favorite?: { active: boolean; onToggle: () => void };
}) {
  const { t } = useLanguage();
  const ref = useRef<HTMLDialogElement>(null);
  const alertTrigger = useRef<HTMLButtonElement>(null);
  // Verschiedene Packungen (Flasche gegen Kasten): nach Grundpreis vergleichen, nicht nach Endpreis.
  const compare = packComparison(prices);
  const byUnit = compare === "unit";
  const key = (price: PriceWithStore) => (byUnit ? price.unitPrice ?? price.price : price.price);
  const rows = prices.slice().sort((left, right) => key(left) - key(right) || retailerLabel(left.retailer).localeCompare(retailerLabel(right.retailer), "de"));
  const best = rows[0];
  const unitLabel = byUnit && best?.unit ? ` / ${localizedUnit(t, best.unit)}` : "";
  // „Du sparst bis zu …“ wie auf dem iPhone: Abstand zum teuersten Markt (bei verschiedenen Packungen je Einheit).
  const highest = rows.length > 1 ? rows[rows.length - 1] : undefined;
  const savings = best && highest ? Math.round((key(highest) - key(best)) * 100) / 100 : 0;
  const title = displayTitle(product);
  const size = localizedPackage(t, product.packageSize);
  const gtin = gtinOf(product);
  const categoryLabel = categoryLabelFromId(t, product.category);
  // Offener Melde-Dialog: fürs ganze Produkt oder für eine Angebotszeile
  const [feedback, setFeedback] = useState<{ kind?: FeedbackKind; price?: PriceWithStore } | null>(null);
  const [scanning, setScanning] = useState(false);
  const [alarming, setAlarming] = useState(false);
  const alertItem = alerts?.controller.available ? alertItemFor(product) : undefined;
  const activeAlert = alertItem ? alerts?.controller.alerts?.find((alert) => alert.itemId === alertItem.itemId) : undefined;
  const feedbackContext = (price?: PriceWithStore): FeedbackContext => ({
    productRef: product.id,
    productName: [title, size].filter(Boolean).join(" "),
    articleId: product.articleId,
    gtin,
    observationId: price?.id,
    retailerName: price ? retailerLabel(price.retailer) : undefined,
    offer: Boolean(price?.offerType && price.offerType !== "regular")
  });

  // Hauptknopf und Mengenwahl tauschen den Platz: Der Fokus wandert mit, statt verloren zu gehen.
  const addButton = useRef<HTMLButtonElement>(null);
  const plusButton = useRef<HTMLButtonElement>(null);
  const handover = useRef(false);
  const inBasket = quantity > 0;
  useEffect(() => {
    if (!handover.current) return;
    handover.current = false;
    (inBasket ? plusButton : addButton).current?.focus();
  }, [inBasket]);

  useEffect(() => {
    const dialog = ref.current;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (dialog && !dialog.open) dialog.showModal();
    return () => opener?.focus();
  }, []);

  return (
    <>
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
            <button className="round-button" type="button" onClick={() => ref.current?.close()} aria-label={t("common.close")}>
              <X size={20} aria-hidden="true" />
            </button>
            {favorite ? (
              <button
                className="round-button favorite-toggle"
                type="button"
                onClick={favorite.onToggle}
                aria-pressed={favorite.active}
                aria-label={t(favorite.active ? "detail.favorite.remove" : "detail.favorite.add")}
                title={t(favorite.active ? "detail.favorite.remove" : "detail.favorite.add")}
              >
                <Heart size={20} aria-hidden="true" fill={favorite.active ? "currentColor" : "none"} />
              </button>
            ) : null}
          </div>
          <div className="sheet-visual">
            <ProductVisual product={product} fallbackImage={cardImage} iconSize={72} />
          </div>
          <p className="kicker-plain">{[product.brand, categoryLabel].filter(Boolean).join(" · ")}</p>
          <h2 id="product-title" className="display-title sheet-title">{title}</h2>
          <p className="muted">{[size, product.productType && product.productType !== categoryLabel && product.productType !== product.category ? productTypeLabel(t, product.productType) : undefined].filter(Boolean).join(" · ")}</p>
          {product.reviewRequired ? <span className="tag tag-warn">{t("item.unverified")}</span> : null}

          {best ? (
            <div className={isOfferPrice(best) ? "price-hero price-hero-offer" : "price-hero"}>
              <div className="price-hero-main">
                <span className="price-hero-label">{t("detail.price.best")}</span>
                <OfferPrice price={best} size="xl" />
                <AppPriceBadge price={best} />
                {product.basicType && size ? <small className="product-detail-note">{basicPriceNote(size, best, t)}</small> : null}
                {savings >= 0.01 ? (
                  <span className="saving-row">
                    <span className="saving-pill" title={t("detail.price.saving.tip")}>{t("detail.price.saving", { price: formatEuro(savings) + unitLabel })}</span>
                  </span>
                ) : null}
              </div>
              <div className="price-hero-meta">
                <strong><ChainName chainId={best.chainId} name={retailerLabel(best.retailer)} size="md" /></strong>
                {best.unitPrice && best.unit ? <span>{formatUnitPrice(best.unitPrice, localizedUnit(t, best.unit))}</span> : null}
                <ObservedDate value={best.observedAt} />
              </div>
            </div>
          ) : null}

          <h3 className="detail-heading">{t(hasLocation ? "detail.price.nearby" : "detail.price.stores")}</h3>
          {compare !== "price" ? (
            <p className="product-detail-note">
              {byUnit
                ? t("detail.price.compare.unit")
                : t("detail.price.pack")}
            </p>
          ) : null}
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
                      {/* Basics und Vergleichsprodukte aus mehreren Artikeln: der konkrete Artikel der Kette, z. B. „Milbona Butter“. */}
                      {(product.basicType || (price.articleId && price.articleId !== product.articleId)) && price.productName ? <span>{price.productName}</span> : null}
                      {compare !== "price" && price.unitPrice && price.unit ? <span>{formatUnitPrice(price.unitPrice, localizedUnit(t, price.unit))}</span> : null}
                      {place ? <span>{place}</span> : null}
                      {price.store ? (
                        <span className="muted">{t(price.observedAtStore ? "detail.price.observed.here" : "detail.price.observed.other")}</span>
                      ) : null}
                      {price.store?.openingHours && !/nicht hinterlegt/.test(price.store.openingHours) ? (
                        <span className="muted">{price.store.openingHours}</span>
                      ) : null}
                      <AppPriceBadge price={price} />
                      {price.requiresApp && price.discountDescription ? <span className="muted">{price.discountDescription}</span> : null}
                      {price.validUntil ? <span className="muted">{t("detail.price.valid", { date: formatDate(price.validUntil) })}</span> : null}
                      {price.offerType && price.offerType !== "regular" ? (
                        <button className="link-button offer-ended-link" type="button" onClick={() => setFeedback({ kind: "offer_ended", price })}>
                          {t("detail.price.ended")}
                        </button>
                      ) : null}
                    </div>
                    <div className="price-list-price">
                      {first
                        ? <PriceText price={price.price} regularPrice={price.regularPrice} tone="green" />
                        : <OfferPrice price={price} tone="ink" />}
                      <span className={first || key(price) - key(best) < 0.005 ? "best-label" : "muted"}>
                        {first
                          ? byUnit && best.unit ? t("detail.price.best.unit", { unit: localizedUnit(t, best.unit) }) : t("detail.price.best.short")
                          : key(price) - key(best) < 0.005 ? t("detail.price.same") : `+${formatEuro(key(price) - key(best))}${unitLabel}`}
                      </span>
                      <ObservedDate value={price.observedAt} />
                    </div>
                  </li>
                );
              })}
            </ol>
          ) : (
            <p className="product-detail-note">
              {hasLocation
                ? t("detail.price.none.nearby")
                : t("detail.price.none")}
            </p>
          )}
          {rows.length ? <p className="product-detail-note">{t("detail.price.branch")}</p> : null}
          {product.articleId && !product.basicType ? <PriceHistorySection key={product.articleId} articleId={product.articleId} /> : null}
          {alertItem ? (
            <button ref={alertTrigger} className="detail-control detail-action" type="button" aria-haspopup="dialog" onClick={() => setAlarming(true)}>
              <BellRing size={20} aria-hidden="true" />
              <span className="detail-control-copy">
                <strong>{t(activeAlert ? (activeAlert.matchPrice !== null ? "detail.alert.match" : "detail.alert.active") : "detail.alert")}</strong>
              </span>
              <ChevronRight size={18} aria-hidden="true" />
            </button>
          ) : null}
          {product.articleId && !product.basicType ? (
            <OtherSizes articleId={product.articleId} productForArticle={productForArticle ?? (() => undefined)} onOpenProduct={onOpenProduct ?? (() => undefined)} />
          ) : null}
          {gtin && !product.basicType ? <ProductInfoSection gtin={gtin} liquid={/\d\s*(?:ml|l)\b/i.test(product.packageSize ?? "")} /> : null}
          <section className="detail-actions" aria-labelledby="product-help">
            <h3 id="product-help" className="detail-heading">{t("detail.help")}</h3>
            <button className="detail-control detail-action" type="button" aria-haspopup="dialog" onClick={() => setFeedback({})}>
              <Flag size={20} aria-hidden="true" />
              <span>{t("detail.report")}</span>
              <ChevronRight size={18} aria-hidden="true" />
            </button>
            <button className="detail-control detail-action" type="button" aria-haspopup="dialog" onClick={() => setScanning(true)}>
              <ReceiptText size={20} aria-hidden="true" />
              <span>{t("detail.scan")}</span>
              <ChevronRight size={18} aria-hidden="true" />
            </button>
          </section>
        </div>
        <div className="sheet-actions">
          <BasketAction
            title={title}
            t={t}
            quantity={quantity}
            addRef={addButton}
            plusRef={plusButton}
            onAdd={() => {
              handover.current = true;
              onAdd();
            }}
            onQuantity={(delta) => {
              if (delta < 0 && quantity === 1) handover.current = true;
              onQuantity(delta);
            }}
          />
        </div>
      </dialog>
      {/* Außerhalb des Produktblatts, damit dessen onClose nicht beim Schließen der Meldung auslöst. */}
      {feedback ? (
        <FeedbackDialog
          context={feedbackContext(feedback.price)}
          initialKind={feedback.kind}
          auth={auth}
          onClose={() => setFeedback(null)}
        />
      ) : null}
      {scanning ? <ReceiptScanDialog auth={auth} onClose={() => setScanning(false)} /> : null}
      {alarming && alertItem && alerts ? (
        <PriceAlertDialog item={alertItem} alerts={alerts.controller} auth={alerts.auth} onClose={() => {
          setAlarming(false);
          alertTrigger.current?.focus({ preventScroll: true });
        }} />
      ) : null}
    </>
  );
}

// Korb-Aktion am Fuß des Produktblatts (docs/UX_V3_EINFACH.md „Produktkarte und Produktseite“): nicht im Korb
// der Hauptknopf „In den Korb“ (das Blatt bleibt offen), im Korb an derselben Stelle „− n im Korb +“.
// „−“ nimmt den Artikel bei Menge 1 heraus, „+“ endet beim Höchstwert des Korbs.
export function BasketAction({ title, quantity, addRef, plusRef, onAdd, onQuantity, t = translator("de") }: {
  title: string;
  quantity: number;
  t?: Translate;
  addRef?: RefObject<HTMLButtonElement | null>;
  plusRef?: RefObject<HTMLButtonElement | null>;
  onAdd: () => void;
  onQuantity: (delta: number) => void;
}) {
  if (!quantity) {
    return (
      <button ref={addRef} className="button button-primary button-block" type="button" onClick={onAdd} aria-label={t("basket.item.add.aria", { name: title })}>
        <Plus size={18} aria-hidden="true" /> {t("basket.item.add")}
      </button>
    );
  }
  return (
    <div className="stepper stepper-lg" role="group" aria-label={t("basket.item.quantity", { name: title })}>
      <button type="button" onClick={() => onQuantity(-1)} aria-label={t(quantity === 1 ? "basket.item.remove.aria" : "basket.item.decrease", { name: title })}>
        <Minus size={20} aria-hidden="true" />
      </button>
      <span aria-live="polite">{t("basket.item.in.count", { count: quantity })}</span>
      <button ref={plusRef} type="button" onClick={() => onQuantity(1)} disabled={quantity >= MAX_QUANTITY} aria-label={t("basket.item.increase", { name: title })}>
        <Plus size={20} aria-hidden="true" />
      </button>
    </div>
  );
}
