import type { ReactNode } from "react";
import { ArrowLeft, BadgePercent, ListChecks, Search, Share2, ShoppingBasket, Trash2 } from "lucide-react";
import { chainName } from "./chains";
import { basketCountText, type BasketListParts, type BasketModel } from "./CartPanel";
import { AnswerCard, ListNote, PlanLines, SplitTip, routeUrl } from "./ListPlanView";
import type { ListPlan } from "./listPlan";
import "./korb-profil.css";
import "./einkauf.css";

export type BasketView = "einkauf" | "favoriten";

// Knopf zum Einkaufsmodus, wie in der Android-App („Einkaufen bei Rewe“).
export function shoppingLabel(plan: ListPlan) {
  if (plan.mode === "split" && plan.storeIds.length > 1) return `Einkaufen in ${plan.storeIds.length} Märkten`;
  const names = plan.storeIds.map(chainName).join(" + ");
  return names ? `Einkaufen bei ${names}` : "Einkaufen";
}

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

// Korb wie in der App (docs/APP_ABGLEICH.md, „Korb“): oben der Einkaufsplan (wo ist der Korb am günstigsten),
// darunter die Artikel mit Menge; Aktionen „Märkte vergleichen“ (in der Plan-Karte) und „Korb teilen“.
// Bei zwei oder drei Märkten stehen die Artikel nach Laden getrennt.
export function CheckoutPage({ model, onShare, shareFeedback, routeNear, onSetLocation, onBack, onBrowse, onQuantity, onRemove, onClear, filters, list, view, onView, favorites, onStartShopping }: {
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
  // Umschalter „Einkauf · Favoriten“ (wie in der Android-App).
  view: BasketView;
  onView: (view: BasketView) => void;
  favorites: ReactNode;
  onStartShopping: () => void;
}) {
  const { cartLines, plan, loading, onChoose, onOpenPlus, lineCount, pieceCount } = model;
  const requiredApps = Array.from(new Set(
    (plan?.items ?? [])
      .map((item) => item.observation?.requiresApp ? item.observation.appName ?? `${item.observation.retailer}-App` : null)
      .filter((app): app is string => Boolean(app))
  ));

  return (
    <section className="checkout korb-page" aria-labelledby="checkout-title">
      <div className="checkout-head">
        <button className="round-button" type="button" onClick={onBack} aria-label="Zurück zur Startseite">
          <ArrowLeft size={20} aria-hidden="true" />
        </button>
        <div className="checkout-title">
          <h1 id="checkout-title" className="display-title">Korb</h1>
          {lineCount ? <span className="muted">{basketCountText(lineCount, pieceCount)}</span> : null}
        </div>
      </div>
      <div className="korb-switch" role="group" aria-label="Ansicht im Korb">
        <button type="button" aria-pressed={view === "einkauf"} onClick={() => onView("einkauf")}>Einkauf</button>
        <button type="button" aria-pressed={view === "favoriten"} onClick={() => onView("favoriten")}>Favoriten</button>
      </div>
      {view === "favoriten" ? favorites : (
      <>
      {list?.bar}
      {shareFeedback ? <p className="share-feedback korb-hint" role="status">{shareFeedback}</p> : null}

      {!plan && list?.hasExtras ? <div className="surface-card">{list.extras}</div> : null}
      {!plan ? (
        <div className="empty-card korb-empty">
          <span className="korb-empty-icon" aria-hidden="true"><ShoppingBasket size={28} /></span>
          <h2 className="display-title">Dein Korb ist leer</h2>
          <p>Leg Produkte in den Korb. Korblo zeigt dir, wo dein Einkauf am günstigsten ist.</p>
          <button className="button button-primary" type="button" onClick={onBrowse}>
            <Search size={17} aria-hidden="true" /> Zur Suche
          </button>
        </div>
      ) : (
        <div className="checkout-grid">
          <div className="checkout-side">
            <AnswerCard plan={plan} loading={loading} onChoose={onChoose} onOpenPlus={onOpenPlus} action={routeAction(plan, routeNear, onSetLocation)} />
            {loading ? null : (
              <button className="button button-primary korb-start" type="button" onClick={onStartShopping}>
                <ListChecks size={18} aria-hidden="true" /> {shoppingLabel(plan)}
              </button>
            )}
            {loading ? null : <SplitTip plan={plan} onChoose={onChoose} />}
            {requiredApps.length ? (
              <p className="app-warning korb-hint">
                <BadgePercent size={18} aria-hidden="true" />
                <span>Braucht {requiredApps.join(" und ")}. Coupons vor dem Bezahlen aktivieren.</span>
              </p>
            ) : null}
            {cartLines.length ? filters : null}
          </div>

          <div className="surface-card korb-items" aria-labelledby="korb-items-title">
            {/* Wie in den Apps (W-G): direkt über dem ersten Artikel links die Zahl, rechts „Korb leeren“ –
                ohne Rückfrage, danach „Rückgängig“. */}
            <div className="korb-items-head">
              <h2 id="korb-items-title" className="kicker">{basketCountText(lineCount, pieceCount)}</h2>
              <button className="button button-text danger-text" type="button" onClick={onClear}>
                <Trash2 size={16} aria-hidden="true" /> Korb leeren
              </button>
            </div>
            <PlanLines plan={plan} grouped near={routeNear} onQuantity={onQuantity} onRemove={onRemove} localOnlyIds={list?.localOnlyIds} />
            {list?.hasExtras ? list.extras : null}
            <div className="korb-actions">
              <button className="button button-outline" type="button" onClick={onShare}
                title="Wer den Link hat, sieht Produkte, Mengen und Rabattoptionen.">
                <Share2 size={17} aria-hidden="true" /> Korb teilen
              </button>
            </div>
            <ListNote plan={plan} />
          </div>
        </div>
      )}
      </>
      )}
    </section>
  );
}
