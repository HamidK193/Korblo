import './red/native-mocks';
import { fireEvent, render, screen, within } from '@testing-library/react-native';

import { ResultBar, stackedResultBar } from '@/components/result-bar';
import { searchPlaceholder } from '@/components/search-screen';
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

// Durchgang 13.12.2026, große Schrift: ab Schrift 1,1 (oder unter 380 dp Breite) steht die Kopfzeile von „Angebote“
// geplant in zwei Zeilen (Märkte und Filter, darunter Anzahl und Umschalter); das Suchfeld kürzt den Platzhalter.
test('large font or a narrow phone stacks the offers header into two planned lines', async () => {
  expect(stackedResultBar({ fontScale: 1, width: 411 })).toBe(false);
  expect(stackedResultBar({ fontScale: 1.1, width: 411 })).toBe(false);
  expect(stackedResultBar({ fontScale: 1.3, width: 411 })).toBe(true);
  expect(stackedResultBar({ fontScale: 1, width: 360 })).toBe(true);

  // Die Test-Umgebung meldet Schrift 2: alles bleibt erreichbar, die Anzahl steht in der Zeile des Umschalters.
  await bar({ count: '101 Angebote', markets: { storeIds: undefined, onPress: jest.fn() } });
  // Kleinster Block um den Umschalter, der auch die Anzahl enthält: darin keine Märkte-Pille.
  let row = screen.getByRole('button', { name: 'Kacheln' }).parent;
  while (row && !within(row).queryByText('101 Angebote')) row = row.parent;
  expect(row).toBeTruthy();
  expect(within(row!).queryByText('Alle Märkte')).toBeNull();
  expect(screen.getByRole('button', { name: 'Märkte: Alle Märkte' })).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Filter' })).toBeOnTheScreen();
});

test('the search placeholder drops „suchen“ at large font', () => {
  expect(searchPlaceholder(1)).toBe('Produkt oder Marke suchen');
  expect(searchPlaceholder(1.3)).toBe('Produkt oder Marke');
});
