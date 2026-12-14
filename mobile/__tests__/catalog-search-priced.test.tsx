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

// Betreiberentscheidung 14.12.2026: Suche und Kategorie ohne Artikel ohne Preis.
test('pricedOnly hides articles without a price and keeps paging while pages bring new priced ones', async () => {
  loadPage.mockResolvedValue({ items: [item('a', false), item('b', true)], next });
  const { result } = await renderHook(() => useCatalogSearch('Zitronenlimo', undefined, { pricedOnly: true }));
  await waitFor(() => expect(result.current.loading).toBe(false));
  expect(result.current.items.map((product) => product.id)).toEqual(['b']);
  expect(result.current.hasMore).toBe(true);
});

// Ohne Suchwort sortiert der Server nur nach Namen: Seiten voller Artikel ohne Preis nicht bis zum Ende abrufen.
test('pricedOnly stops paging after a page without any priced article', async () => {
  loadPage.mockResolvedValue({ items: [item('a', false), item('c', false)], next });
  const { result } = await renderHook(() => useCatalogSearch('Zitronenlimo', undefined, { pricedOnly: true }));
  await waitFor(() => expect(result.current.loading).toBe(false));
  expect(result.current.items).toEqual([]);
  expect(result.current.hasMore).toBe(false);
  result.current.loadMore();
  expect(loadPage).toHaveBeenCalledTimes(1);
});

// Die Zuordnung beim Kassenbon sucht weiter im ganzen Katalog (dort entstehen neue Preise).
test('without pricedOnly all catalog articles stay', async () => {
  loadPage.mockResolvedValue({ items: [item('a', false), item('c', false)], next });
  const { result } = await renderHook(() => useCatalogSearch('Zitronenlimo'));
  await waitFor(() => expect(result.current.loading).toBe(false));
  expect(result.current.items.map((product) => product.id)).toEqual(['a', 'c']);
  expect(result.current.hasMore).toBe(true);
});
