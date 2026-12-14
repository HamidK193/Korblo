import { renderHook, waitFor } from '@testing-library/react-native';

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

// Betreiberentscheidung 14.12.2026: Suche und Kategorie ohne Artikel ohne Preis. Der Server filtert
// (catalog_page.only_priced), auch beim Blättern; was trotzdem ohne Preis ankommt, fällt in der App weg.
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
