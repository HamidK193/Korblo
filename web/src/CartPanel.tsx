import { useEffect, useRef, type ReactNode } from "react";
import { ArrowLeftRight, ArrowRight, Minus, Plus, ShieldCheck, Trash2 } from "lucide-react";
import { splitFirst, splitStops, type CartLine, type SingleStorePlan, type SplitPlan } from "./comparison";
import { chainName, retailerLabel } from "./chains";
import { STALE_AFTER_DAYS, formatEuro, formatPackageSize } from "./format";
import { displayTitle } from "./productTitle";
import { ChainLogo, ChainName, ObservedDate, ObservedRange, ProductVisual, plural } from "./ui";

export type BasketModel = {
  cartLines: CartLine[];
  splitPlan: SplitPlan;
  singleStorePlans: SingleStorePlan[];
  bestSingleStore?: SingleStorePlan;
  splitSavings: number;
};

export function splitChainNames(plan: SplitPlan) {
  const names = plan.rows.flatMap((row) => (row.price?.chainId ? [chainName(row.price.chainId)] : []));
  return Array.from(new Set(names));
}

// „3 von 4 Preisen“ wie in der App.
export function priceCoverage(available: number, total: number) {
  return `${available} von ${total} ${total === 1 ? "Preis" : "Preisen"}`;
}

export function distanceLabel(km: number) {
  return `${km.toLocaleString("de-DE", { maximumFractionDigits: 1, minimumFractionDigits: km < 10 ? 1 : 0 })} km`;
}

// Eine Zeile im Korb: Bild, Name · Größe, „2 × 1,19 € · Lidl“ und rechts das Datum.
export function BasketLine({ line, onQuantity, onRemove, localOnly = false }: {
  line: CartLine;
  onQuantity: (productId: string, delta: number) => void;
  onRemove: (productId: string) => void;
  // Angemeldet: Artikel, der nicht in die Konto-Liste passt (z. B. ungeprüfte Zuordnung).
  localOnly?: boolean;
}) {
  const title = displayTitle(line.product);
  const size = formatPackageSize(line.product.packageSize);
  const price = line.bestPrice;
  return (
    <li className="basket-line">
      <span className="basket-line-visual"><ProductVisual product={line.product} iconSize={22} /></span>
      <div className="basket-line-copy">
        <div className="basket-line-head">
          <strong>{title}{size ? <span className="muted"> · {size}</span> : null}</strong>
          <span className="basket-line-total">{price ? formatEuro(price.price * line.quantity) : "–"}</span>
        </div>
        <div className="card-meta">
          {price ? (
            <span className="basket-line-meta">
              {line.quantity} × {formatEuro(price.price)} · <ChainName chainId={price.chainId} name={retailerLabel(price.retailer)} />
            </span>
          ) : <span>{line.quantity} × kein Preis in der Nähe</span>}
          {price ? <ObservedDate value={price.observedAt} /> : null}
        </div>
        {localOnly ? <span className="tag tag-local">nur in diesem Browser</span> : null}
        <div className="basket-line-actions">
          <div className="stepper" role="group" aria-label={`Menge ${title}`}>
            <button type="button" onClick={() => onQuantity(line.product.id, -1)} aria-label={line.quantity === 1 ? `${title} entfernen` : `Eins weniger ${title}`}>
              <Minus size={14} aria-hidden="true" />
            </button>
            <span>{line.quantity}</span>
            <button type="button" onClick={() => onQuantity(line.product.id, 1)} aria-label={`Eins mehr ${title}`}>
              <Plus size={14} aria-hidden="true" />
            </button>
          </div>
          <button className="icon-button" type="button" onClick={() => onRemove(line.product.id)} aria-label={`${title} entfernen`}>
            <Trash2 size={16} aria-hidden="true" />
          </button>
        </div>
      </div>
    </li>
  );
}

// Titel der Artikel ohne Preis in einem Plan („Bananen, Mango“), höchstens drei, dann „+2“.
export function missingTitles(rows: { product: CartLine["product"]; price?: unknown }[], max = 3) {
  const missing = rows.filter((row) => !row.price).map((row) => displayTitle(row.product));
  if (!missing.length) return "";
  return missing.length > max ? `${missing.slice(0, max).join(", ")} +${missing.length - max}` : missing.join(", ");
}

// Aufteilung als Einkaufsstopps: je Markt Logo, Artikel und Teilsumme.
export function SplitStops({ plan, compact = false }: { plan: SplitPlan; compact?: boolean }) {
  const stops = splitStops(plan);
  const missing = missingTitles(plan.rows, compact ? 2 : 4);
  return (
    <>
      <ol className="split-stops">
        {stops.map((stop) => (
          <li key={stop.key} className="split-stop">
            <ChainLogo chainId={stop.chainId} name={stop.retailer} size={compact ? "md" : "lg"} />
            <span className="split-stop-copy">
              <strong>{stop.retailer}</strong>
              <span>
                {plural(stop.rows.length, "Artikel", "Artikel")}
                {stop.store ? ` · ${distanceLabel(stop.store.distanceKm)}` : ""}
              </span>
              {!compact ? <span className="split-stop-items">{stop.rows.map((row) => `${row.quantity > 1 ? `${row.quantity} × ` : ""}${displayTitle(row.product)}`).join(", ")}</span> : null}
            </span>
            <span className="split-stop-total">{formatEuro(stop.total)}</span>
          </li>
        ))}
      </ol>
      {missing ? <p className="warn-text">Ohne Preis in deiner Nähe: {missing}</p> : null}
    </>
  );
}

// Hat ein Markt alles: günstigster Einkauf in einem Markt (Butter) und, nur wenn es etwas spart, die Aufteilung (Minze).
// Hat keiner alles: gleich die Aufteilung auf mehrere Märkte als Hauptvorschlag.
export function BasketSummary({ model }: { model: BasketModel }) {
  const { cartLines, splitPlan, bestSingleStore, splitSavings } = model;
  const splitNames = splitChainNames(splitPlan);
  if (!bestSingleStore) {
    return <p className="note">Für deine Artikel liegen bei Märkten in deiner Nähe noch keine Preisbeobachtungen vor.</p>;
  }
  if (splitFirst(bestSingleStore, splitPlan)) {
    const dates = splitPlan.rows.flatMap((row) => (row.price ? [row.price.observedAt] : []));
    return (
      <div className="basket-summary">
        <div className="plan-card plan-best">
          <p className="kicker">Kein Markt hat alles – so bekommst du es</p>
          <div className="plan-row plan-row-total">
            <div className="plan-copy">
              <strong>Aufgeteilt auf {splitNames.length} Märkte</strong>
              <span>{priceCoverage(splitPlan.availableCount, cartLines.length)}</span>
            </div>
            <span className="plan-total">{formatEuro(splitPlan.total)}</span>
          </div>
          <SplitStops plan={splitPlan} compact />
          <div className="card-meta">
            <span>{splitPlan.missingCount ? "Teilsumme ohne fehlende Preise" : "Geschätzte Summe"}</span>
            <ObservedRange values={dates} />
          </div>
          {splitPlan.staleCount ? (
            <p className="warn-text">{plural(splitPlan.staleCount, "Preis ist", "Preise sind")} älter als {STALE_AFTER_DAYS} Tage</p>
          ) : null}
        </div>
        <p className="note">Am meisten in einem Markt: {bestSingleStore.retailer} mit {priceCoverage(bestSingleStore.availableCount, cartLines.length)}.</p>
      </div>
    );
  }
  const observations = bestSingleStore.rows.flatMap((row) => (row.price ? [row.price.observedAt] : []));
  return (
    <div className="basket-summary">
      <div className="plan-card plan-best">
        <p className="kicker">Am günstigsten in einem Markt</p>
        <div className="plan-row">
          <ChainLogo chainId={bestSingleStore.chainId} name={bestSingleStore.retailer} />
          <div className="plan-copy">
            <strong>{bestSingleStore.retailer}</strong>
            <span>
              {priceCoverage(bestSingleStore.availableCount, cartLines.length)}
              {bestSingleStore.store ? ` · ${distanceLabel(bestSingleStore.store.distanceKm)}` : ""}
            </span>
          </div>
          <span className="plan-total">{formatEuro(bestSingleStore.total)}</span>
        </div>
        <div className="card-meta">
          <span>{bestSingleStore.missingCount ? "Teilsumme ohne fehlende Preise" : "Geschätzte Summe"}</span>
          <ObservedRange values={observations} />
        </div>
        {bestSingleStore.staleCount ? (
          <p className="warn-text">{plural(bestSingleStore.staleCount, "Preis ist", "Preise sind")} älter als {STALE_AFTER_DAYS} Tage</p>
        ) : null}
      </div>
      {splitSavings > 0.004 && splitNames.length > 1 ? (
        <div className="plan-card plan-split">
          <ArrowLeftRight size={20} aria-hidden="true" />
          <div className="plan-copy">
            <strong>{splitNames.join(" + ")}: {formatEuro(splitPlan.total)}</strong>
            <span>{formatEuro(splitSavings)} gespart, {splitNames.length === 2 ? "zwei Wege" : `${splitNames.length} Wege`}</span>
          </div>
        </div>
      ) : null}
    </div>
  );
}

// Angemeldet: Listenauswahl, Artikel aus der App und Kennzeichen für Artikel nur in diesem Browser.
export type BasketListParts = {
  bar: ReactNode;
  extras: ReactNode;
  hasExtras: boolean;
  localOnlyIds: ReadonlySet<string>;
};

// Warenkorb in der rechten Spalte (Desktop).
export function CartPanel({ model, onQuantity, onRemove, onClear, onCheckout, list }: {
  model: BasketModel;
  onQuantity: (productId: string, delta: number) => void;
  onRemove: (productId: string) => void;
  onClear: () => void;
  onCheckout: () => void;
  list?: BasketListParts;
}) {
  const { cartLines, splitPlan } = model;
  const count = cartLines.reduce((sum, line) => sum + line.quantity, 0);
  return (
    <aside className="basket-panel" aria-label="Warenkorb">
      <div className="basket-panel-head">
        <div>
          <h2 className="display-title">Dein Korb</h2>
          <span className="muted">{cartLines.length ? plural(count, "Artikel", "Artikel") : "noch leer"}</span>
        </div>
        {cartLines.length ? <span className="basket-panel-total">{formatEuro(splitPlan.total)}</span> : null}
      </div>
      {list?.bar}
      {list?.hasExtras && !cartLines.length ? list.extras : null}
      {cartLines.length ? (
        <>
          <ul className="basket-lines">
            {cartLines.map((line) => (
              <BasketLine key={line.product.id} line={line} onQuantity={onQuantity} onRemove={onRemove} localOnly={list?.localOnlyIds.has(line.product.id)} />
            ))}
          </ul>
          {list?.hasExtras ? list.extras : null}
          {!splitPlan.complete ? (
            <p className="warn-text">Teilsumme: {plural(splitPlan.missingCount, "Artikel", "Artikel")} ohne Preis in der Nähe</p>
          ) : null}
          <BasketSummary model={model} />
          <button className="button button-primary button-block" type="button" onClick={onCheckout}>
            Einkauf vergleichen <ArrowRight size={18} aria-hidden="true" />
          </button>
          <button className="button button-text button-block" type="button" onClick={onClear}>
            <Trash2 size={16} aria-hidden="true" /> Warenkorb leeren
          </button>
        </>
      ) : (
        <p className="basket-empty">Leg Milch, Brot & Co. in den Korb – Korblo zeigt dir, wo dein Einkauf am günstigsten ist.</p>
      )}
      <p className="trust-note">
        <ShieldCheck size={16} aria-hidden="true" />
        <span>Preise sind Beobachtungen mit Datum. Im Markt kann der Preis abweichen.</span>
      </p>
    </aside>
  );
}

// Rückfrage vor dem Leeren des ganzen Korbs.
export function ClearCartDialog({ count, onCancel, onConfirm }: { count: number; onCancel: () => void; onConfirm: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    // StrictMode ruft Effekte doppelt auf: nur einmal öffnen.
    if (dialog && !dialog.open) dialog.showModal();
    return () => opener?.focus();
  }, []);
  return (
    <dialog
      ref={ref}
      className="confirm-dialog"
      aria-labelledby="clear-cart-title"
      aria-describedby="clear-cart-text"
      onClose={onCancel}
      onClick={(event) => {
        if (event.target === event.currentTarget) ref.current?.close();
      }}
    >
      <h2 id="clear-cart-title" className="display-title">Warenkorb leeren?</h2>
      <p id="clear-cart-text">{plural(count, "Artikel wird", "Artikel werden")} aus deinem Korb entfernt.</p>
      <div className="confirm-actions">
        <button className="button button-outline" type="button" autoFocus onClick={() => ref.current?.close()}>Abbrechen</button>
        <button className="button button-primary" type="button" onClick={onConfirm}>Leeren</button>
      </div>
    </dialog>
  );
}
