import './red/native-mocks';
import { fireEvent, render, screen } from '@testing-library/react-native';

import { ResultBar } from '@/components/result-bar';
import { activeFilterChips, DEFAULT_SEARCH_FILTERS, type SearchFilters } from '@/lib/search-filters';

const bar = async (props: Partial<Parameters<typeof ResultBar>[0]> = {}) => {
  const handlers = { onOpenFilter: jest.fn(), onLayoutChange: jest.fn(), onRemove: jest.fn(), onClearAll: jest.fn() };
  const view = await render(<ResultBar count="33 Treffer" filterCount={0} layout="grid" {...handlers} {...props} />);
  return { ...handlers, view };
};

test('shows the count, „Filter“ and the switch Kacheln ↔ Liste with its selected state', async () => {
  const { onLayoutChange, onOpenFilter } = await bar();
  expect(screen.getByText('33 Treffer')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Kacheln' })).toBeSelected();
  expect(screen.getByRole('button', { name: 'Liste' })).not.toBeSelected();
  await fireEvent.press(screen.getByRole('button', { name: 'Liste' }));
  expect(onLayoutChange).toHaveBeenLastCalledWith('list');
  await fireEvent.press(screen.getByRole('button', { name: 'Filter' }));
  expect(onOpenFilter).toHaveBeenCalled();
});

test('the list view selects „Liste“; set filters read „Filter (2)“', async () => {
  await bar({ layout: 'list', filterCount: 2 });
  expect(screen.getByRole('button', { name: 'Liste' })).toBeSelected();
  expect(screen.getByRole('button', { name: 'Kacheln' })).not.toBeSelected();
  expect(screen.getByText(/Filter/)).toHaveTextContent('Filter (2)');
  expect(screen.getByRole('button', { name: 'Filter, 2 gesetzt' })).toBeOnTheScreen();
});

test('chips only for set filters; „×“ removes one, „Alle löschen“ all', async () => {
  const none = await bar({ chips: activeFilterChips(DEFAULT_SEARCH_FILTERS) });
  expect(screen.queryByText('Alle löschen')).toBeNull();
  await none.view.unmount();

  const filters: SearchFilters = { ...DEFAULT_SEARCH_FILTERS, onlyBio: true, sort: 'preis' };
  const { onRemove, onClearAll } = await bar({ filterCount: 2, chips: activeFilterChips(filters) });
  expect(screen.getByRole('button', { name: 'Sortierung: Preis entfernen' })).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Bio entfernen' }));
  expect(onRemove).toHaveBeenLastCalledWith('onlyBio');
  await fireEvent.press(screen.getByText('Alle löschen'));
  expect(onClearAll).toHaveBeenCalled();
});

test('the markets pill reads „Alle Märkte“, „Rewe“ or „3 Märkte“ and only appears when asked for', async () => {
  const onPress = jest.fn();
  const plain = await bar();
  expect(screen.queryByText(/Märkte/)).toBeNull();
  await plain.view.unmount();

  const all = await bar({ markets: { storeIds: undefined, onPress } });
  expect(screen.getByRole('button', { name: 'Märkte: Alle Märkte' })).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Märkte: Alle Märkte' }));
  expect(onPress).toHaveBeenCalled();
  await all.view.unmount();

  const one = await bar({ markets: { storeIds: ['rewe'], onPress } });
  expect(screen.getByRole('button', { name: 'Märkte: Rewe' })).toBeOnTheScreen();
  await one.view.unmount();

  await bar({ markets: { storeIds: ['rewe', 'lidl', 'aldi'], onPress } });
  expect(screen.getByRole('button', { name: 'Märkte: 3 Märkte' })).toBeOnTheScreen();
});

test('with the markets pill (Angebote) pills and switch share one line and the count stands below, like on the iPhone', async () => {
  await bar({ count: '101 Angebote', markets: { storeIds: undefined, onPress: jest.fn() } });
  expect(screen.getByText('101 Angebote')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Märkte: Alle Märkte' })).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Filter' })).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Kacheln' })).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Liste' })).toBeOnTheScreen();
});
