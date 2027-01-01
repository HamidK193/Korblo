import { basicPriceNote } from "./basicProducts";
import { isBrowserBasicId } from "./listIds";
import { useEffect, useRef, useState } from "react";
import { ArrowLeftRight, ChevronRight, Loader2, Minus, Navigation, Plus, ShieldCheck, Trash2, X } from "lucide-react";
import { chainName } from "./chains";
import { NBSP, formatEuro, formatPackageSize } from "./format";
import { coverageText, itemsByStore, planHeadline, type ListPlan, type MarketOption, type PlanChoice, type PlanItem, type StoreId } from "./listPlan";
import { cleanDisplayName, displayTitle } from "./productTitle";
import type { StoreInfo } from "./stores";
import { ChainLogo, ObservedDate, ObservedRange, ProductVisual, plural } from "./ui";

// Korb nach docs/LISTE_PLAN.md: eine Antwort-Karte, ein leiser Tipp für zwei (mit Plus drei) Märkte,
// schlanke Zeilen, ein Hinweis unter den Artikeln und der Marktvergleich als Blatt. Alles liest denselben Einkaufsplan.

import { distanceLabel } from "./basketText";

export { distanceLabel };

// Route zur Filiale (Google Maps, im Browser und auf jedem Telefon nutzbar);
// ohne bekannte Filiale sucht die Karte die Kette am Ort („Lidl 70173 Stuttgart“).
// Ohne Filiale und ohne Ort gibt es keinen sinnvollen Link: dann undefined.
export function routeUrl(store: StoreInfo | undefined, storeId: StoreId, near = "") {
  if (store) return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${store.lat},${store.lon}`)}`;
  const place = near.trim();
  return place ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${chainName(storeId)} ${place}`)}` : undefined;
}

const nameOfIn = (plan: ListPlan) => (productId: string) => {
  const item = plan.items.find((entry) => entry.productId === productId);
  return item ? displayTitle(item.product) : productId;
};

function marketOf(plan: ListPlan, storeId: StoreId): MarketOption | undefined {
  return [...plan.completeMarkets, ...plan.partialMarkets].find((market) => market.storeId === storeId);
}

// Antwort-Karte: Markt, Summe, wie vollständig, Abstand zum nächsten Markt, ein Hauptknopf.
export function AnswerCard({ plan, loading, action, onChoose, onOpenPlus, compact = false }: {
  plan: ListPlan;
  loading: boolean;
  compact?: boolean;
  // Hauptknopf: im Korb „Einkaufen bei Lidl“, in der Einkaufsansicht die Route.
  action?: { label: string; onClick?: () => void; href?: string };
  onChoose: (choice: PlanChoice) => void;
  // Plus-Seite (Hinweis „Mit Plus: auf drei Märkte aufteilen“ im Vergleich).
  onOpenPlus?: () => void;
}) {
  const [comparing, setComparing] = useState(false);
  const singleStore = plan.strategy === "single" || plan.strategy === "store";
  const purchaseModes = (
    <div className="answer-modes" role="group" aria-label="Einkauf planen">
      <button type="button" aria-pressed={singleStore} onClick={() => onChoose({ kind: "single" })}>
        Ein Laden
      </button>
      <button type="button" aria-pressed={plan.strategy === "cheapest"} onClick={() => onChoose({ kind: "cheapest" })}>
        Günstigster Preis je Artikel
      </button>
    </div>
  );
  if (loading) {
    return (
      <div className="plan-card answer-card" role="status">
        <strong className="answer-loading"><Loader2 size={18} aria-hidden="true" /> Preise werden geladen …</strong>
      </div>
    );
  }
  if (!plan.storeIds.length) {
    return (
      <div className="plan-card answer-card">
        {purchaseModes}
        <p className="note">Für deine Artikel liegen in deinen Märkten noch keine Preisbeobachtungen vor.</p>
        {action?.onClick ? <button className="button button-primary button-block" type="button" onClick={action.onClick}>{action.label}</button> : null}
      </div>
    );
  }

  const split = plan.mode === "split";
  // Fehlen Artikel, ist der Markt nicht „am günstigsten“, sondern der mit den meisten Artikeln (X4).
  const lead = planHeadline(plan);
  const names = plan.storeIds.map(chainName).join(" + ");
  const store = split ? undefined : marketOf(plan, plan.storeIds[0])?.store;
  const coverage = coverageText(plan, nameOfIn(plan));
  const runner = plan.runnerUp;
  const runnerText = runner
    ? runner.difference > 0.004
      ? `${chainName(runner.storeId)} wäre ${formatEuro(runner.difference)} teurer`
      : runner.difference < -0.004
        ? `${chainName(runner.storeId)} wäre ${formatEuro(-runner.difference)} günstiger`
        : `${chainName(runner.storeId)} kostet gleich viel`
    : plan.strategy === "split3" && plan.three
      ? plan.three.saving > 0.004
        ? `${formatEuro(plan.three.saving)} günstiger als ein Markt, dafür drei Wege`
        : plan.three.extraSaving > 0.004
          ? `${formatEuro(plan.three.extraSaving)} günstiger als zwei Märkte, dafür drei Wege`
          : "Erst drei Märkte haben alles, dafür drei Wege"
      : plan.strategy === "split" && plan.split
        ? plan.split.saving > 0.004 ? `${formatEuro(plan.split.saving)} günstiger als ein Markt, dafür zwei Wege` : "Kein Markt hat alles, dafür zwei Wege"
        : undefined;
  const dates = plan.items.flatMap((item) => (item.observation ? [item.observation.observedAt] : []));

  return (
    <div className="plan-card answer-card">
      {purchaseModes}
      <p className="kicker">{lead}</p>
      <div className="answer-main">
        <span className="answer-market">
          <span className="answer-logos">
            {plan.storeIds.slice(0, 3).map((id) => <ChainLogo key={id} chainId={id} size={split ? "md" : "lg"} />)}
          </span>
          <span className="plan-copy">
            <strong>{names}</strong>
            {store ? <span>{distanceLabel(store.distanceKm)}</span> : null}
          </span>
        </span>
        <span className="answer-total">
          <span className="plan-total">
            <small>{plan.complete ? "ca." : "Teilsumme ca."}</small>{" "}
            <span>{formatEuro(plan.total)}</span>
          </span>
          <ObservedRange values={dates} />
        </span>
      </div>
      <div className="answer-facts">
        {singleStore && !plan.completeMarkets.length ? (
          <strong>Kein Laden mit Preisen für alle Artikel</strong>
        ) : null}
        <span className={plan.complete ? undefined : "warn-text"}>{coverage}</span>
        {!compact && runnerText ? <span>{runnerText}</span> : null}
      </div>
      {action ? (
        action.href ? (
          <a className="button button-primary button-block" href={action.href} target="_blank" rel="noreferrer">
            <Navigation size={17} aria-hidden="true" /> {action.label}
          </a>
        ) : (
          <button className="button button-primary button-block" type="button" onClick={action.onClick}>{action.label}</button>
        )
      ) : null}
      {!compact ? <div className="answer-links">
        <button className="answer-link" type="button" onClick={() => setComparing(true)}>
          Märkte vergleichen <ChevronRight size={16} aria-hidden="true" />
        </button>
        {plan.chosen ? (
          <button className="answer-link quiet" type="button" onClick={() => onChoose({ kind: "auto" })}>Automatisch wählen</button>
        ) : null}
      </div> : null}
      {comparing ? <MarketComparison plan={plan} onChoose={onChoose} onOpenPlus={onOpenPlus} onClose={() => setComparing(false)} /> : null}
    </div>
  );
}

// Leiser Vorschlag, wenn zwei Märkte spürbar sparen (ab SPLIT_TIP_MIN); mit Plus nennt er drei Märkte,
// wenn sie sich lohnen.
export function SplitTip({ plan, onChoose }: { plan: ListPlan; onChoose: (choice: PlanChoice) => void }) {
  const tip = plan.threeTip ?? plan.splitTip;
  if (!tip) return null;
  const three = plan.threeTip !== undefined;
  const names = tip.storeIds.map(chainName).join(" + ");
  return (
    <button className="split-tip" type="button" onClick={() => onChoose({ kind: three ? "split3" : "split" })}
      title={`Teilt deinen Einkauf auf diese ${three ? "drei" : "zwei"} Märkte auf`}>
      <ArrowLeftRight size={17} aria-hidden="true" />
      <span>Tipp: {names} sparen {formatEuro(tip.saving)} mehr</span>
      <ChevronRight size={16} aria-hidden="true" />
    </button>
  );
}

// Eine schlanke Zeile: „2 × Spaghetti · 500 g“, darunter der Artikel im Markt, rechts die Summe, klein das Datum.
export function PlanLine({ item, plan, onQuantity, onRemove, localOnly = false, compact = false, by }: {
  item: PlanItem;
  plan: ListPlan;
  onQuantity: (productId: string, delta: number) => void;
  onRemove: (productId: string) => void;
  localOnly?: boolean;
  compact?: boolean;
  // Geteilter Korb: Name, wenn jemand anderes den Artikel hinzugefügt hat („von Anna“).
  by?: string;
}) {
  const touchOrigin = useRef<{ x: number; y: number } | null>(null);
  const { product, observation, quantity } = item;
  const title = displayTitle(product);
  const size = formatPackageSize(product.packageSize);
  // Basics: Preis umgerechnet auf die Vergleichsmenge, nicht der Packungspreis.
  const browserBasic = isBrowserBasicId(product.id);
  const sizeText = browserBasic && size ? `Vergleichsmenge ${size}` : size && product.basicType ? basicPriceNote(size, observation) : size;
  const offer = observation?.productName ? cleanDisplayName(observation.productName, product.packageSize) : undefined;
  const offerName = offer && offer !== title && offer !== product.name ? offer : undefined;
  const planStore = plan.storeIds[0];
  const detail = observation
    ? plan.mode === "split"
      ? [item.storeId ? chainName(item.storeId) : undefined, offerName].filter(Boolean).join(": ")
      : offerName ?? (quantity > 1 ? `je ${formatEuro(observation.price)}` : undefined)
    : item.elsewhere?.chainId
      ? `${planStore && plan.mode === "store" ? `Bei ${chainName(planStore)} kein Preis` : "Kein Preis"} · ${chainName(item.elsewhere.chainId)} ${formatEuro(item.elsewhere.price)}`
      : "Kein Preis bekannt";
  const dated = observation ?? item.elsewhere;
  return (
    <li className={compact ? "basket-line basket-line-compact" : "basket-line"}
      onTouchStart={compact ? (event) => {
        if (event.touches.length !== 1 || (event.target instanceof Element && event.target.closest("button"))) return;
        const { clientX, clientY } = event.touches[0];
        touchOrigin.current = { x: clientX, y: clientY };
      } : undefined}
      onTouchCancel={compact ? () => { touchOrigin.current = null; } : undefined}
      onTouchEnd={compact ? (event) => {
        const origin = touchOrigin.current;
        touchOrigin.current = null;
        const touch = event.changedTouches[0];
        if (origin && touch && origin.x - touch.clientX > 80 && Math.abs(origin.y - touch.clientY) < 30) onRemove(product.id);
      } : undefined}>
      <span className="basket-line-visual"><ProductVisual product={product} iconSize={26} /></span>
      <div className="basket-line-copy">
        <div className="basket-line-head">
          <strong>{compact ? null : `${quantity}${NBSP}× `}{title}{sizeText && !browserBasic ? <span className="muted">{NBSP}· {sizeText}</span> : null}</strong>
          <span className="basket-line-total">{item.lineTotal !== undefined ? formatEuro(item.lineTotal) : "–"}</span>
        </div>
        {browserBasic && sizeText ? <small className="muted">{sizeText}</small> : null}
        <div className="card-meta">
          <span className={observation ? undefined : "warn-text"}>
            {compact && observation && plan.mode !== "split" ? null : detail}
            {by ? <span className="line-by">{compact && observation && plan.mode !== "split" ? "" : " · "}von {by}</span> : null}
          </span>
          {dated ? <ObservedDate value={dated.observedAt} /> : null}
        </div>
        {localOnly || browserBasic ? <span className="tag tag-local">nur in diesem Browser</span> : null}
        <div className="basket-line-actions">
          <div className="stepper" role="group" aria-label={`Menge ${title}`}>
            <button type="button" onClick={() => onQuantity(product.id, -1)} aria-label={quantity === 1 ? `${title} aus dem Korb nehmen` : `Eins weniger ${title}`}>
              <Minus size={14} aria-hidden="true" />
            </button>
            <span>{quantity}</span>
            <button type="button" onClick={() => onQuantity(product.id, 1)} aria-label={`Eins mehr ${title}`}>
              <Plus size={14} aria-hidden="true" />
            </button>
          </div>
          {!compact ? <button className="icon-button" type="button" onClick={() => onRemove(product.id)} aria-label={`${title} aus dem Korb nehmen`} title="Aus dem Korb nehmen">
            <Trash2 size={16} aria-hidden="true" />
          </button> : null}
        </div>
      </div>
    </li>
  );
}

// Ein Hinweis unter den Artikeln statt Schildern an jeder Zeile.
export function ListNote({ plan }: { plan?: ListPlan }) {
  const demo = plan?.items.some((item) => (item.observation ?? item.elsewhere)?.source.startsWith("Demo"));
  return (
    <p className="trust-note korb-hint">
      <ShieldCheck size={16} aria-hidden="true" />
      <span>{demo ? "Einige Preise sind Beispielpreise. " : ""}Preise sind Beobachtungen mit Datum, im Markt kann es abweichen.</span>
    </p>
  );
}

// Märkte vergleichen: vollständige Märkte nach Summe, Märkte mit Lücken getrennt, Aufteilung auf
// zwei Märkte nur, wenn sie alles abdeckt, auf drei nur mit Plus (Regel 6a). Antippen wählt den Markt für diesen Korb.
export function MarketComparison({ plan, onChoose, onOpenPlus, onClose }: {
  plan: ListPlan;
  onChoose: (choice: PlanChoice) => void;
  onOpenPlus?: () => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (dialog && !dialog.open) dialog.showModal();
    return () => opener?.focus();
  }, []);

  const nameOf = nameOfIn(plan);
  const count = plan.items.length;
  const choose = (choice: PlanChoice) => {
    // Bei einem vollständigen Korb bleibt der beste Laden auch die automatische Wahl.
    onChoose(choice.kind === "store" && choice.storeId === plan.completeMarkets[0]?.storeId ? { kind: "auto" } : choice);
    ref.current?.close();
  };
  const selected = (storeId: StoreId) => plan.mode === "store" && plan.storeIds[0] === storeId;

  const marketRow = (option: MarketOption) => {
    const missing = option.missingProductIds;
    const meta = option.complete
      ? [option.store ? distanceLabel(option.store.distanceKm) : undefined, selected(option.storeId) ? "gewählt" : undefined].filter(Boolean).join(" · ")
      : `${option.availableCount} von ${count} · ${missing.length === 1 ? `${nameOf(missing[0])} fehlt` : `${missing.length} Artikel fehlen`}`;
    return (
      <li key={option.storeId}>
        <button className={selected(option.storeId) ? "market-choice selected" : "market-choice"} type="button" aria-pressed={selected(option.storeId)}
          onClick={() => choose({ kind: "store", storeId: option.storeId })}>
          <span className="market-radio" aria-hidden="true" />
          <ChainLogo chainId={option.storeId} />
          <span className="plan-copy">
            <strong>{chainName(option.storeId)}</strong>
            {meta ? <span className={option.complete ? undefined : "warn-text"}>{meta}</span> : null}
          </span>
          <span className="market-amount">
            <span className={option.complete ? "plan-total" : "plan-total muted"}>{formatEuro(option.total)}</span>
            {option.complete ? null : <small>unvollständig</small>}
          </span>
        </button>
      </li>
    );
  };

  const split = plan.split;
  const three = plan.three;
  const selectedSplit = plan.strategy === "split";
  const selectedThree = plan.strategy === "split3";
  const teaser = plan.threeTeaser;
  const teaserText = teaser
    ? `Mit Plus: auf drei Märkte aufteilen, ${teaser.extraSaving > 0.004 ? `${formatEuro(teaser.extraSaving)} günstiger` : "dann hat jeder Artikel einen Preis"}`
    : undefined;
  return (
    <dialog ref={ref} className="sheet" aria-labelledby="compare-title" onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) ref.current?.close();
      }}>
      <div className="sheet-body">
        <div className="sheet-top">
          <button className="round-button" type="button" onClick={() => ref.current?.close()} aria-label="Schließen">
            <X size={20} aria-hidden="true" />
          </button>
        </div>
        <h2 id="compare-title" className="display-title sheet-title">Wo ist dein Korb am günstigsten?</h2>
        {plan.completeMarkets.length ? (
          <>
            <p className="kicker">Alle Artikel da</p>
            <ul className="market-choices">{plan.completeMarkets.map(marketRow)}</ul>
          </>
        ) : (
          <p className="note">Kein Markt hat Preise für alle deine Artikel.</p>
        )}
        {plan.partialMarkets.length ? (
          <>
            <p className="kicker">Nicht alles da</p>
            <ul className="market-choices">{plan.partialMarkets.map(marketRow)}</ul>
          </>
        ) : null}
        {split ? (
          <>
            <p className="kicker">Auf zwei Märkte aufteilen</p>
            <ul className="market-choices">
              <li>
                <button className={selectedSplit ? "market-choice selected" : "market-choice"} type="button" aria-pressed={selectedSplit}
                  onClick={() => choose({ kind: "split" })}>
                  <span className="market-radio" aria-hidden="true" />
                  <span className="answer-logos">{split.storeIds.map((id) => <ChainLogo key={id} chainId={id} size="md" />)}</span>
                  <span className="plan-copy">
                    <strong>{split.storeIds.map(chainName).join(" + ")}</strong>
                    <span className="saving-text">{split.saving > 0.004 ? `${formatEuro(split.saving)} günstiger, dafür zwei Wege` : "Alle Artikel in zwei Märkten"}</span>
                  </span>
                  <span className="plan-total">{formatEuro(split.total)}</span>
                </button>
              </li>
            </ul>
          </>
        ) : null}
        {three ? (
          <>
            <p className="kicker">Auf drei Märkte aufteilen</p>
            <ul className="market-choices">
              <li>
                <button className={selectedThree ? "market-choice selected" : "market-choice"} type="button" aria-pressed={selectedThree}
                  onClick={() => choose({ kind: "split3" })}>
                  <span className="market-radio" aria-hidden="true" />
                  <span className="answer-logos">{three.storeIds.map((id) => <ChainLogo key={id} chainId={id} size="md" />)}</span>
                  <span className="plan-copy">
                    <strong>{three.storeIds.map(chainName).join(" + ")}</strong>
                    <span className="saving-text">
                      {three.extraSaving > 0.004 ? `${formatEuro(three.extraSaving)} günstiger als zwei Märkte, dafür drei Wege` : "Alle Artikel in drei Märkten"}
                    </span>
                  </span>
                  <span className="plan-total">{formatEuro(three.total)}</span>
                </button>
              </li>
            </ul>
          </>
        ) : null}
        {teaserText ? (
          onOpenPlus ? (
            <button className="answer-link quiet" type="button" onClick={() => {
              ref.current?.close();
              onOpenPlus();
            }}>
              {teaserText} <ChevronRight size={16} aria-hidden="true" />
            </button>
          ) : (
            <p className="note">{teaserText}</p>
          )
        ) : null}
        <p className="note">Summen sind Schätzungen aus Preisbeobachtungen, ohne fehlende Artikel und ohne Fahrtkosten.</p>
      </div>
    </dialog>
  );
}

// „Zuerst“, „Dann“ und ab drei Märkten „Zuletzt“ für den letzten Laden.
export function storeStep(index: number, count: number) {
  return index === 0 ? "Zuerst" : count > 2 && index === count - 1 ? "Zuletzt" : "Dann";
}

// Artikel des Plans nach Laden gruppieren, wenn die Ansicht es anfordert.
export function PlanLines({ plan, grouped = false, near = "", onQuantity, onRemove, localOnlyIds, compact = false, byOthers }: {
  plan: ListPlan;
  grouped?: boolean;
  // Ort für Routen zu Märkten ohne bekannte Filiale.
  near?: string;
  onQuantity: (productId: string, delta: number) => void;
  onRemove: (productId: string) => void;
  localOnlyIds?: ReadonlySet<string>;
  compact?: boolean;
  // Geteilter Korb: Korb-ID → Name des Mitglieds, das den Artikel hinzugefügt hat.
  byOthers?: ReadonlyMap<string, string>;
}) {
  const line = (item: PlanItem) => (
    <PlanLine key={item.productId} item={item} plan={plan} compact={compact} onQuantity={onQuantity} onRemove={onRemove} localOnly={localOnlyIds?.has(item.productId)} by={byOthers?.get(item.productId)} />
  );
  if (!grouped || plan.mode !== "split") return <ul className="basket-lines">{plan.items.map(line)}</ul>;
  const withoutPrice = plan.strategy === "cheapest" ? plan.items.filter((item) => !item.observation) : [];
  return (
    <div className="store-groups">
      {itemsByStore(plan).map(({ storeId, items }, index, groups) => {
        const total = items.reduce((sum, item) => sum + (item.lineTotal ?? 0), 0);
        const store = marketOf(plan, storeId)?.store;
        const route = index > 0 ? routeUrl(store, storeId, near) : undefined;
        return (
          <section key={storeId} className="store-group" aria-label={chainName(storeId)}>
            <div className="store-group-head">
              <ChainLogo chainId={storeId} size="md" />
              <span className="plan-copy">
                <strong>{storeStep(index, groups.length)} {chainName(storeId)}</strong>
                <span>{plural(items.length, "Artikel", "Artikel")} · ca. {formatEuro(total)}{store ? ` · ${distanceLabel(store.distanceKm)}` : ""}</span>
              </span>
              {route ? (
                <a className="answer-link" href={route} target="_blank" rel="noreferrer">Route</a>
              ) : null}
            </div>
            <ul className="basket-lines">{items.map(line)}</ul>
          </section>
        );
      })}
      {withoutPrice.length ? (
        <section className="store-group" aria-label="Ohne Preis">
          <strong>Ohne Preis</strong>
          <ul className="basket-lines">{withoutPrice.map(line)}</ul>
        </section>
      ) : null}
    </div>
  );
}
