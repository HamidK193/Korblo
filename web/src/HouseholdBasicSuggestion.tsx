import { useEffect, useState, type ReactNode } from "react";
import type { Cart } from "./comparison";
import type { GroceryProduct } from "./data";
import { loadHouseholdBasic } from "./householdBasics";
import { displayTitle } from "./productTitle";

export function HouseholdBasicSuggestion({ term, category, cart, onAdd, fallback }: {
  term: string;
  category: string;
  cart: Cart;
  onAdd: (product: GroceryProduct) => void;
  fallback: ReactNode;
}) {
  const [result, setResult] = useState<{ term: string; category: string; product: GroceryProduct }>();
  useEffect(() => {
    const controller = new AbortController();
    const timeout = window.setTimeout(async () => {
      const product = await loadHouseholdBasic(term, category, controller.signal);
      if (!controller.signal.aborted) setResult(product && { term, category, product });
    }, 250);
    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [term, category]);

  if (result?.term !== term || result.category !== category) return fallback;
  const { product } = result;
  const quantity = cart[product.id] ?? 0;
  return (
    <div className="household-suggestion">
      <strong>{displayTitle(product)}</strong>
      <p>Vergleichsmenge {product.packageSize}. Der Artikel bleibt in diesem Browser.</p>
      <button className="button button-outline" type="button" onClick={() => onAdd(product)}>Zum Korb ohne Preis</button>
      <p role="status">{quantity ? `${quantity} im Korb` : ""}</p>
    </div>
  );
}
