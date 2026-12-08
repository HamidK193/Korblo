import { catalogProducts, products, type Product } from '@/data/products';
import { useBasicOffers, withBasicPrices } from '@/lib/basket-prices';
import { compareBasket, type BasketComparison } from '@/lib/pricing';
import { useAppState } from '@/state/app-state';

// Demo- und Katalogprodukte ohne Doppelte; Katalogeinträge gewinnen.
export function knownProducts(): Product[] {
  return [...new Map([...products, ...catalogProducts].map((product) => [product.id, product])).values()];
}

// Produkte für Liste, Korb und Einkaufsmodus: Standardprodukte (Produkttypen) mit echten
// Basics-Preisen je Kette, sobald geladen; sonst unverändert (echte Preise oder Demo).
export function useBasketProducts(): { products: Product[]; find: (id: string) => Product | undefined } {
  const { cart, priceData } = useAppState();
  const offersFor = useBasicOffers(cart.map((line) => line.productId), priceData.loadedAt);
  const priced = knownProducts().map((product) => withBasicPrices(product, offersFor(product.id)));
  return { products: priced, find: (id) => priced.find((product) => product.id === id) };
}

// Korbvergleich der aktiven Liste über die aktiven Märkte (Start-Karte und Liste).
export function useBasketComparison(): BasketComparison & { products: Product[] } {
  const { cart, activeStoreIds } = useAppState();
  const { products: priced } = useBasketProducts();
  return { ...compareBasket(cart, priced, activeStoreIds), products: priced };
}
