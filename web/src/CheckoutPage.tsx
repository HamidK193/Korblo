import type { ReactNode } from "react";
import { ArrowLeft, BadgePercent, Share2, Trash2 } from "lucide-react";
import { chainName } from "./chains";
import { type BasketListParts, type BasketModel } from "./CartPanel";
import { AnswerCard, ListNote, PlanLines, SplitTip, routeUrl } from "./ListPlanView";
import type { ListPlan } from "./listPlan";
import { plural } from "./ui";

// Hauptknopf der Einkaufsansicht: Route zum ersten Markt des Plans (bei zwei Märkten der mit mehr Artikeln).
function routeAction(plan: ListPlan) {
  const storeId = plan.storeIds[0];
  if (!storeId) return undefined;
  const store = [...plan.completeMarkets, ...plan.partialMarkets].find((market) => market.storeId === storeId)?.store;
  return { label: `Route zu ${chainName(storeId)}`, href: routeUrl(store, storeId) };
}

// Einkaufsansicht wie „Meine Liste“ in der App: oben die Antwort aus dem Einkaufsplan, darunter
// die Artikel mit denselben Preisen; bei zwei Märkten nach Laden getrennt.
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
  const { cartLines, plan, loading, onChoose } = model;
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
          <span className="muted">{cartLines.length ? plural(cartLines.length, "Artikel", "Artikel") : "noch leer"}</span>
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
            <AnswerCard plan={plan} loading={loading} onChoose={onChoose} action={routeAction(plan)} />
            {loading ? null : <SplitTip plan={plan} onChoose={onChoose} />}
            {requiredApps.length ? (
              <p className="app-warning">
                <BadgePercent size={18} aria-hidden="true" />
                <span>Dieser Plan setzt {requiredApps.join(" und ")} voraus. Coupons vor dem Bezahlen prüfen und ggf. aktivieren.</span>
              </p>
            ) : null}
          </div>

          <div className="surface-card">
            <PlanLines plan={plan} grouped onQuantity={onQuantity} onRemove={onRemove} localOnlyIds={list?.localOnlyIds} />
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
