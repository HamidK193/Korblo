import { catalogProducts, products, type Product } from '@/data/products';
import { compareBasket, type BasketComparison } from '@/lib/pricing';
import { useAppState } from '@/state/app-state';

// Demo- und Katalogprodukte ohne Doppelte; Katalogeinträge gewinnen.
export function knownProducts(): Product[] {
  return [...new Map([...products, ...catalogProducts].map((product) => [product.id, product])).values()];
}

// Korbvergleich der aktiven Liste über die aktiven Märkte (Start-Karte und Liste).
export function useBasketComparison(): BasketComparison & { products: Product[] } {
  const { cart, activeStoreIds } = useAppState();
  const all = knownProducts();
  return { ...compareBasket(cart, all, activeStoreIds), products: all };
}
