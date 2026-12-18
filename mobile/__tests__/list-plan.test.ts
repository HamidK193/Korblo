import type { Product } from '@/data/products';
import { chains, marketForRetailer, nearbyMarketKeys, type Market, type StoreId } from '@/data/stores';
import {
  coverageText, itemsByStore, partialTotalLabel, planForList, planHeadline, SPLIT_TIP_MIN, storeStep, toCents,
  type ListPlan, type MarketOption, type PlanChoice,
} from '@/lib/list-plan';
import { scopedToNearby, tripSummary } from '@/lib/pricing';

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
    // Gleich viele Artikel je Markt: zuerst die Kette weiter vorn in data/chains.json.
    expect(itemsByStore(split).map(({ storeId, items }) => [storeId, items.map((entry) => entry.productId)]))
      .toEqual([['aldi', ['a']], ['rewe', ['b']]]);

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
    expect(coverageText(plan, nameOf)).toBe('Für B fehlt ein Preis');
    expect(partialTotalLabel(plan)).toBe('Teilsumme (1 von 2 Artikeln)');
    expect(plan.runnerUp).toBeUndefined();
  });

  test('without a complete market automatic chooses the combination with more observed prices', () => {
    const sparse = [item('a', [['lidl', 1]]), item('b', [['rewe', 1]]), item('c', [['rewe', 1]])];
    const three = [...lines, { productId: 'c', quantity: 1 }];
    const plan = planForList(three, sparse, ['lidl', 'rewe'])!;
    expect(plan.storeIds).toEqual(['rewe', 'lidl']);
    expect(plan.complete).toBe(true);
    expect(plan.total).toBe(4);
    expect(plan.chosen).toBe(false);
    expect(plan.splitTip).toBeUndefined();
    const single = planForList(three, sparse, ['lidl', 'rewe'], { kind: 'single' })!;
    expect(single.storeIds).toEqual(['rewe']);
    expect(coverageText(single, nameOf)).toBe('Für A fehlt ein Preis');
    expect(planForList([], sparse, ['lidl'])).toBeUndefined();
    expect(coverageText(planForList(lines, products, stores)!, nameOf)).toBe('Alle 2 Artikel');
  });

  test('per-item prices sum only the eligible assignments, even with a complete single-store option', () => {
    const plan = planForList(lines, products, ['lidl', 'rewe'], { kind: 'cheapest' })!;
    expect(plan.storeIds).toEqual(['lidl', 'rewe']);
    expect(plan.items.map((entry) => entry.lineTotal)).toEqual([2, 0.5]);
    expect(plan.total).toBe(2.5);
    expect(plan.chosen).toBe(true);
  });

  test('three markets only with Plus: grouped by store (more items first), Zuerst/Dann/Zuletzt; without Plus only the teaser', () => {
    const spread = [
      item('a', [['lidl', 0.79], ['rewe', 1.59], ['edeka', 1.49]]),
      item('b', [['lidl', 2.79], ['rewe', 0.89], ['edeka', 2.49]]),
      item('c', [['lidl', 3.49], ['rewe', 3.59], ['edeka', 1.79]]),
      item('d', [['lidl', 1.09], ['rewe', 1.99], ['edeka', 1.79]]),
    ];
    const cart = [{ productId: 'a', quantity: 2 }, { productId: 'b', quantity: 1 }, { productId: 'c', quantity: 1 }, { productId: 'd', quantity: 1 }];
    const active: StoreId[] = ['lidl', 'rewe', 'edeka'];
    const plus = planForList(cart, spread, active, { kind: 'split3' }, { threeMarkets: true })!;
    expect(planHeadline(plus)).toBe('Auf drei Märkte aufgeteilt');
    const groups = itemsByStore(plus);
    expect(groups.map(({ storeId, items }) => [storeId, items.map((entry) => entry.productId)]))
      .toEqual([['lidl', ['a', 'd']], ['rewe', ['b']], ['edeka', ['c']]]);
    expect(groups.map((_group, index) => storeStep(index, groups.length))).toEqual(['Zuerst', 'Dann', 'Zuletzt']);
    expect(storeStep(1, 2)).toBe('Dann');
    // „Einkauf fertig“ rechnet mit denselben drei Märkten.
    const assignments = Object.fromEntries(plus.items.map((entry) => [entry.productId, entry.storeId!]));
    expect(tripSummary(cart, spread, plus.storeIds[0], active, assignments).total).toBeCloseTo(plus.total, 10);

    const tipped = planForList(cart, spread, active, { kind: 'auto' }, { threeMarkets: true })!;
    expect(tipped.threeTip?.storeIds).toEqual(['lidl', 'rewe', 'edeka']);
    expect(tipped.splitTip).toBeUndefined();

    const free = planForList(cart, spread, active, { kind: 'split3' })!;
    expect(free.mode).toBe('store');
    expect(free.three).toBeUndefined();
    expect(free.threeTeaser).toEqual({ extraSaving: 1.6 });
    expect(free.splitTip?.storeIds).toEqual(['lidl', 'edeka']);
  });

  test('the finished trip uses the plan prices, also for two markets', () => {
    const split = planForList(lines, products, stores, { kind: 'split' })!;
    const assignments = Object.fromEntries(split.items.map((entry) => [entry.productId, entry.storeId!]));
    expect(tripSummary(lines, products, split.storeIds[0], stores, assignments).total).toBe(split.total);
  });
});

// Gemeinsame Fälle für Android, Web (web/src/listPlan.test.ts) und iPhone (ListPlanCasesTests.swift).
type PlanCase = {
  name: string;
  // Korblo Plus aktiv (fehlt = false): nur dann gibt es drei Märkte.
  plus?: boolean;
  items: { id: string; quantity: number; offers: { retailer: string; price: number }[] }[];
  // Händlernamen der Filialen im Umkreis; null = kein Standort.
  nearbyStores: string[] | null;
  choice: { kind: 'auto' | 'single' | 'cheapest' | 'split' | 'split3' } | { kind: 'store'; store: StoreId };
  expected: Record<string, unknown>;
};

// Felder zu drei Märkten fehlen in älteren Fällen: dann null, false, null.
const withThreeDefaults = (expected: Record<string, unknown>) => ({ three: null, threeTip: false, threeTeaserCents: null, ...expected });
const fixture: { cases: PlanCase[] } = require('../../data/fixtures/list-plan-cases.json');

// Preise wie aus Supabase geladen: Händlername → Standardkette und Händler (prices.ts), andere Händler fallen weg.
const fromOffers = ({ id, offers }: PlanCase['items'][number]): Product => ({
  ...item(id, []),
  prices: offers.flatMap(({ retailer, price }) => {
    const market = marketForRetailer(retailer);
    return market ? [{ storeId: market.chainId, member: market.member, price, observedAt: '2026-12-05', source: 'TEST', demo: false }] : [];
  }),
});

const markets = (options: MarketOption[]) =>
  options.map((market) => ({ store: market.storeId, totalCents: toCents(market.total), count: market.availableCount }));

function summary(plan: ListPlan) {
  return {
    stores: plan.storeIds,
    mode: plan.mode,
    chosen: plan.chosen,
    totalCents: toCents(plan.total),
    pricedCount: plan.pricedCount,
    complete: plan.complete,
    headline: planHeadline(plan),
    partialTotalLabel: partialTotalLabel(plan) ?? null,
    lines: plan.items.map((entry) => ({
      item: entry.productId,
      store: entry.storeId ?? null,
      lineCents: entry.lineTotal === undefined ? null : toCents(entry.lineTotal),
      elsewhere: entry.elsewhere ? { store: entry.elsewhere.storeId, priceCents: toCents(entry.elsewhere.price) } : null,
    })),
    completeMarkets: markets(plan.completeMarkets),
    partialMarkets: markets(plan.partialMarkets),
    split: plan.split ? { stores: plan.split.storeIds, totalCents: toCents(plan.split.total), savingCents: toCents(plan.split.saving) } : null,
    splitTip: plan.splitTip !== undefined,
    runnerUp: plan.runnerUp ? { store: plan.runnerUp.storeId, differenceCents: toCents(plan.runnerUp.difference) } : null,
    three: plan.three
      ? { stores: plan.three.storeIds, totalCents: toCents(plan.three.total), savingCents: toCents(plan.three.saving), extraSavingCents: toCents(plan.three.extraSaving) }
      : null,
    threeTip: plan.threeTip !== undefined,
    threeTeaserCents: plan.threeTeaser ? toCents(plan.threeTeaser.extraSaving) : null,
  };
}

describe('data/fixtures/list-plan-cases.json', () => {
  test.each(fixture.cases.map((entry) => [entry.name, entry] as const))('%s', (_name, entry) => {
    // Märkte im Umkreis je Kette und je Händler (app-state: nearbyMarketKeys(branches)).
    const nearby = entry.nearbyStores
      ? nearbyMarketKeys(entry.nearbyStores.flatMap((name) => marketForRetailer(name) ?? ([] as Market[])))
      : null;
    // Preise im Umkreis je Händler, je Kette der günstigste (use-basket.ts).
    const products = entry.items.map(fromOffers).map((product) => scopedToNearby(product, nearby));
    const cart = entry.items.map(({ id, quantity }) => ({ productId: id, quantity }));
    // Aktive Märkte: ohne Standort alle Standardketten, sonst die Ketten im Umkreis.
    const active = nearby ? chains.map((chain) => chain.id).filter((id) => nearby.has(id)) : chains.map((chain) => chain.id);
    const choice: PlanChoice = 'store' in entry.choice ? { kind: 'store', storeId: entry.choice.store } : { kind: entry.choice.kind };
    const plan = planForList(cart, products, active, choice, { threeMarkets: entry.plus ?? false });
    expect(plan && summary(plan)).toEqual(withThreeDefaults(entry.expected));
  });
});
