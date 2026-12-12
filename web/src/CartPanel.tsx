import { useEffect, useRef, type ReactNode } from "react";
import { Trash2 } from "lucide-react";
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
export function CartPanel({ model, onQuantity, onRemove, onClear, onCheckout, list }: {
  model: BasketModel;
  onQuantity: (productId: string, delta: number) => void;
  onRemove: (productId: string) => void;
  onClear: () => void;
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
          <button className="button button-text button-block" type="button" onClick={onClear}>
            <Trash2 size={16} aria-hidden="true" /> Korb leeren
          </button>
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

// Rückfrage vor dem Leeren des ganzen Korbs.
export function ClearCartDialog({ lines, pieces, onCancel, onConfirm }: { lines: number; pieces: number; onCancel: () => void; onConfirm: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    // StrictMode ruft Effekte doppelt auf: nur einmal öffnen.
    if (dialog && !dialog.open) dialog.showModal();
    return () => opener?.focus();
  }, []);
  return (
    <dialog
      ref={ref}
      className="confirm-dialog"
      aria-labelledby="clear-cart-title"
      aria-describedby="clear-cart-text"
      onClose={onCancel}
      onClick={(event) => {
        if (event.target === event.currentTarget) ref.current?.close();
      }}
    >
      <h2 id="clear-cart-title" className="display-title">Korb leeren?</h2>
      <p id="clear-cart-text">{basketCountText(lines, pieces)} {lines === 1 ? "wird" : "werden"} aus deinem Korb entfernt.</p>
      <div className="confirm-actions">
        <button className="button button-outline" type="button" autoFocus onClick={() => ref.current?.close()}>Abbrechen</button>
        <button className="button button-primary" type="button" onClick={onConfirm}>Leeren</button>
      </div>
    </dialog>
  );
}
