// Ein neutrales Bild steht nur neben dem Namen des Basics (z. B. „Spaghetti 500 g“), nie neben einer Marke
// (Koordination 13.12.2026, Fund „Barilla Spaghetti“ mit Penne-Bild). Markenartikel, auch die Demo-Artikel mit der
// ID eines Basics-Typs, zeigen ihr eigenes Bild oder die Schrift-Kachel.
export function neutralImageId(product: { id?: string; brand?: string }): string | undefined {
  return product.brand?.trim() ? undefined : product.id;
}
