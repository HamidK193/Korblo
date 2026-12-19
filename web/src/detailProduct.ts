import type { GroceryProduct } from "./data";

export function resolveDetailProduct(products: readonly GroceryProduct[], id: string, preview?: GroceryProduct) {
  const exactId = products.find((product) => product.id === id);
  if (!preview?.articleId) return exactId ?? preview;
  // Start-Karten können die Quell-ID tragen. Varianten werden über ihre Artikel-ID zugeordnet.
  return (exactId?.articleId === preview.articleId ? exactId : undefined)
    ?? products.find((product) => product.articleId === preview.articleId)
    ?? preview;
}

// Korb-ID fürs Produktblatt: Start-Karten legen ihre Quell-ID in den Korb, das Blatt kann zu einer anderen ID
// desselben Artikels auflösen. Liegt die ID der geöffneten Karte im Korb, gilt sie, damit Eckknopf und Mengenwahl
// dieselbe Menge zeigen; sonst die ID des aufgelösten Produkts.
export function detailCartId(cart: Readonly<Record<string, number>>, openedId: string, resolvedId: string) {
  return cart[openedId] ? openedId : resolvedId;
}
