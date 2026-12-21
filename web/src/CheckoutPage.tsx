import { useLanguage } from "./locales/LanguageProvider";
import { useRef, useState, type ReactNode } from "react";
import { BadgePercent, ChevronDown, Ellipsis, Search } from "lucide-react";
import { basketCountText, type BasketListParts, type BasketModel } from "./CartPanel";
import { familyErrorText } from "./cloudLists";
import { chainName } from "./chains";
import { AnswerCard, MarketComparison, PlanLines, routeUrl } from "./ListPlanView";
import { ShareButton, TogetherLine } from "./ShareBasket";
import "./korb-profil.css";
import "./einkauf.css";

export type BasketView = "einkauf" | "favoriten";

export function CheckoutPage({ model, basketName, basketGroup, onShare, shareFeedback, together = [], shareHint, routeNear, onSetLocation, onManage, onScan, onCopy, onBrowse, onQuantity, onRemove, onClear, filters, list, view, onView, favorites, onStartShopping }: {
  model: BasketModel;
  basketName?: string;
  basketGroup?: string;
  // Knopf „Teilen“: öffnet das Blatt „Korb teilen“.
  onShare: () => void;
  shareFeedback: string;
  // Geteilter Korb: Namen der anderen Mitglieder („Gemeinsam mit Anna“).
  together?: string[];
  // Einmalige Hinweis-Karte „Zusammen einkaufen?“ (main.tsx entscheidet nach Artikelzahl, Teilen und Ausblenden).
  shareHint?: ReactNode;
  routeNear: string;
  onSetLocation: () => void;
  onManage: () => void;
  onScan: () => void;
  onCopy?: () => Promise<void>;
  onBrowse: () => void;
  onQuantity: (productId: string, delta: number) => void;
  onRemove: (productId: string) => void;
  onClear: () => void;
  filters: ReactNode;
  list?: BasketListParts;
  view: BasketView;
  onView: (view: BasketView) => void;
  favorites: ReactNode;
  onStartShopping: () => void;
}) {
  const { t, language } = useLanguage();
  const { cartLines, plan, loading, onChoose, onOpenPlus, lineCount, pieceCount } = model;
  const firstStore = plan?.storeIds[0];
  const store = plan && [...plan.completeMarkets, ...plan.partialMarkets].find((market) => market.storeId === firstStore)?.store;
  const route = firstStore ? routeUrl(store, firstStore, routeNear) : undefined;
  const menu = useRef<HTMLDetailsElement>(null);
  const [comparing, setComparing] = useState(false);
  const [choosingMarkets, setChoosingMarkets] = useState(false);
  const [copyStatus, setCopyStatus] = useState<{ pending: boolean; message: string }>({ pending: false, message: "" });
  async function copy() {
    if (!onCopy || copyStatus.pending) return;
    setCopyStatus({ pending: true, message: t("basket.copy.loading") });
    try {
      await onCopy();
      setCopyStatus({ pending: false, message: t("basket.copied") });
    } catch (error) {
      setCopyStatus({ pending: false, message: familyErrorText(error) });
    }
  }
  const run = (action: () => void) => {
    if (menu.current) menu.current.open = false;
    action();
  };
  const requiredApps = Array.from(new Set(
    (plan?.items ?? []).flatMap(({ observation }) => observation?.requiresApp ? [observation.appName ?? `${observation.retailer}-App`] : [])
  ));

  return (
    <section className="checkout korb-page korb-v3" aria-labelledby="checkout-title">
      <div className="checkout-head">
        <div className="checkout-title">
          <h1 id="checkout-title" className="display-title">
            <button className="korb-name-button" type="button" onClick={onManage} aria-label={t("basket.switch", { name: basketName || t("basket.browser") })}>
              <span>{basketName || t("nav.basket")}</span><ChevronDown size={20} aria-hidden="true" />
            </button>
          </h1>
          {basketName ? <span className="muted">{basketGroup || t("basket.personal")}</span> : null}
          {lineCount ? <span className="muted">{basketCountText(lineCount, pieceCount, language)}</span> : null}
        </div>
        <div className="checkout-head-actions">
          <ShareButton onClick={onShare} language={language} />
          <details ref={menu} className="basket-menu" onKeyDown={(event) => {
            if (event.key === "Escape" && menu.current?.open) {
              menu.current.open = false;
              menu.current.querySelector("summary")?.focus();
            }
          }}>
            <summary className="round-button" aria-label={t("basket.actions")}><Ellipsis size={22} aria-hidden="true" /></summary>
            <div className="surface-card basket-menu-actions">
              {onCopy ? <button type="button" disabled={copyStatus.pending} onClick={() => run(() => void copy())}>{t("basket.copy.shopping")}</button> : null}
              <button type="button" onClick={() => run(onScan)}>{t("basket.scan")}</button>
              <button type="button" onClick={() => run(() => setChoosingMarkets((open) => !open))}>{t("basket.stores")}</button>
              <button type="button" onClick={() => run(onSetLocation)}>{t("basket.map")}</button>
              {route && firstStore ? <a href={route} target="_blank" rel="noreferrer" onClick={() => { if (menu.current) menu.current.open = false; }}>{t("basket.route", { store: chainName(firstStore) })}</a> : null}
              {plan?.storeIds.length && !loading ? <button type="button" onClick={() => run(() => setComparing(true))}>{t("basket.compare")}</button> : null}
              {cartLines.length ? <button className="danger-text" type="button" onClick={() => run(onClear)}>{t("basket.clear")}</button> : null}
            </div>
          </details>
        </div>
      </div>
      <TogetherLine names={together} className="korb-together" />
      <div className="korb-switch" role="group" aria-label={t("basket.view")}>
        <button type="button" aria-pressed={view === "einkauf"} onClick={() => onView("einkauf")}>{t("profile.shopping")}</button>
        <button type="button" aria-pressed={view === "favoriten"} onClick={() => onView("favoriten")}>{t("basket.favorites")}</button>
      </div>
      {choosingMarkets ? filters : null}
      {shareFeedback ? <p className="share-feedback korb-hint" role="status">{shareFeedback}</p> : null}
      {copyStatus.message ? <p className="korb-hint note" role="status">{copyStatus.message}</p> : null}
      {view === "favoriten" ? favorites : (
        <>
          {list?.bar}
          {plan ? (
            <>
              <AnswerCard plan={plan} loading={loading} compact onChoose={onChoose} action={{ label: t("basket.shop"), onClick: onStartShopping }} />
              {/* Nur eine Hinweis-Karte je Seite: nicht neben Coupon-Hinweis oder Rückmeldung. */}
              {shareHint && !requiredApps.length && !shareFeedback && !copyStatus.message ? shareHint : null}
              {requiredApps.length ? (
                <p className="app-warning korb-hint">
                  <BadgePercent size={18} aria-hidden="true" />
                  <span>{t("basket.coupons", { apps: new Intl.ListFormat(language).format(requiredApps) })}</span>
                </p>
              ) : null}
              <div className="surface-card korb-items" aria-label={t("basket.items")}>
                <PlanLines plan={plan} compact onQuantity={onQuantity} onRemove={onRemove} localOnlyIds={list?.localOnlyIds} byOthers={list?.byOthers} />
              </div>
            </>
          ) : !list?.hasExtras ? (
            <div className="empty-card korb-empty">
              <h2 className="display-title">{t("basket.empty")}</h2>
              <p>{t("basket.empty.hint")}</p>
              <button className="button button-primary" type="button" onClick={onBrowse}>
                <Search size={17} aria-hidden="true" /> {t("basket.search")}
              </button>
            </div>
          ) : null}
          {list?.hasExtras ? <div className="surface-card">{list.extras}</div> : null}
        </>
      )}
      {comparing && plan ? <MarketComparison plan={plan} onChoose={onChoose} onOpenPlus={onOpenPlus} onClose={() => setComparing(false)} /> : null}
    </section>
  );
}
