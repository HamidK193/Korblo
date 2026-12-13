import './red/native-mocks';
import { fireEvent, render, screen } from '@testing-library/react-native';

import { FilterSheet } from '@/components/filter-sheet';
import { DEFAULT_SEARCH_FILTERS, MAX_AGE_DAYS, searchSorts, type SearchSort } from '@/lib/search-filters';

jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);

const common = { visible: true, onClose: jest.fn(), resultLabel: '33 Treffer', onReset: jest.fn() };

test('only the sections passed in appear; the foot reads „N Treffer zeigen“', async () => {
  const view = await render(<FilterSheet {...common} canReset={false}
    sort={{ options: searchSorts(false), value: 'empfohlen' as SearchSort, onChange: jest.fn() }} />);
  expect(screen.getByRole('header', { name: 'Filter' })).toBeOnTheScreen();
  expect(screen.getByText('SORTIERUNG')).toBeOnTheScreen();
  expect(screen.queryByText('MÄRKTE')).toBeNull();
  expect(screen.queryByText('EIGENSCHAFTEN')).toBeNull();
  expect(screen.queryByText(/Kategorie:/)).toBeNull();
  expect(screen.getByRole('button', { name: '33 Treffer zeigen' })).toBeOnTheScreen();

  await view.rerender(<FilterSheet {...common} canReset={false}
    markets={{ value: undefined, onChange: jest.fn() }}
    category={{ options: [{ id: 'getraenke', label: 'Getränke', count: 4 }], value: undefined, onChange: jest.fn() }} />);
  expect(screen.queryByText('SORTIERUNG')).toBeNull();
  expect(screen.getByRole('radio', { name: 'Alle Märkte' })).toBeChecked();
  expect(screen.getByText('Kategorie: Alle')).toBeOnTheScreen();
});

test('sort options are radios with their names; only „Grundpreis“ has a hint', async () => {
  const onChange = jest.fn();
  await render(<FilterSheet {...common} canReset={false}
    sort={{ options: searchSorts(false), value: 'empfohlen' as SearchSort, onChange }} />);
  expect(screen.getAllByRole('radio')).toHaveLength(5);
  expect(screen.getByRole('radio', { name: /^Empfohlen/ })).toBeChecked();
  expect(screen.getByText('Je kg, l oder Stück, nur gleiche Einheiten')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('radio', { name: /^Preis/ }));
  expect(onChange).toHaveBeenLastCalledWith('preis');
});

test('properties are labelled switches with the former names', async () => {
  const onChange = jest.fn();
  const property = (key: keyof typeof DEFAULT_SEARCH_FILTERS, label: string) => ({ key, label, value: false, onChange });
  await render(<FilterSheet {...common} canReset={false} properties={[
    property('onlyDeals', 'Nur Angebote'), property('onlyBasics', 'Nur Basics'), property('onlyBio', 'Bio'),
    property('onlyPrivateLabel', 'Eigenmarke'), property('onlyRecent', `Höchstens ${MAX_AGE_DAYS} Tage alt`),
  ]} />);
  for (const name of ['Nur Angebote', 'Nur Basics', 'Bio', 'Eigenmarke', 'Höchstens 14 Tage alt']) {
    expect(screen.getByRole('switch', { name })).not.toBeChecked();
  }
  await fireEvent.press(screen.getByRole('switch', { name: 'Eigenmarke' }));
  expect(onChange).toHaveBeenLastCalledWith(true);
});

test('„Zurücksetzen“ is inactive without set filters and resets otherwise', async () => {
  const onReset = jest.fn();
  const view = await render(<FilterSheet {...common} onReset={onReset} canReset={false} />);
  expect(screen.getByRole('button', { name: 'Zurücksetzen' })).toBeDisabled();
  await view.rerender(<FilterSheet {...common} onReset={onReset} canReset />);
  expect(screen.getByRole('button', { name: 'Zurücksetzen' })).toBeEnabled();
  await fireEvent.press(screen.getByRole('button', { name: 'Zurücksetzen' }));
  expect(onReset).toHaveBeenCalled();
});

test('markets: the list is always open; tapping one market picks it and turns „Alle Märkte“ off by itself', async () => {
  const onChange = jest.fn();
  const view = await render(<FilterSheet {...common} canReset={false} markets={{ value: undefined, onChange }} />);
  expect(screen.getByRole('radio', { name: 'Alle Märkte' })).toBeChecked();
  expect(screen.getAllByRole('checkbox')).toHaveLength(3);
  await fireEvent.press(screen.getByRole('checkbox', { name: 'Rewe' }));
  expect(onChange).toHaveBeenLastCalledWith(['rewe']);

  await view.rerender(<FilterSheet {...common} canReset={false} markets={{ value: ['rewe'], onChange }} />);
  expect(screen.getByRole('radio', { name: 'Alle Märkte' })).not.toBeChecked();
  expect(screen.getByRole('checkbox', { name: 'Rewe' })).toBeChecked();
  await fireEvent.press(screen.getByRole('checkbox', { name: 'Lidl' }));
  expect(onChange).toHaveBeenLastCalledWith(['rewe', 'lidl']);
  // Den letzten Markt abwählen heißt wieder „Alle Märkte“.
  await fireEvent.press(screen.getByRole('checkbox', { name: 'Rewe' }));
  expect(onChange).toHaveBeenLastCalledWith(undefined);

  // Alle einzeln gewählt heißt ebenfalls „Alle Märkte“; der Tipp darauf setzt zurück.
  await view.rerender(<FilterSheet {...common} canReset={false} markets={{ value: ['rewe', 'lidl'], onChange }} />);
  await fireEvent.press(screen.getAllByRole('checkbox').find((box) => !box.props.accessibilityState?.checked)!);
  expect(onChange).toHaveBeenLastCalledWith(undefined);
  await fireEvent.press(screen.getByRole('radio', { name: 'Alle Märkte' }));
  expect(onChange).toHaveBeenLastCalledWith(undefined);
});

test('the category row opens the aisles with their number of offers', async () => {
  const onChange = jest.fn();
  await render(<FilterSheet {...common} canReset={false}
    category={{ options: [{ id: 'getraenke', label: 'Getränke', count: 4 }], value: undefined, onChange }} />);
  expect(screen.queryByText('Getränke · 4')).toBeNull();
  await fireEvent.press(screen.getByText('Kategorie: Alle'));
  await fireEvent.press(screen.getByText('Getränke · 4'));
  expect(onChange).toHaveBeenLastCalledWith('getraenke');
});
