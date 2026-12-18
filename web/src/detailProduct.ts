import type { GroceryProduct } from "./data";

export function resolveDetailProduct(products: readonly GroceryProduct[], id: string, preview?: GroceryProduct) {
  const exactId = products.find((product) => product.id === id);
  if (!preview?.articleId) return exactId ?? preview;
  // Start-Karten können die Quell-ID tragen. Varianten werden über ihre Artikel-ID zugeordnet.
  return (exactId?.articleId === preview.articleId ? exactId : undefined)
    ?? products.find((product) => product.articleId === preview.articleId)
    ?? preview;
}
