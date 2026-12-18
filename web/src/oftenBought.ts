import type { ChainId } from "./chains";

const KEY = "korblo-often-bought-v1";
type Count = { added: number; bought: number; at: number };
export type ShoppingHistory = { products: Record<string, Count>; chains: Partial<Record<ChainId, number>> };

export function loadShoppingHistory(): ShoppingHistory {
  try {
    const value = JSON.parse(localStorage.getItem(KEY) ?? "null") as ShoppingHistory | null;
    if (value?.products && value.chains) return value;
  } catch {
    // Der Verlauf ist optional.
  }
  return { products: {}, chains: {} };
}

export function saveShoppingHistory(history: ShoppingHistory) {
  try {
    localStorage.setItem(KEY, JSON.stringify(history));
  } catch {
    // Der Verlauf bleibt für diese Sitzung verfügbar.
  }
}

export function noteShopping(history: ShoppingHistory, ids: string[], kind: "added" | "bought", stores: ChainId[] = []): ShoppingHistory {
  const products = { ...history.products };
  const at = Date.now();
  for (const id of ids) {
    const count = products[id] ?? { added: 0, bought: 0, at };
    products[id] = { ...count, [kind]: count[kind] + 1, at };
  }
  const chains = { ...history.chains };
  for (const id of stores) chains[id] = (chains[id] ?? 0) + 1;
  return { products: Object.fromEntries(rankEntries(products).slice(0, 200)), chains };
}

function rankEntries(products: ShoppingHistory["products"]) {
  return Object.entries(products).sort(([, a], [, b]) => b.bought - a.bought || b.added - a.added || b.at - a.at);
}

export function oftenBoughtIds(history: ShoppingHistory) {
  return rankEntries(history.products).map(([id]) => id);
}
