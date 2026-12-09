import type { ReactNode } from "react";
import { ArrowLeft, BadgePercent, Share2, Trash2 } from "lucide-react";
import { chainName } from "./chains";
import { basketCountText, type BasketListParts, type BasketModel } from "./CartPanel";
import { AnswerCard, ListNote, PlanLines, SplitTip, routeUrl } from "./ListPlanView";
import type { ListPlan } from "./listPlan";

// Hauptknopf der Einkaufsansicht: Route zum ersten Markt des Plans (bei mehreren Märkten der mit den meisten Artikeln).
// Ohne Filiale und ohne PLZ wüsste die Karte nicht, wo – dann erst die PLZ.
function routeAction(plan: ListPlan, near: string, onSetLocation: () => void) {
  const storeId = plan.storeIds[0];
  if (!storeId) return undefined;
  const store = [...plan.completeMarkets, ...plan.partialMarkets].find((market) => market.storeId === storeId)?.store;
  const href = routeUrl(store, storeId, near);
  return href
    ? { label: `Route zu ${chainName(storeId)}`, href }
    : { label: "PLZ eingeben für die Route", onClick: onSetLocation };
}

// Einkaufsansicht wie „Meine Liste“ in der App: oben die Antwort aus dem Einkaufsplan, darunter
// die Artikel mit denselben Preisen; bei zwei oder drei Märkten nach Laden getrennt.
export function CheckoutPage({ model, onShare, shareFeedback, routeNear, onSetLocation, onBack, onBrowse, onQuantity, onRemove, onClear, filters, list }: {
  model: BasketModel;
  onShare: () => void;
  shareFeedback: string;
  // „70173 Stuttgart“ für Routen ohne bekannte Filiale; leer ohne PLZ.
  routeNear: string;
  onSetLocation: () => void;
  onBack: () => void;
  onBrowse: () => void;
  onQuantity: (productId: string, delta: number) => void;
  onRemove: (productId: string) => void;
  onClear: () => void;
  filters: ReactNode;
  list?: BasketListParts;
}) {
  const { cartLines, plan, loading, onChoose, onOpenPlus, lineCount, pieceCount } = model;
  const requiredApps = Array.from(new Set(
    (plan?.items ?? [])
      .map((item) => item.observation?.requiresApp ? item.observation.appName ?? `${item.observation.retailer}-App` : null)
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
          <span className="muted">{lineCount ? basketCountText(lineCount, pieceCount) : "noch leer"}</span>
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

      {!plan && list?.hasExtras ? <div className="surface-card">{list.extras}</div> : null}
      {!plan ? (
        <div className="empty-card">
          <h2 className="display-title">Noch ist dein Korb leer</h2>
          <p>Leg Produkte in den Korb – Korblo rechnet aus, in welchem Markt dein Einkauf am günstigsten ist.</p>
          <button className="button button-primary" type="button" onClick={onBrowse}>Preise vergleichen</button>
        </div>
      ) : (
        <div className="checkout-grid">
          <div className="checkout-side">
            <AnswerCard plan={plan} loading={loading} onChoose={onChoose} onOpenPlus={onOpenPlus} action={routeAction(plan, routeNear, onSetLocation)} />
            {loading ? null : <SplitTip plan={plan} onChoose={onChoose} />}
            {requiredApps.length ? (
              <p className="app-warning">
                <BadgePercent size={18} aria-hidden="true" />
                <span>Dieser Plan setzt {requiredApps.join(" und ")} voraus. Coupons vor dem Bezahlen prüfen und ggf. aktivieren.</span>
              </p>
            ) : null}
          </div>

          <div className="surface-card">
            <PlanLines plan={plan} grouped near={routeNear} onQuantity={onQuantity} onRemove={onRemove} localOnlyIds={list?.localOnlyIds} />
            {list?.hasExtras ? list.extras : null}
            <button className="button button-text danger-text clear-basket" type="button" onClick={onClear}>
              <Trash2 size={16} aria-hidden="true" /> Warenkorb leeren
            </button>
            <ListNote plan={plan} />
            <small className="share-note">Beim Teilen sieht jede Person mit dem Link Produkte, Mengen und Rabattoptionen.</small>
          </div>
        </div>
      )}
    </section>
  );
}
