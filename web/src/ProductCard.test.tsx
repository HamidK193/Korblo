import { isValidElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { CornerButtonView, ProductCard } from "./ProductCard";
import { BasketAction } from "./ProductDetailDialog";
import { MAX_QUANTITY } from "./cart";
import type { GroceryProduct } from "./data";
import { NBSP } from "./format";

// Eckknopf auf der Kachel und Mengenwahl im Produktblatt (docs/UX_V3_EINFACH.md „Produktkarte und Produktseite“).
const milk: GroceryProduct = {
  id: "milk",
  name: "Milch",
  category: "Milch, Molkerei & Eier",
  packageSize: "1 l",
  symbolName: "",
  prices: []
};
const name = `Milch 1${NBSP}l`;
const noop = () => undefined;

function card(quantity: number, options: { row?: boolean; compact?: boolean } = {}) {
  return renderToStaticMarkup(
    <ProductCard product={milk} quantity={quantity} {...options} onSelect={noop} onAdd={noop} onQuantity={noop} />
  );
}

// Knöpfe im Elementbaum einer zustandslosen Ansicht (ohne DOM), um ihre Klicks direkt auszulösen.
type ButtonProps = { onClick?: () => void; "aria-label"?: string; disabled?: boolean; children?: ReactNode };
function buttons(node: ReactNode): ReactElement<ButtonProps>[] {
  if (Array.isArray(node)) return node.flatMap(buttons);
  if (!isValidElement<ButtonProps>(node)) return [];
  return [...(node.type === "button" ? [node] : []), ...buttons(node.props.children)];
}

describe("Eckknopf auf der Kachel", () => {
  it("ersetzt die Korb-Zeile am Kartenfuß durch den Knopf oben rechts", () => {
    for (const html of [card(0), card(0, { compact: true }), card(2)]) {
      expect(html).toMatch(/<article class="p-card[^"]* has-corner"/);
      expect(html).toContain('class="p-card-corner');
      expect(html).not.toContain("p-card-add");
      expect(html).not.toContain("p-card-stepper");
      expect(html).not.toContain("In den Korb");
    }
  });

  it("zeigt nicht im Korb den Korb mit Plus und legt ein Stück hinein", () => {
    const html = card(0);
    expect(html).toContain(`aria-label="${name} in den Korb legen"`);
    expect(html).toContain("lucide-korblo-basket-plus");
    expect(renderToStaticMarkup(CornerButtonView({ name, quantity: 0, onAdd: noop, onSelect: noop }))).not.toContain("aria-haspopup");

    const onAdd = vi.fn();
    const onSelect = vi.fn();
    CornerButtonView({ name, quantity: 0, onAdd, onSelect }).props.onClick();
    expect(onAdd).toHaveBeenCalledTimes(1);
    expect(onSelect).not.toHaveBeenCalled();
  });

  it("zeigt nach dem Hinzufügen den Haken und öffnet dann das Produktblatt", () => {
    let quantity = 0;
    const onAdd = vi.fn(() => { quantity += 1; });
    const onSelect = vi.fn();
    CornerButtonView({ name, quantity, onAdd, onSelect }).props.onClick();
    expect(quantity).toBe(1);

    const added = CornerButtonView({ name, quantity, onAdd, onSelect });
    const html = renderToStaticMarkup(added);
    expect(html).toContain('class="p-card-corner is-in"');
    expect(html).toContain("lucide-check");
    expect(html).toContain(`aria-label="${name}, 1 im Korb, Menge ändern"`);
    expect(html).toContain('aria-haspopup="dialog"');
    added.props.onClick();
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onAdd).toHaveBeenCalledTimes(1);
  });

  it("zeigt ab Menge 2 die Zahl und sagt sie an", () => {
    const html = card(2);
    expect(html).toContain('<span class="p-card-corner-count" aria-hidden="true">2</span>');
    expect(html).not.toContain("lucide-check");
    expect(html).toContain(`aria-label="${name}, 2 im Korb, Menge ändern"`);
    expect(html).toContain('<span class="sr-only" aria-live="polite">2 im Korb</span>');
    expect(card(0)).toContain('<span class="sr-only" aria-live="polite"></span>');
  });

  it("ploppt nur nach dem Hinzufügen kurz auf", () => {
    expect(renderToStaticMarkup(CornerButtonView({ name, quantity: 1, onAdd: noop, onSelect: noop }))).not.toContain("is-popping");
    expect(renderToStaticMarkup(CornerButtonView({ name, quantity: 1, popping: true, onAdd: noop, onSelect: noop })))
      .toContain('class="p-card-corner is-in is-popping"');
  });

  it("lässt die Listenansicht bei ihrer bisherigen Korb-Aktion", () => {
    const empty = card(0, { row: true });
    expect(empty).toContain("p-card-add");
    expect(empty).toContain("In den Korb");
    expect(empty).not.toContain("p-card-corner");
    expect(empty).not.toContain("has-corner");
    expect(card(2, { row: true })).toContain("p-card-stepper");
  });
});

describe("Mengenwahl im Produktblatt", () => {
  it("legt nicht im Korb über den Hauptknopf ein Stück hinein", () => {
    const onAdd = vi.fn();
    const action = BasketAction({ title: "Milch", quantity: 0, onAdd, onQuantity: noop });
    expect(renderToStaticMarkup(action)).toContain("In den Korb");
    expect(action.props["aria-label"]).toBe("Milch in den Korb legen");
    action.props.onClick();
    expect(onAdd).toHaveBeenCalledTimes(1);
  });

  it("zeigt im Korb „− n im Korb +“ und nimmt bei Menge 1 heraus", () => {
    const onQuantity = vi.fn();
    const action = BasketAction({ title: "Milch", quantity: 1, onAdd: noop, onQuantity });
    expect(renderToStaticMarkup(action)).toContain('<span aria-live="polite">1 im Korb</span>');
    const [minus, plus] = buttons(action);
    expect(minus.props["aria-label"]).toBe("Milch aus dem Korb nehmen");
    expect(plus.props["aria-label"]).toBe("Eins mehr Milch");
    minus.props.onClick?.();
    plus.props.onClick?.();
    expect(onQuantity.mock.calls).toEqual([[-1], [1]]);
  });

  it("zählt ab Menge 2 herunter und endet beim Höchstwert", () => {
    const [minus, plus] = buttons(BasketAction({ title: "Milch", quantity: 2, onAdd: noop, onQuantity: noop }));
    expect(minus.props["aria-label"]).toBe("Eins weniger Milch");
    expect(plus.props.disabled).toBe(false);
    expect(buttons(BasketAction({ title: "Milch", quantity: MAX_QUANTITY, onAdd: noop, onQuantity: noop }))[1].props.disabled).toBe(true);
  });
});
