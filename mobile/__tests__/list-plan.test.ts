import type { Product } from '@/data/products';
import type { StoreId } from '@/data/stores';
import { coverageText, itemsByStore, planForList, SPLIT_TIP_MIN } from '@/lib/list-plan';
import { tripSummary } from '@/lib/pricing';

const item = (id: string, prices: [StoreId, number][], demo = false): Product => ({
  id, name: `TEST ${id}`, brand: '', categoryId: 'vorrat', packageSize: '1 kg', unitAmount: 1, unit: 'kg', imageUrl: '',
  history: [], prices: prices.map(([storeId, price]) => ({ storeId, price, observedAt: '2026-12-05', source: 'TEST', demo })),
});
const nameOf = (id: string) => id.toUpperCase();

describe('planForList', () => {
  const products = [
    item('a', [['lidl', 1], ['rewe', 2], ['aldi', 0.5]]),
    item('b', [['lidl', 3], ['rewe', 0.5]]),
  ];
  const lines = [{ productId: 'a', quantity: 2 }, { productId: 'b', quantity: 1 }];
  const stores: StoreId[] = ['lidl', 'rewe', 'aldi'];

  test('picks the cheapest market that has every item; an incomplete cheaper market never wins', () => {
    const plan = planForList(lines, products, stores)!;
    // Aldi ist billiger (1,00 €), hat aber b nicht.
    expect(plan.storeIds).toEqual(['rewe']);
    expect(plan.total).toBe(4.5);
    expect(plan.complete).toBe(true);
    expect(plan.chosen).toBe(false);
    expect(plan.completeMarkets.map((market) => market.storeId)).toEqual(['rewe', 'lidl']);
    expect(plan.partialMarkets.map((market) => market.storeId)).toEqual(['aldi']);
    expect(plan.runnerUp).toEqual({ storeId: 'lidl', difference: 0.5 });
  });

  test('one price per item and the line totals add up to the plan total', () => {
    const plan = planForList(lines, products, stores)!;
    expect(plan.items.map((entry) => [entry.productId, entry.storeId, entry.lineTotal])).toEqual([['a', 'rewe', 4], ['b', 'rewe', 0.5]]);
    expect(plan.items.reduce((sum, entry) => sum + (entry.lineTotal ?? 0), 0)).toBe(plan.total);
  });

  test('suggests two markets only from SPLIT_TIP_MIN saving, and a split plan uses its assignments', () => {
    const plan = planForList(lines, products, stores)!;
    // Aldi a (2 × 0,50) + Rewe b (0,50) = 1,50 € statt 4,50 €.
    expect(plan.split).toMatchObject({ total: 1.5, saving: 3 });
    expect(plan.splitTip?.saving).toBeGreaterThanOrEqual(SPLIT_TIP_MIN);
    const split = planForList(lines, products, stores, { kind: 'split' })!;
    expect(split.mode).toBe('split');
    expect(split.total).toBe(1.5);
    expect(split.splitTip).toBeUndefined();
    expect(itemsByStore(split).map(({ storeId, items }) => [storeId, items.map((entry) => entry.productId)]))
      .toEqual([['rewe', ['b']], ['aldi', ['a']]]);

    const small = [item('a', [['lidl', 1], ['rewe', 1.2]]), item('b', [['lidl', 1.2], ['rewe', 1]])];
    const close = planForList(lines, small, ['lidl', 'rewe'])!;
    expect(close.split?.saving).toBeLessThan(SPLIT_TIP_MIN);
    expect(close.splitTip).toBeUndefined();
  });

  test('a chosen market is kept; an unknown or inactive one falls back to automatic', () => {
    const chosen = planForList(lines, products, stores, { kind: 'store', storeId: 'lidl' })!;
    expect(chosen.storeIds).toEqual(['lidl']);
    expect(chosen.chosen).toBe(true);
    expect(chosen.total).toBe(5);
    expect(chosen.runnerUp).toEqual({ storeId: 'rewe', difference: -0.5 });
    expect(planForList(lines, products, ['lidl', 'rewe'], { kind: 'store', storeId: 'aldi' })!.storeIds).toEqual(['rewe']);
  });

  test('a chosen incomplete market names what is missing and points elsewhere', () => {
    const plan = planForList(lines, products, stores, { kind: 'store', storeId: 'aldi' })!;
    expect(plan.complete).toBe(false);
    expect(plan.missingProductIds).toEqual(['b']);
    expect(plan.items[1].elsewhere).toMatchObject({ storeId: 'rewe', price: 0.5 });
    expect(coverageText(plan, nameOf)).toBe('1 von 2 · für B fehlt ein Preis');
    expect(plan.runnerUp).toBeUndefined();
  });

  test('without any complete market the one with most items wins and there is no split tip', () => {
    const sparse = [item('a', [['lidl', 1]]), item('b', [['rewe', 1]]), item('c', [['rewe', 1]])];
    const three = [...lines, { productId: 'c', quantity: 1 }];
    const plan = planForList(three, sparse, ['lidl', 'rewe'])!;
    expect(plan.storeIds).toEqual(['rewe']);
    expect(coverageText(plan, nameOf)).toBe('2 von 3 · für A fehlt ein Preis');
    expect(plan.splitTip).toBeUndefined();
    expect(planForList([], sparse, ['lidl'])).toBeUndefined();
    expect(coverageText(planForList(lines, products, stores)!, nameOf)).toBe('Alle 2 Artikel');
  });

  test('the finished trip uses the plan prices, also for two markets', () => {
    const split = planForList(lines, products, stores, { kind: 'split' })!;
    const assignments = Object.fromEntries(split.items.map((entry) => [entry.productId, entry.storeId!]));
    expect(tripSummary(lines, products, split.storeIds[0], stores, assignments).total).toBe(split.total);
  });
});
