import { ChevronRight } from "lucide-react";
import type { ReactNode } from "react";
import { categories } from "./data";
import { CategoryIcon, WHITE, categoryTint } from "./categoryIcons";
import { formatEuro } from "./format";
import { basketCountText, type BasketModel } from "./CartPanel";
import { chainName } from "./chains";
import { coverageText } from "./listPlan";
import { displayTitle } from "./productTitle";
import { ChainLogo, ObservedRange } from "./ui";
import { ScrollRail } from "./ScrollRail";

// Gelbe Korb-Karte wie auf dem Start der App: liest denselben Einkaufsplan wie Korb und Einkaufsansicht.
export function HomeBasketCard({ model, onOpen, listName }: { model: BasketModel; onOpen: () => void; listName?: string }) {
  const title = listName ?? "Dein Korb";
  const { plan, loading, lineCount, pieceCount } = model;

  if (!plan) {
    return (
      <button className="home-basket" type="button" onClick={onOpen}>
        <span className="home-basket-head"><strong>{title}</strong><span className="accent-link">Ansehen <ChevronRight size={16} aria-hidden="true" /></span></span>
        <span className="display-title home-basket-empty">Noch ist dein Korb leer</span>
        <span>Leg Milch, Brot & Co. in den Korb – Korblo zeigt dir, wo dein Einkauf am günstigsten ist.</span>
      </button>
    );
  }

  const header = (
    <span className="home-basket-head">
      <strong>{title} · {basketCountText(lineCount, pieceCount)}</strong>
      <span className="accent-link">Ansehen <ChevronRight size={16} aria-hidden="true" /></span>
    </span>
  );

  if (loading || !plan.storeIds.length) {
    return (
      <button className="home-basket" type="button" onClick={onOpen}>
        {header}
        <span>{loading ? "Preise werden geladen …" : "Für deine Artikel liegen bei Märkten in deiner Nähe noch keine Preisbeobachtungen vor."}</span>
      </button>
    );
  }

  const split = plan.mode === "split";
  // Mit Plus nennt der Tipp drei Märkte, wenn sie sich lohnen, sonst zwei.
  const tip = plan.threeTip ?? plan.splitTip;
  const dates = plan.items.flatMap((item) => (item.observation ? [item.observation.observedAt] : []));
  const nameOf = (id: string) => {
    const item = plan.items.find((entry) => entry.productId === id);
    return item ? displayTitle(item.product) : id;
  };
  return (
    <button className="home-basket" type="button" onClick={onOpen}>
      {header}
      <span className="home-basket-main">
        <span className="home-basket-store">
          <span>{split ? "Aufgeteilt auf" : plan.chosen ? "Dein gewählter Markt" : plan.complete ? "Am günstigsten bei" : "Die meisten Artikel bei"}</span>
          <strong className="chain-name">
            {plan.storeIds.map((id) => <ChainLogo key={id} chainId={id} size="md" />)}
            <span>{plan.storeIds.map(chainName).join(" + ")}</span>
          </strong>
          <span className="card-meta">
            <span>{coverageText(plan, nameOf)}</span>
            <ObservedRange values={dates} />
          </span>
        </span>
        <span className="home-basket-total"><small>{plan.complete ? "ca." : "Teilsumme ca."}</small> {formatEuro(plan.total)}</span>
      </span>
      {tip ? (
        <span className="pill pill-cream">Tipp: {tip.storeIds.map(chainName).join(" + ")} sparen {formatEuro(tip.saving)} mehr</span>
      ) : null}
    </button>
  );
}

// Pastellkreise mit Linien-Symbolen, die 14 Gänge („Sonstiges“ nur unter „Alle“).
export function CategoryCircles({ activeId, onChoose }: { activeId?: string; onChoose: (categoryId: string) => void }) {
  return (
    <ScrollRail label="Kategorien" className="rail-circles">
      <nav className="category-circles" aria-label="Kategorien">
        {categories.filter((category) => category.id !== "Sonstiges").map((category) => {
          const tint = categoryTint(category.slug);
          return (
            <button
              key={category.id}
              type="button"
              className={activeId === category.id ? "category-circle active" : "category-circle"}
              onClick={() => onChoose(category.id)}
              aria-pressed={activeId === category.id}
              title={category.label}
            >
              <span className={tint === WHITE ? "circle outlined" : "circle"} style={{ background: tint }}>
                <CategoryIcon slug={category.slug} size={26} />
              </span>
              <span className="circle-label">{category.shortLabel}</span>
            </button>
          );
        })}
      </nav>
    </ScrollRail>
  );
}

export function SectionHead({ id, title, meta, action }: { id: string; title: string; meta?: string; action?: ReactNode }) {
  return (
    <div className="section-head">
      <div>
        <h2 id={id} className="display-title">{title}</h2>
        {meta ? <p className="muted">{meta}</p> : null}
      </div>
      {action}
    </div>
  );
}
