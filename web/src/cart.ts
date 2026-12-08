import type { Cart } from "./comparison";

// Reine Warenkorb-Operationen; main.tsx hält nur den Zustand.
export const MAX_QUANTITY = 99;

export function addItem(cart: Cart, productId: string): Cart {
  return { ...cart, [productId]: Math.min(MAX_QUANTITY, (cart[productId] ?? 0) + 1) };
}

// Menge ändern; bei 0 verschwindet der Artikel.
export function changeQuantity(cart: Cart, productId: string, delta: number): Cart {
  const quantity = Math.min(MAX_QUANTITY, (cart[productId] ?? 0) + delta);
  if (quantity > 0) return { ...cart, [productId]: quantity };
  return removeItem(cart, productId);
}

export function removeItem(cart: Cart, productId: string): Cart {
  const next = { ...cart };
  delete next[productId];
  return next;
}

export function cartItemCount(cart: Cart) {
  return Object.values(cart).reduce((sum, quantity) => sum + quantity, 0);
}

// „Warenkorb leeren“: liefert den leeren Korb und das Entfernte für „Rückgängig“.
export function clearCart(cart: Cart): { next: Cart; removed: Cart } {
  return { next: {}, removed: { ...cart } };
}

// Rückgängig: Entferntes wieder hinzufügen, ohne zwischenzeitlich Hinzugefügtes zu verlieren.
export function restoreItems(cart: Cart, removed: Cart): Cart {
  const next = { ...cart };
  for (const [productId, quantity] of Object.entries(removed)) {
    next[productId] = Math.min(MAX_QUANTITY, (next[productId] ?? 0) + quantity);
  }
  return next;
}
