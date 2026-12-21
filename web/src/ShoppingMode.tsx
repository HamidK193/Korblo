import { useLanguage } from "./locales/LanguageProvider";
import { categoryLabelFromId, localizedPackage } from "./locales/catalogLabels";
import { useEffect } from "react";
import { ArrowLeft, Check, CircleCheckBig } from "lucide-react";
import { categories } from "./data";
import { chainName } from "./chains";
import { NBSP, formatEuro } from "./format";
import { itemsByStore, type ListPlan, type PlanItem } from "./listPlan";
import { storeStep } from "./ListPlanView";
import { displayTitle } from "./productTitle";
import { byCategory, type TripSummary } from "./shopping";
import { numberMessage } from "./locales/messages";
import { ChainLogo, ObservedDate, ProductVisual } from "./ui";
import "./einkauf.css";

const categoryOrder = categories.map((category) => category.id);

// Bildschirm im Markt anlassen (Wake Lock, wo der Browser es kann; sonst still ohne).
function useKeepAwake() {
  useEffect(() => {
    let lock: { release: () => Promise<void> } | undefined;
    let cancelled = false;
    const request = async () => {
      try {
        const wakeLock = (navigator as Navigator & { wakeLock?: { request: (type: "screen") => Promise<{ release: () => Promise<void> }> } }).wakeLock;
        const next = await wakeLock?.request("screen");
        if (cancelled) void next?.release();
        else lock = next;
      } catch {
        // z. B. Akku-Sparmodus: dann eben ohne
      }
    };
    const onVisible = () => { if (document.visibilityState === "visible") void request(); };
    void request();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisible);
      void lock?.release().catch(() => undefined);
    };
  }, []);
}

function ShoppingRow({ item, checked, onToggle }: { item: PlanItem; checked: boolean; onToggle: () => void }) {
  const { t } = useLanguage();
  const { product, observation, quantity } = item;
  const title = displayTitle(product);
  const size = localizedPackage(t, product.packageSize);
  return (
    <li>
      <button type="button" role="checkbox" aria-checked={checked} className={checked ? "shop-row done" : "shop-row"} onClick={onToggle}>
        <span className="shop-check" aria-hidden="true">{checked ? <Check size={18} /> : null}</span>
        <span className="shop-row-visual"><ProductVisual product={product} iconSize={20} /></span>
        <span className="shop-row-copy">
          <strong>{quantity}{NBSP}× {title}{size ? <span className="muted">{NBSP}· {size}</span> : null}</strong>
          <small className={observation ? "muted" : "warn-text"}>
            {observation ? (observation.chainId ? chainName(observation.chainId) : observation.retailer) : t("basket.prices.missing")}
          </small>
        </span>
        <span className="shop-row-price">
          <strong>{item.lineTotal !== undefined ? formatEuro(item.lineTotal) : "–"}</strong>
          {observation ? <ObservedDate value={observation.observedAt} /> : null}
        </span>
      </button>
    </li>
  );
}

function ByCategory({ items, checked, onToggle }: { items: PlanItem[]; checked: string[]; onToggle: (productId: string) => void }) {
  const { t } = useLanguage();
  return (
    <>
      {byCategory(items, categoryOrder).map((group) => (
        <div key={group.category} className="shop-group">
          <h3 className="kicker">{categoryLabelFromId(t, group.category)}</h3>
          <ul className="shop-rows">
            {group.items.map((item) => (
              <ShoppingRow key={item.productId} item={item} checked={checked.includes(item.productId)} onToggle={() => onToggle(item.productId)} />
            ))}
          </ul>
        </div>
      ))}
    </>
  );
}

// Einkaufen im Markt (wie mobile/src/app/einkaufsmodus.tsx): derselbe Plan wie im Korb. Bei mehreren Märkten
// nach Laden getrennt („Zuerst Lidl“, „Dann Rewe“), darin nach Gang. Abhaken per Tippen; der Bildschirm bleibt an.
export function ShoppingMode({ plan, checked, onToggle, onFinish, onBack }: {
  plan: ListPlan;
  checked: string[];
  onToggle: (productId: string) => void;
  onFinish: () => void;
  onBack: () => void;
}) {
  const { t } = useLanguage();
  useKeepAwake();
  const done = plan.items.filter((item) => checked.includes(item.productId)).length;
  const names = plan.storeIds.map(chainName).join(" + ");
  const sections = plan.mode === "split" ? itemsByStore(plan) : undefined;
  const withoutPrice = plan.strategy === "cheapest" ? plan.items.filter((item) => !item.observation) : [];
  const ungroupedItems = withoutPrice.length ? plan.items.filter((item) => item.observation) : plan.items;
  const demo = plan.items.some((item) => item.observation?.source === "demo");

  return (
    <section className="shopping" aria-labelledby="shopping-title">
      <div className="checkout-head">
        <button className="round-button" type="button" onClick={onBack} aria-label={t("basket.back")}>
          <ArrowLeft size={20} aria-hidden="true" />
        </button>
        {names ? <span className="shopping-logos">{plan.storeIds.slice(0, 3).map((id) => <ChainLogo key={id} chainId={id} size="md" />)}</span> : null}
        <div className="checkout-title">
          <h1 id="shopping-title" className="display-title">{names ? t("basket.shop.at", { names }) : t("basket.shop")}</h1>
          <span className="muted">{t("shopping.checked", { done, total: plan.items.length })}{plan.storeIds.length ? ` · ${t(plan.complete ? "basket.prices.approx" : "basket.prices.subtotalApprox")} ${formatEuro(plan.total)}` : ""}</span>
        </div>
      </div>
      <div className="shop-progress" role="progressbar" aria-label={t("shopping.progress")} aria-valuemin={0} aria-valuemax={plan.items.length} aria-valuenow={done}>
        <span style={{ width: `${plan.items.length ? (done / plan.items.length) * 100 : 0}%` }} />
      </div>
      {sections ? sections.map(({ storeId, items }, index, all) => {
        const sum = items.reduce((total, item) => total + (item.lineTotal ?? 0), 0);
        const open = items.filter((item) => !checked.includes(item.productId)).length;
        return (
          <div key={storeId} className="shop-store">
            <h2 className="shop-store-head">
              <ChainLogo chainId={storeId} size="md" />
              <span>
                <strong>{storeStep(index, all.length, t)} {chainName(storeId)}</strong>
                <small>{numberMessage(t, "basket.items.one", "basket.items.other", items.length)} · {t("basket.prices.approx")} {formatEuro(sum)}{open === 0 ? ` · ${t("shopping.checked.short")}` : ""}</small>
              </span>
            </h2>
            <ByCategory items={items} checked={checked} onToggle={onToggle} />
          </div>
        );
      }) : <ByCategory items={ungroupedItems} checked={checked} onToggle={onToggle} />}
      {withoutPrice.length ? (
        <div className="shop-store">
          <h2 className="shop-store-head"><strong>{t("basket.without.price")}</strong></h2>
          <ByCategory items={withoutPrice} checked={checked} onToggle={onToggle} />
        </div>
      ) : null}
      <p className="note">
        {t(demo ? "shopping.estimate.demo" : "shopping.estimate")}
        {" "}{t("detail.price.branch")}
      </p>
      <div className="shopping-foot">
        <button className="button button-primary" type="button" onClick={onFinish}>
          {done > 0 ? t("shopping.finish.count", { count: done }) : t("shopping.finish")}
        </button>
      </div>
    </section>
  );
}

// „Einkauf erledigt!“ (wie mobile/src/app/einkauf-fertig.tsx), ohne Ersparnis-Schätzung.
export function TripDone({ trip, remaining, onDone }: { trip: TripSummary; remaining: number; onDone: () => void }) {
  const { t } = useLanguage();
  return (
    <section className="trip-done" aria-labelledby="trip-done-title">
      <span className="trip-done-icon" aria-hidden="true"><CircleCheckBig size={44} /></span>
      <h1 id="trip-done-title" className="display-title">{t("shopping.done.title")}</h1>
      <p className="trip-done-stores">
        {trip.storeIds.map((id) => <ChainLogo key={id} chainId={id} size="sm" />)}
        <span>{trip.storeIds.map(chainName).join(" + ")}</span>
      </p>
      <div className="surface-card trip-done-card">
        <p><span>{t("shopping.items")}</span><strong>{trip.itemCount}</strong></p>
        <p><span>{t("shopping.estimate.title")}</span><strong>{trip.unpricedCount < trip.itemCount ? `${t("basket.prices.approx")} ${formatEuro(trip.total)}` : t("basket.prices.missing")}</strong></p>
        <p className="note">
          {t("shopping.estimate.receipt")}
          {trip.unpricedCount > 0 ? ` ${t(trip.unpricedCount === 1 ? "shopping.estimate.excluded.one" : "shopping.estimate.excluded.other", { items: numberMessage(t, "basket.items.one", "basket.items.other", trip.unpricedCount) })}` : ""}
        </p>
      </div>
      <button className="button button-primary" type="button" onClick={onDone}>
        {remaining > 0 ? t("shopping.remaining", { items: numberMessage(t, "basket.items.one", "basket.items.other", remaining) }) : t("common.done")}
      </button>
    </section>
  );
}
