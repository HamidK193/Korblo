import type { ReactNode } from "react";
import "./korb-profil.css";
import type { CartLine } from "./comparison";
import { chainName } from "./chains";
import type { ListPlan, PlanChoice } from "./listPlan";
import { AnswerCard, ListNote, PlanLines, SplitTip } from "./ListPlanView";
import { plural } from "./ui";

export { distanceLabel } from "./ListPlanView";

// Korb und Einkaufsplan (listPlan.ts): Korb, Vergleich, Einkaufsansicht und Startseite lesen denselben Plan.
export type BasketModel = {
  cartLines: CartLine[];
  plan?: ListPlan;
  // Echte Preise laden noch: keine Summe zeigen, die gleich wieder wechselt.
  loading: boolean;
  onChoose: (choice: PlanChoice) => void;
  // Plus-Seite öffnen (Hinweis „Mit Plus: auf drei Märkte aufteilen“ im Marktvergleich).
  onOpenPlus?: () => void;
  // Zeilen und Stück im Korb (inkl. Artikel aus der App), überall gleich gezählt.
  lineCount: number;
  pieceCount: number;
};

// „3 Artikel“ oder „3 Artikel (4 Stück)“: Kopf, Korb, Startkarte und Rückfrage zählen gleich.
export function basketCountText(lines: number, pieces: number) {
  const text = plural(lines, "Artikel", "Artikel");
  return pieces > lines ? `${text} (${pieces.toLocaleString("de-DE")} Stück)` : text;
}

// „Einkaufen bei Lidl“ bzw. „Einkaufen in 2 Märkten“ (mit Plus auch „in 3 Märkten“).
export function startLabel(plan: ListPlan) {
  return plan.mode === "split" ? `Einkaufen in ${plan.storeIds.length} Märkten` : `Einkaufen bei ${plan.storeIds.map(chainName).join(" + ")}`;
}

// Angemeldet: Auswahl des Korbs, Artikel aus der App und Kennzeichen für Artikel nur in diesem Browser.
export type BasketListParts = {
  bar: ReactNode;
  extras: ReactNode;
  hasExtras: boolean;
  localOnlyIds: ReadonlySet<string>;
};

// Korb in der rechten Spalte (Desktop): Antwort-Karte, Tipp, schlanke Zeilen, ein Hinweis.
export function CartPanel({ model, onQuantity, onRemove, onCheckout, list }: {
  model: BasketModel;
  onQuantity: (productId: string, delta: number) => void;
  onRemove: (productId: string) => void;
  onCheckout: () => void;
  list?: BasketListParts;
}) {
  const { plan, loading, onChoose, onOpenPlus, lineCount, pieceCount } = model;
  return (
    <aside className="basket-panel" aria-label="Korb">
      <div className="basket-panel-head">
        <div>
          <h2 className="display-title">Korb</h2>
          {lineCount ? <span className="muted">{basketCountText(lineCount, pieceCount)}</span> : null}
        </div>
      </div>
      {list?.bar}
      {list?.hasExtras && !plan ? list.extras : null}
      {plan ? (
        <>
          <AnswerCard
            plan={plan}
            loading={loading}
            onChoose={onChoose}
            onOpenPlus={onOpenPlus}
            action={plan.storeIds.length ? { label: startLabel(plan), onClick: onCheckout } : undefined}
          />
          {loading ? null : <SplitTip plan={plan} onChoose={onChoose} />}
          <PlanLines plan={plan} onQuantity={onQuantity} onRemove={onRemove} localOnlyIds={list?.localOnlyIds} />
          {list?.hasExtras ? list.extras : null}
        </>
      ) : (
        <div className="basket-empty">
          <strong>Dein Korb ist leer</strong>
          <span>Leg Milch, Brot & Co. in den Korb. Korblo zeigt dir, wo dein Einkauf am günstigsten ist.</span>
        </div>
      )}
      {plan ? <ListNote plan={plan} /> : null}
    </aside>
  );
}

