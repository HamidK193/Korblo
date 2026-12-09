import type { PriceObservation } from "./data";

// Menge je Angebot aus Preis und Grundpreis, z. B. 0,79 € bei 1,58 €/l → 0,5 l.
function impliedAmount(price: Pick<PriceObservation, "price" | "unitPrice">) {
  return price.unitPrice && price.unitPrice > 0 ? price.price / price.unitPrice : undefined;
}

function spread(amounts: number[]) {
  return amounts.length >= 2 ? Math.max(...amounts) / Math.min(...amounts) : 1;
}

// Unterscheiden sich die Packungen der Angebote deutlich (Flasche gegen Kasten),
// vergleicht das Produktblatt nach Grundpreis statt nach Endpreis.
export function packComparison(prices: Array<Pick<PriceObservation, "price" | "unitPrice" | "unit">>): "price" | "unit" | "mixed" {
  const amounts = prices.map(impliedAmount).filter((amount): amount is number => amount !== undefined);
  if (spread(amounts) <= 1.15) return "price";
  const units = new Set(prices.map((price) => price.unit));
  // Alle mit Grundpreis in derselben Einheit: danach sortieren; sonst nur warnen.
  return amounts.length === prices.length && units.size === 1 ? "unit" : "mixed";
}
