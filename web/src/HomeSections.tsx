import { ChevronRight } from "lucide-react";
import type { ReactNode } from "react";
import { categories } from "./data";
import { CategoryIcon, WHITE, categoryTint } from "./categoryIcons";
import { formatEuro } from "./format";
import { splitChainNames, type BasketModel } from "./CartPanel";
import { splitFirst, splitStops } from "./comparison";
import { ChainLogo, ObservedRange, plural } from "./ui";

// Gelbe Korb-Karte wie auf dem Start der App: günstigster Markt für den Korb oder ein klarer Leerzustand.
export function HomeBasketCard({ model, onOpen, listName }: { model: BasketModel; onOpen: () => void; listName?: string }) {
  const title = listName ?? "Dein Korb";
  const { cartLines, bestSingleStore, splitPlan, splitSavings } = model;
  const count = cartLines.reduce((sum, line) => sum + line.quantity, 0);

  if (!cartLines.length) {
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
      <strong>{title} · {plural(count, "Artikel", "Artikel")}</strong>
      <span className="accent-link">Vergleich <ChevronRight size={16} aria-hidden="true" /></span>
    </span>
  );

  if (!bestSingleStore) {
    return (
      <button className="home-basket" type="button" onClick={onOpen}>
        {header}
        <span>Für deine Artikel liegen bei Märkten in deiner Nähe noch keine Preisbeobachtungen vor.</span>
      </button>
    );
  }

  const splitNames = splitChainNames(splitPlan);
  if (splitFirst(bestSingleStore, splitPlan)) {
    const stops = splitStops(splitPlan);
    const splitDates = splitPlan.rows.flatMap((row) => (row.price ? [row.price.observedAt] : []));
    return (
      <button className="home-basket" type="button" onClick={onOpen}>
        {header}
        <span className="home-basket-main">
          <span className="home-basket-store">
            <span>Kein Markt hat alles – aufgeteilt auf</span>
            <span className="home-basket-logos">
              {stops.map((stop) => <ChainLogo key={stop.key} chainId={stop.chainId} name={stop.retailer} size="md" />)}
            </span>
            <span className="card-meta">
              <span>{splitPlan.missingCount ? `${splitPlan.availableCount} von ${cartLines.length} Preisen` : "Geschätzte Summe"}</span>
              <ObservedRange values={splitDates} />
            </span>
          </span>
          <span className="home-basket-total">{formatEuro(splitPlan.total)}</span>
        </span>
      </button>
    );
  }
  const combined = splitSavings > 0.004 && splitNames.length > 1
    ? splitNames.includes(bestSingleStore.retailer)
      ? `Mit ${splitNames.filter((name) => name !== bestSingleStore.retailer).join(" + ")} kombiniert ${formatEuro(splitSavings)} sparen`
      : `${splitNames.join(" + ")}: ${formatEuro(splitSavings)} sparen`
    : undefined;
  const dates = bestSingleStore.rows.flatMap((row) => (row.price ? [row.price.observedAt] : []));

  return (
    <button className="home-basket" type="button" onClick={onOpen}>
      {header}
      <span className="home-basket-main">
        <span className="home-basket-store">
          <span>Am günstigsten bei</span>
          <strong className="chain-name">
            <ChainLogo chainId={bestSingleStore.chainId} name={bestSingleStore.retailer} size="md" />
            <span>{bestSingleStore.retailer}</span>
          </strong>
          <span className="card-meta">
            <span>{bestSingleStore.missingCount ? `${bestSingleStore.availableCount} von ${cartLines.length} Preisen` : "Geschätzte Summe"}</span>
            <ObservedRange values={dates} />
          </span>
        </span>
        <span className="home-basket-total">{formatEuro(bestSingleStore.total)}</span>
      </span>
      {combined ? <span className="pill pill-cream">{combined}</span> : null}
    </button>
  );
}

// Pastellkreise mit Linien-Symbolen, die 14 Gänge („Sonstiges“ nur unter „Alle“).
export function CategoryCircles({ activeId, onChoose }: { activeId?: string; onChoose: (categoryId: string) => void }) {
  return (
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
