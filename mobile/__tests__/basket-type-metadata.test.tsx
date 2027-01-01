import { renderHook, waitFor } from '@testing-library/react-native';

import { getProduct } from '@/data/products';
import { useBasketProducts } from '@/lib/use-basket';

const toiletPaper = 'toilet_paper_10';
const kitchenRolls = 'kitchen_towels_4';
const mockTypeRead = jest.fn();
let mockPricesAvailable = false;
const mockState = {
  cart: [{ productId: toiletPaper, quantity: 2 }, { productId: kitchenRolls, quantity: 1 }],
  nearby: null,
  priceData: { kind: 'live', loadedAt: '2026-12-29T10:00:00Z' },
};
jest.mock('@/state/app-state', () => ({ useAppState: () => mockState }));
jest.mock('@/state/plus-state', () => ({ usePlus: () => ({ active: false }) }));
jest.mock('@/lib/supabase', () => ({
  supabase: {
    from: (table: string) => {
      let offerType: string | undefined;
      const request = {
        select: jest.fn().mockReturnThis(),
        in: jest.fn(function (this: unknown, column: string, values: string[]) {
          mockTypeRead(table, column, values);
          return this;
        }),
        abortSignal: jest.fn().mockReturnThis(),
        order: jest.fn().mockReturnThis(),
        eq: jest.fn(function (this: unknown, column: string, value: string) {
          if (column === 'basic_type') offerType = value;
          return this;
        }),
        returns: jest.fn(async () => ({
          error: null,
          data: table === 'product_types' ? [
            { id: toiletPaper, name: 'Toilettenpapier (je 10 Rollen)', reference_amount: '10', reference_unit: 'Rollen' },
            { id: kitchenRolls, name: 'Küchenrollen (je 4 Rollen)', reference_amount: 4, reference_unit: 'Rollen' },
            { id: 'foreign_1', name: 'Unerwartet', reference_amount: 1, reference_unit: 'Stück' },
          ] : mockPricesAvailable && offerType === toiletPaper ? [
            { basic_type: toiletPaper, basic_name: 'Toilettenpapier (je 10 Rollen)', reference_amount: 10,
              reference_unit: 'Rollen', retailer_name: 'Lidl', price: 2, comparable_price: 2,
              observed_at: '2026-12-29', package: { total: 10, unit: 'Rollen' } },
          ] : [],
        })),
      };
      return request;
    },
  },
}));

test('a synced basket resolves known type IDs without prices and shows observations when they arrive', async () => {
  expect(getProduct(toiletPaper)).toBeUndefined();
  expect(getProduct(kitchenRolls)).toBeUndefined();
  const { result, rerender } = await renderHook(() => useBasketProducts());

  await waitFor(() => expect(result.current.loading).toBe(false));
  expect(mockTypeRead).toHaveBeenCalledWith('product_types', 'id', [kitchenRolls, toiletPaper]);
  expect(result.current.products.map(({ id, name, packageSize, prices }) => [id, name, packageSize, prices])).toEqual([
    [toiletPaper, 'Toilettenpapier', '10 Rollen', []],
    [kitchenRolls, 'Küchenrollen', '4 Rollen', []],
  ]);
  expect(getProduct('foreign_1')).toBeUndefined();
  expect(getProduct(toiletPaper)?.name).toBe('Toilettenpapier');

  mockPricesAvailable = true;
  mockState.priceData = { kind: 'live', loadedAt: '2026-12-29T12:00:00Z' };
  await rerender();
  await waitFor(() => expect(result.current.find(toiletPaper)?.prices).toEqual([
    expect.objectContaining({ price: 2, storeId: 'lidl', demo: false, observedAt: '2026-12-29' }),
  ]));
  expect(result.current.find(kitchenRolls)?.prices).toEqual([]);
  expect(mockTypeRead).toHaveBeenCalledTimes(1);
});
