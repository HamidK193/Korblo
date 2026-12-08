import type { ReactNode } from "react";
import { ArrowLeft, ArrowLeftRight, BadgePercent, Share2, Trash2 } from "lucide-react";
import { STALE_AFTER_DAYS } from "./format";
import { BasketLine, SplitStops, distanceLabel, missingTitles, priceCoverage, splitChainNames, type BasketListParts, type BasketModel } from "./CartPanel";
import { splitFirst } from "./comparison";
import { formatEuro } from "./format";
import { displayTitle } from "./productTitle";
import { ChainLogo, ObservedRange, plural } from "./ui";

// Korbvergleich wie „Meine Liste“ in der App: Artikel links, Rangliste der Märkte rechts.
export function CheckoutPage({ model, onShare, shareFeedback, onBack, onBrowse, onQuantity, onRemove, onClear, filters, list }: {
  model: BasketModel;
  onShare: () => void;
  shareFeedback: string;
  onBack: () => void;
  onBrowse: () => void;
  onQuantity: (productId: string, delta: number) => void;
  onRemove: (productId: string) => void;
  onClear: () => void;
  filters: ReactNode;
  list?: BasketListParts;
}) {
  const { cartLines, splitPlan, singleStorePlans, splitSavings, bestSingleStore } = model;
  const splitLead = splitFirst(bestSingleStore, splitPlan);
  const count = cartLines.reduce((sum, line) => sum + line.quantity, 0);
  const splitNames = splitChainNames(splitPlan);
  const requiredApps = Array.from(new Set(
    cartLines
      .map((line) => line.bestPrice?.requiresApp ? line.bestPrice.appName ?? `${line.bestPrice.retailer}-App` : null)
      .filter((app): app is string => Boolean(app))
  ));

  return (
    <section className="checkout" aria-labelledby="checkout-title">
      <div className="checkout-head">
        <button className="round-button" type="button" onClick={onBack} aria-label="Zurück zur Startseite">
          <ArrowLeft size={20} aria-hidden="true" />
        </button>
        <div className="checkout-title">
          <h1 id="checkout-title" className="display-title">Dein Korb</h1>
          <span className="muted">{cartLines.length ? plural(count, "Artikel", "Artikel") : "noch leer"}</span>
        </div>
        {cartLines.length ? (
          <div className="checkout-actions">
            <button className="button button-outline" type="button" onClick={onShare}>
              <Share2 size={17} aria-hidden="true" /> Teilen
            </button>
          </div>
        ) : null}
      </div>
      {list?.bar}
      {shareFeedback ? <p className="share-feedback" role="status">{shareFeedback}</p> : null}
      {cartLines.length ? filters : null}

      {!cartLines.length && list?.hasExtras ? <div className="surface-card">{list.extras}</div> : null}
      {!cartLines.length ? (
        <div className="empty-card">
          <h2 className="display-title">Noch ist dein Korb leer</h2>
          <p>Leg Produkte in den Korb – Korblo rechnet aus, in welchem Markt dein Einkauf am günstigsten ist.</p>
          <button className="button button-primary" type="button" onClick={onBrowse}>Preise vergleichen</button>
        </div>
      ) : (
        <div className="checkout-grid">
          <div className="surface-card">
            <div className="lines-head">
              <p className="kicker">Günstigster Preis je Artikel</p>
              <button className="button button-text danger-text clear-basket" type="button" onClick={onClear}>
                <Trash2 size={16} aria-hidden="true" /> Warenkorb leeren
              </button>
            </div>
            <ul className="basket-lines">
              {cartLines.map((line) => (
                <BasketLine key={line.product.id} line={line} onQuantity={onQuantity} onRemove={onRemove} localOnly={list?.localOnlyIds.has(line.product.id)} />
              ))}
            </ul>
            {list?.hasExtras ? list.extras : null}
            <small className="share-note">Beim Teilen sieht jede Person mit dem Link Produkte, Mengen und Rabattoptionen.</small>
          </div>

          <div className="checkout-side">
            {splitLead ? (
              <div className="surface-card split-lead">
                <p className="kicker">Kein Markt hat alles – so bekommst du es</p>
                <div className="plan-row plan-row-total">
                  <div className="plan-copy">
                    <strong>Aufgeteilt auf {splitNames.length} Märkte</strong>
                    <span>{priceCoverage(splitPlan.availableCount, cartLines.length)} · je Artikel der günstigste Markt</span>
                  </div>
                  <div className="ranking-price">
                    <span className="plan-total">{formatEuro(splitPlan.total)}</span>
                    <ObservedRange values={splitPlan.rows.flatMap((row) => (row.price ? [row.price.observedAt] : []))} />
                  </div>
                </div>
                <SplitStops plan={splitPlan} />
                <p className="note">Fahrtkosten und zusätzliche Einkaufszeit sind nicht eingerechnet.</p>
              </div>
            ) : null}
            <div className="surface-card">
              <p className="kicker">{splitLead ? "Nur in einem Markt (unvollständig)" : "Alles in einem Markt"}</p>
              {singleStorePlans.length ? (
                <ol className="ranking">
                  {singleStorePlans.map((plan, index) => {
                    const dates = plan.rows.flatMap((row) => (row.price ? [row.price.observedAt] : []));
                    return (
                      <li key={plan.chainId ?? plan.retailer} className={index === 0 ? "ranking-row best" : "ranking-row"}>
                        <span className="rank" aria-hidden="true">{index + 1}</span>
                        <ChainLogo chainId={plan.chainId} name={plan.retailer} />
                        <div className="plan-copy">
                          <strong>{plan.retailer}</strong>
                          <span>
                            {priceCoverage(plan.availableCount, cartLines.length)}
                            {plan.store ? ` · ${distanceLabel(plan.store.distanceKm)}` : ""}
                          </span>
                          {plan.missingCount ? <span className="missing-text">Fehlt: {missingTitles(plan.rows)}</span> : null}
                          {plan.staleCount ? <span className="warn-text">{plural(plan.staleCount, "Preis", "Preise")} älter als {STALE_AFTER_DAYS} Tage</span> : null}
                        </div>
                        <div className="ranking-price">
                          <span className="plan-total">{formatEuro(plan.total)}</span>
                          <ObservedRange values={dates} />
                        </div>
                      </li>
                    );
                  })}
                </ol>
              ) : (
                <p className="note">Für deine Artikel liegen bei Märkten in deiner Nähe noch keine Preisbeobachtungen vor.</p>
              )}
              {singleStorePlans.some((plan) => plan.missingCount) ? <p className="note">Fehlende Preise sind nicht eingerechnet.</p> : null}
            </div>

            {!splitLead && splitSavings > 0.004 && splitNames.length > 1 ? (
              <div className="surface-card split-card">
                <div className="plan-card plan-split">
                  <ArrowLeftRight size={20} aria-hidden="true" />
                  <div className="plan-copy">
                    <strong>{splitNames.join(" + ")}: {formatEuro(splitPlan.total)}</strong>
                    <span>{formatEuro(splitSavings)} gespart, {splitNames.length === 2 ? "zwei Wege" : `${splitNames.length} Wege`}</span>
                  </div>
                </div>
                <p className="kicker">Aufgeteilt auf {splitNames.join(" + ")}</p>
                <ul className="split-rows">
                  {splitPlan.rows.map((row) => (
                    <li key={row.product.id}>
                      <span>{row.quantity} × {displayTitle(row.product)}</span>
                      {row.price?.chainId ? (
                        <span className="split-store">
                          <ChainLogo chainId={row.price.chainId} size="md" labelled />
                          {formatEuro(row.lineTotal ?? 0)}
                        </span>
                      ) : <span className="muted">kein Preis</span>}
                    </li>
                  ))}
                </ul>
                <p className="note">Fahrtkosten und zusätzliche Einkaufszeit sind nicht eingerechnet.</p>
              </div>
            ) : null}

            {requiredApps.length ? (
              <p className="app-warning">
                <BadgePercent size={18} aria-hidden="true" />
                <span>Dieser Vergleich setzt {requiredApps.join(" und ")} voraus. Coupons vor dem Bezahlen prüfen und ggf. aktivieren.</span>
              </p>
            ) : null}
            <p className="note">Summen sind Schätzungen aus Preisbeobachtungen mit Datum. Artikel ohne Preis in deiner Nähe sind nicht eingerechnet.</p>
          </div>
        </div>
      )}
    </section>
  );
}
