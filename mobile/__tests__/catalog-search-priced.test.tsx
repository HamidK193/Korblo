import { act, renderHook, waitFor } from '@testing-library/react-native';

import type { Product } from '@/data/products';
import { loadCatalogPage } from '@/lib/catalog';
import { useCatalogSearch } from '@/lib/use-catalog-search';

const mockState = { priceData: { kind: 'live', loadedAt: '2026-12-14T08:00:00.000Z' } };
jest.mock('@/state/app-state', () => ({ useAppState: () => mockState }));
jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/lib/catalog', () => ({ ...jest.requireActual('@/lib/catalog'), loadCatalogPage: jest.fn() }));

const loadPage = loadCatalogPage as jest.MockedFunction<typeof loadCatalogPage>;
const item = (id: string, hasPrice: boolean): Product => ({
  id, name: `Zitronenlimo ${id}`, brand: '', categoryId: 'getraenke', packageSize: '1 l', unitAmount: 1, unit: 'l',
  imageUrl: '', prices: [], history: [], hasPrice,
});
const next = { name: 'Zitronenlimo z', articleId: 'z' };

beforeEach(() => loadPage.mockReset());

// Bei fester Preis-Ansicht bleibt der Preisfilter auch beim Blättern aktiv.
test('pricedOnly asks the server for priced articles only, also for the next page', async () => {
  loadPage.mockResolvedValue({ items: [item('a', false), item('b', true)], next });
  const { result } = await renderHook(() => useCatalogSearch('Zitronenlimo', undefined, { pricedOnly: true }));
  await waitFor(() => expect(result.current.loading).toBe(false));
  expect(loadPage).toHaveBeenLastCalledWith('Zitronenlimo', undefined, undefined, expect.anything(), { onlyPriced: true });
  expect(result.current.items.map((product) => product.id)).toEqual(['b']);
  expect(result.current.hasMore).toBe(true);

  loadPage.mockResolvedValue({ items: [item('d', true)] });
  result.current.loadMore();
  await waitFor(() => expect(result.current.items.map((product) => product.id)).toEqual(['b', 'd']));
  expect(loadPage).toHaveBeenLastCalledWith('Zitronenlimo', undefined, next, expect.anything(), { onlyPriced: true });
  expect(result.current.hasMore).toBe(false);
});

// Die Zuordnung beim Kassenbon sucht weiter im ganzen Katalog (dort entstehen neue Preise).
test('without pricedOnly the whole catalog is asked and all articles stay', async () => {
  loadPage.mockResolvedValue({ items: [item('a', false), item('c', false)], next });
  const { result } = await renderHook(() => useCatalogSearch('Zitronenlimo'));
  await waitFor(() => expect(result.current.loading).toBe(false));
  expect(loadPage).toHaveBeenLastCalledWith('Zitronenlimo', undefined, undefined, expect.anything(), { onlyPriced: false });
  expect(result.current.items.map((product) => product.id)).toEqual(['a', 'c']);
  expect(result.current.hasMore).toBe(true);
});

test('pagination after the automatic fallback keeps the category, term and wider catalogue', async () => {
  loadPage.mockResolvedValueOnce({ items: [] }).mockResolvedValueOnce({ items: [item('a', false)], next });
  const { result } = await renderHook(() => useCatalogSearch('paper towels', 'drogerie-haushalt', {
    pricedOnly: true, fallbackToUnpriced: true, preferServerOrder: true,
  }));
  await waitFor(() => expect(result.current.includesUnpriced).toBe(true));
  expect(result.current.items.map((product) => product.id)).toEqual(['a']);
  expect(loadPage).toHaveBeenNthCalledWith(1, 'paper towels', 'drogerie-haushalt', undefined, expect.anything(), { onlyPriced: true });
  expect(loadPage).toHaveBeenNthCalledWith(2, 'paper towels', 'drogerie-haushalt', undefined, expect.anything(), { onlyPriced: false });

  loadPage.mockResolvedValue({ items: [item('b', false)] });
  await act(() => result.current.loadMore());
  await waitFor(() => expect(result.current.items.map((product) => product.id)).toEqual(['a', 'b']));
  expect(loadPage).toHaveBeenNthCalledWith(3, 'paper towels', 'drogerie-haushalt', next, expect.anything(), { onlyPriced: false });
});

test('a late response from the previous wider catalogue cannot replace a new search', async () => {
  let finishOldResponse: (value: Awaited<ReturnType<typeof loadCatalogPage>>) => void = () => undefined;
  const oldResponse = new Promise<Awaited<ReturnType<typeof loadCatalogPage>>>((resolve) => {
    finishOldResponse = resolve;
  });
  loadPage.mockImplementation(async (query, _category, _cursor, _signal, options) => {
    if (query === 'Klopapier') return options?.onlyPriced ? { items: [] } : oldResponse;
    return { items: [item('neu', true)] };
  });
  const { result, rerender } = await renderHook(({ query }) => useCatalogSearch(query, undefined, {
    pricedOnly: true, fallbackToUnpriced: true, preferServerOrder: true,
  }), { initialProps: { query: 'Klopapier' } });
  await waitFor(() => expect(loadPage).toHaveBeenCalledTimes(2));
  const oldSignal = loadPage.mock.calls[1][3];
  await rerender({ query: 'Müllbeutel' });
  await waitFor(() => expect(result.current.items.map((product) => product.id)).toEqual(['neu']));
  await act(async () => finishOldResponse({ items: [item('alt', false)] }));
  expect(oldSignal?.aborted).toBe(true);
  expect(result.current.includesUnpriced).toBe(false);
  expect(result.current.items.map((product) => product.id)).toEqual(['neu']);
});
