import { catalogProducts, products, type Product } from '@/data/products';
import { useBasicOffers, usesRealPrices, withBasicPrices, withoutDemoPrices } from '@/lib/basket-prices';
import { planForList, type ListPlan } from '@/lib/list-plan';
import { scopedToNearby } from '@/lib/pricing';
import { useAppState } from '@/state/app-state';
import { usePlus } from '@/state/plus-state';

// Demo- und Katalogprodukte ohne Doppelte; Katalogeinträge gewinnen.
export function knownProducts(): Product[] {
  return [...new Map([...products, ...catalogProducts].map((product) => [product.id, product])).values()];
}

type PricedProducts = { products: Product[]; find: (id: string) => Product | undefined; loading: boolean };

// Produkte mit denselben Preisen wie in der Liste, für die Artikel `ids` (Liste, Favoriten):
// Standardprodukte (Produkttypen) mit echten Basics-Preisen je Kette, sobald geladen; sonst
// unverändert (echte Preise oder Demo). Sobald echte Preise im Spiel sind, fallen Demo-Preise weg
// (keine erfundenen Preise in Summe, Empfehlung und Ersparnis); nur ganz ohne echte Daten bleibt Demo.
// Preise zählen nur mit einer Filiale des Händlers im Umkreis (scopedToNearby, Netto je Händler).
// `loading`: true, solange die echten Preise der Standardprodukte zum ersten Mal laden.
export function usePricedProducts(ids: readonly string[]): PricedProducts {
  const { priceData, nearby } = useAppState();
  const offersFor = useBasicOffers(ids, priceData.loadedAt);
  const withBasics = knownProducts().map((product) => scopedToNearby(withBasicPrices(product, offersFor(product.id)), nearby));
  const wanted = new Set(ids);
  const real = usesRealPrices(priceData.kind, withBasics.filter((product) => wanted.has(product.id)));
  const priced = real ? withBasics.map(withoutDemoPrices) : withBasics;
  return { products: priced, find: (id) => priced.find((product) => product.id === id), loading: offersFor.loading };
}

// Produkte für Liste, Korb und Einkaufsmodus (Artikel der aktiven Liste).
export function useBasketProducts(): PricedProducts {
  const { cart } = useAppState();
  return usePricedProducts(cart.map((line) => line.productId));
}

// Einkaufsplan der aktiven Liste über die aktiven Märkte, mit der gespeicherten Marktwahl.
// Liste, Marktvergleich, Einkaufsmodus und Start-Karte nutzen nur diesen Plan.
// Drei Märkte nur mit Korblo Plus (docs/LISTE_PLAN.md, Regel 6a).
export function useListPlan(): { plan?: ListPlan; products: Product[]; loading: boolean } {
  const { cart, activeStoreIds, planChoice } = useAppState();
  const { active: plus } = usePlus();
  const { products: priced, loading } = useBasketProducts();
  return { plan: planForList(cart, priced, activeStoreIds, planChoice, { threeMarkets: plus }), products: priced, loading };
}
