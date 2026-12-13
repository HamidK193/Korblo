import { fireEvent, render, screen } from '@testing-library/react-native';

import type { Product } from '@/data/products';
import type { StoreId } from '@/data/stores';
import { planForList, type ListPlan, type PlanChoice } from '@/lib/list-plan';

// Drei Märkte nur mit Plus (docs/LISTE_PLAN.md, Regel 6a): Vergleich mit Abschnitt oder leisem Hinweis.
const item = (id: string, prices: [StoreId, number][]): Product => ({
  id, name: `TEST ${id}`, brand: '', categoryId: 'vorrat', packageSize: '1 kg', unitAmount: 1, unit: 'kg', imageUrl: '',
  history: [], prices: prices.map(([storeId, price]) => ({ storeId, price, observedAt: '2026-12-05', source: 'TEST', demo: false })),
});
const mockProducts = [
  item('a', [['lidl', 0.79], ['rewe', 1.59], ['edeka', 1.49]]),
  item('b', [['lidl', 2.79], ['rewe', 0.89], ['edeka', 2.49]]),
  item('c', [['lidl', 3.49], ['rewe', 3.59], ['edeka', 1.79]]),
  item('d', [['lidl', 1.09], ['rewe', 1.99], ['edeka', 1.79]]),
];
const mockCart = [{ productId: 'a', quantity: 2 }, { productId: 'b', quantity: 1 }, { productId: 'c', quantity: 1 }, { productId: 'd', quantity: 1 }];
const mockNames: Record<string, string> = { lidl: 'Lidl', rewe: 'Rewe', edeka: 'Edeka' };

let mockPlan: ListPlan | undefined;
const mockSetPlanChoice = jest.fn();
const mockPush = jest.fn();
jest.mock('@/state/app-state', () => ({
  useAppState: () => ({
    cart: mockCart,
    setPlanChoice: mockSetPlanChoice,
    getStore: (id: string) => ({ id, name: mockNames[id] ?? id, address: '', latitude: 0, longitude: 0, distanceKm: Number.NaN }),
  }),
}));
jest.mock('@/lib/use-basket', () => ({ useListPlan: () => ({ plan: mockPlan, products: mockProducts, loading: false }) }));
jest.mock('@/components/sheet', () => ({ SheetScroll: ({ children }: { children: React.ReactNode }) => children }));
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('expo-image', () => ({ Image: () => null }));
jest.mock('expo-router', () => ({ router: { push: (...args: unknown[]) => mockPush(...args), back: jest.fn() } }));

const ComparisonSheet = require('@/app/marktvergleich').default as () => React.JSX.Element;
const planWith = (threeMarkets: boolean, choice: PlanChoice = { kind: 'auto' }) =>
  planForList(mockCart, mockProducts, ['lidl', 'rewe', 'edeka'], choice, { threeMarkets });

describe('Märkte vergleichen: drei Märkte', () => {
  beforeEach(() => jest.clearAllMocks());

  test('with Plus the sheet offers three markets and choosing them stores „split3“', async () => {
    mockPlan = planWith(true);
    await render(<ComparisonSheet />);
    expect(screen.getByText('Auf drei Märkte aufteilen')).toBeTruthy();
    expect(screen.queryByText(/Mit Plus/)).toBeNull();
    await fireEvent.press(screen.getByRole('radio', { name: /Lidl, Rewe, Edeka/ }));
    expect(mockSetPlanChoice).toHaveBeenCalledWith({ kind: 'split3' });
  });

  test('without Plus one quiet line leads to Plus, and there is no three-market choice', async () => {
    mockPlan = planWith(false);
    await render(<ComparisonSheet />);
    expect(screen.queryByText('Auf drei Märkte aufteilen')).toBeNull();
    await fireEvent.press(screen.getByText(/^Mit Plus: auf drei Märkte aufteilen, 1,60\s€ günstiger/));
    expect(mockPush).toHaveBeenCalledWith('/plus');
  });
});

test('a missing article that is not loaded yet is never named by its internal id', async () => {
  const extra = item('x_15', [['lidl', 0.5]]);
  mockPlan = planForList([...mockCart, { productId: 'x_15', quantity: 1 }], [...mockProducts, extra], ['lidl', 'rewe', 'edeka']);
  await render(<ComparisonSheet />);
  expect(screen.getAllByText(/1 Artikel fehlt/).length).toBeGreaterThan(0);
  expect(screen.queryByText(/x_15/)).toBeNull();
});
