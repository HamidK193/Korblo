import { catalogProducts, products, type Product } from '@/data/products';
import { useBasicOffers, usesRealPrices, withBasicPrices, withoutDemoPrices } from '@/lib/basket-prices';
import { planForList, type ListPlan } from '@/lib/list-plan';
import { useAppState } from '@/state/app-state';

// Demo- und Katalogprodukte ohne Doppelte; Katalogeinträge gewinnen.
export function knownProducts(): Product[] {
  return [...new Map([...products, ...catalogProducts].map((product) => [product.id, product])).values()];
}

// Produkte für Liste, Korb und Einkaufsmodus: Standardprodukte (Produkttypen) mit echten
// Basics-Preisen je Kette, sobald geladen; sonst unverändert (echte Preise oder Demo).
// Sobald echte Preise im Spiel sind, fallen Demo-Preise weg (keine erfundenen Preise in Summe,
// Empfehlung und Ersparnis); nur ganz ohne echte Daten rechnet die Liste mit Demo-Preisen.
// `loading`: true, solange die echten Preise der Standardprodukte zum ersten Mal laden.
export function useBasketProducts(): { products: Product[]; find: (id: string) => Product | undefined; loading: boolean } {
  const { cart, priceData } = useAppState();
  const offersFor = useBasicOffers(cart.map((line) => line.productId), priceData.loadedAt);
  const withBasics = knownProducts().map((product) => withBasicPrices(product, offersFor(product.id)));
  const inList = new Set(cart.map((line) => line.productId));
  const real = usesRealPrices(priceData.kind, withBasics.filter((product) => inList.has(product.id)));
  const priced = real ? withBasics.map(withoutDemoPrices) : withBasics;
  return { products: priced, find: (id) => priced.find((product) => product.id === id), loading: offersFor.loading };
}

// Einkaufsplan der aktiven Liste über die aktiven Märkte, mit der gespeicherten Marktwahl.
// Liste, Marktvergleich, Einkaufsmodus und Start-Karte nutzen nur diesen Plan.
export function useListPlan(): { plan?: ListPlan; products: Product[]; loading: boolean } {
  const { cart, activeStoreIds, planChoice } = useAppState();
  const { products: priced, loading } = useBasketProducts();
  return { plan: planForList(cart, priced, activeStoreIds, planChoice), products: priced, loading };
}
