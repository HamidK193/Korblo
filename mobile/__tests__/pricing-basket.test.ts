import { catalogProducts, getProduct, products, productsFor, rememberCatalogProducts, type PriceObservation, type Product } from '@/data/products';
import { nearbyMarketKeys } from '@/data/stores';
import { compareOffers, daysSince, formatKm, productLookup, scopedToNearby, shortDate } from '@/lib/pricing';

describe('Zugriff per ID (Map-Index statt Suche in Schleifen)', () => {
  test('productLookup liefert wie find den ersten Eintrag einer ID', () => {
    const [first, second] = products;
    const twin = { ...first, name: 'Doppelt' };
    const find = productLookup([first, twin, second]);
    expect(find(first.id)).toBe(first);
    expect(find(second.id)).toBe(second);
    expect(find('unbekannt')).toBeUndefined();
  });

  test('getProduct: Katalog vor Produkten, neue Einträge sofort, auch nach direkter Änderung der Arrays', () => {
    const before = [...catalogProducts];
    try {
      const demo = products[0];
      expect(getProduct(demo.id)).toBe(catalogProducts.find((product) => product.id === demo.id));
      const catalogOnly: Product = { ...demo, id: 'gtin_4000000000099', prices: [], history: [] };
      rememberCatalogProducts([catalogOnly]);
      expect(getProduct(catalogOnly.id)).toBe(catalogOnly);
      // Direkte Änderung (wie in Tests): Länge oder Position zeigen, dass neu gebaut werden muss.
      catalogProducts.splice(0, catalogProducts.length, ...before);
      expect(getProduct(catalogOnly.id)).toBeUndefined();
      expect(getProduct(demo.id)).toBe(catalogProducts.find((product) => product.id === demo.id));
    } finally {
      catalogProducts.splice(0, catalogProducts.length, ...before);
    }
  });

  test('productsFor gibt die Produkte zurück, der Preisstand ist nur Abhängigkeit', () => {
    expect(productsFor({ kind: 'live' })).toBe(products);
  });
});

test('short dates drop the year only within the current year', () => {
  const now = new Date(2026, 11, 8);
  expect(shortDate('2026-12-05', now)).toBe('05.12.');
  expect(shortDate('2025-12-05', now)).toBe('05.12.25');
  expect(daysSince('2026-11-29', now)).toBe(9);
});

test('offers: newest first by default, highest discount as the other order', () => {
  const deal = (id: string, observedAt: string, price: number, regularPrice: number): PriceObservation & { id: string } =>
    ({ id, storeId: 'lidl', price, regularPrice, observedAt, source: 'TEST', demo: false });
  const deals = [deal('alt-70', '2026-12-01', 0.3, 1), deal('neu-10', '2026-12-08', 0.9, 1), deal('neu-50', '2026-12-08', 0.5, 1)];
  expect([...deals].sort((a, b) => compareOffers(a, b, 'neu')).map((item) => item.id)).toEqual(['neu-50', 'neu-10', 'alt-70']);
  expect([...deals].sort((a, b) => compareOffers(a, b, 'rabatt')).map((item) => item.id)).toEqual(['alt-70', 'neu-50', 'neu-10']);
});

describe('scopedToNearby (Netto: radius per company, cheapest in scope)', () => {
  const observation = (storeId: PriceObservation['storeId'], member: string | undefined, price: number, offerName: string, observedAt = '2026-12-05'): PriceObservation =>
    ({ storeId, member, price, observedAt, source: 'TEST', demo: false, offerName });
  const product: Product = {
    id: 'milk', name: 'Milch', brand: '', categoryId: 'molkerei', packageSize: '1 l', unitAmount: 1, unit: 'l', imageUrl: '', history: [],
    prices: [
      observation('netto', 'netto_dansk', 0.99, 'Stavenhagen', '2026-12-01'),
      observation('netto', 'netto_md', 1.09, 'Marken-Discount', '2026-12-07'),
      observation('lidl', undefined, 1.19, 'Lidl'),
    ],
  };
  const rows = (scoped: Product) => scoped.prices.map((price) => [price.storeId, price.offerName, price.observedAt]);

  test('only Marken-Discount nearby: the Stavenhagen price does not count', () => {
    const nearby = nearbyMarketKeys([{ chainId: 'netto', member: 'netto_md' }, { chainId: 'lidl' }]);
    expect(rows(scopedToNearby(product, nearby))).toEqual([['netto', 'Marken-Discount', '2026-12-07'], ['lidl', 'Lidl', '2026-12-05']]);
  });

  test('both companies nearby or no location: the cheapest Netto price, with its own row and date', () => {
    const both = nearbyMarketKeys([{ chainId: 'netto', member: 'netto_md' }, { chainId: 'netto', member: 'netto_dansk' }]);
    expect(rows(scopedToNearby(product, both))).toEqual([['netto', 'Stavenhagen', '2026-12-01'], ['lidl', 'Lidl', '2026-12-05']]);
    expect(rows(scopedToNearby(product, null))).toEqual([['netto', 'Stavenhagen', '2026-12-01'], ['lidl', 'Lidl', '2026-12-05']]);
  });

  test('a store known only as „Netto“ admits only prices without a company', () => {
    const plain = { ...product, prices: [...product.prices, observation('netto', undefined, 1.29, 'Netto')] };
    expect(rows(scopedToNearby(plain, nearbyMarketKeys([{ chainId: 'netto' }])))).toEqual([['lidl', 'Lidl', '2026-12-05'], ['netto', 'Netto', '2026-12-05']]);
  });

  test('without Netto nearby the chain stays (activeStoreIds filters it) and products without companies stay the same object', () => {
    const lidlOnly = nearbyMarketKeys([{ chainId: 'lidl' }]);
    expect(rows(scopedToNearby(product, lidlOnly))[0]).toEqual(['netto', 'Stavenhagen', '2026-12-01']);
    const plainProduct = { ...product, prices: [observation('lidl', undefined, 1.19, 'Lidl')] };
    expect(scopedToNearby(plainProduct, lidlOnly)).toBe(plainProduct);
    expect(scopedToNearby(product, lidlOnly)).toBe(scopedToNearby(product, lidlOnly));
  });
});

// Durchgang 13.12.2026: Entfernungen überall gleich, höchstens eine Nachkommastelle mit deutschem Komma.
test('formatKm writes every distance the same way', () => {
  expect(formatKm(4)).toBe('4 km');
  expect(formatKm(0.345)).toBe('0,3 km');
  expect(formatKm(12.06)).toBe('12,1 km');
});
