import './red/native-mocks';
import { fireEvent, render, screen } from '@testing-library/react-native';

import { SearchFilterSheet } from '@/components/search-filter-sheet';
import { DEFAULT_SEARCH_FILTERS, type SearchFilters } from '@/lib/search-filters';

const sheet = (filters: SearchFilters, distanceAvailable: boolean, onChange = jest.fn()) =>
  render(<SearchFilterSheet visible filters={filters} distanceAvailable={distanceAvailable} resultCount={3}
    onChange={onChange} onReset={jest.fn()} onClose={jest.fn()} />);

test('Eigenmarke and „Höchstens 14 Tage alt“ are labelled switches next to Bio', async () => {
  const onChange = jest.fn();
  await sheet(DEFAULT_SEARCH_FILTERS, false, onChange);
  const privateLabel = screen.getByRole('switch', { name: 'Eigenmarke' });
  expect(privateLabel).not.toBeChecked();
  await fireEvent.press(privateLabel);
  expect(onChange).toHaveBeenLastCalledWith({ ...DEFAULT_SEARCH_FILTERS, onlyPrivateLabel: true });
  await fireEvent.press(screen.getByRole('switch', { name: 'Höchstens 14 Tage alt' }));
  expect(onChange).toHaveBeenLastCalledWith({ ...DEFAULT_SEARCH_FILTERS, onlyRecent: true });
  expect(screen.getByRole('switch', { name: 'Bio' })).toBeTruthy();
});

test('Entfernung is offered last only with a location; without one Empfohlen is checked', async () => {
  const onChange = jest.fn();
  const view = await sheet({ ...DEFAULT_SEARCH_FILTERS, sort: 'entfernung' }, false, onChange);
  expect(screen.getAllByRole('radio')).toHaveLength(5);
  expect(screen.queryByRole('radio', { name: /^Entfernung/ })).toBeNull();
  expect(screen.getByRole('radio', { name: /^Empfohlen/ })).toBeChecked();

  await view.rerender(<SearchFilterSheet visible filters={{ ...DEFAULT_SEARCH_FILTERS, sort: 'entfernung' }} distanceAvailable
    resultCount={3} onChange={onChange} onReset={jest.fn()} onClose={jest.fn()} />);
  const radios = screen.getAllByRole('radio');
  expect(radios).toHaveLength(6);
  expect(radios[5]).toBe(screen.getByRole('radio', { name: /^Entfernung/ }));
  expect(radios[5]).toBeChecked();
  await fireEvent.press(screen.getByRole('radio', { name: /^Preis/ }));
  expect(onChange).toHaveBeenLastCalledWith({ ...DEFAULT_SEARCH_FILTERS, sort: 'preis' });
});
