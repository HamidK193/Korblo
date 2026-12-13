import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';

import { SheetHeader } from '@/components/sheet-header';

// Durchgang 13.12.2026: ein Kopf für alle Blätter (Titel als Überschrift, rechts „Schließen“).
jest.mock('expo-router', () => ({ router: { back: jest.fn() } }));
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));

test('the sheet title is a header and „Schließen“ goes back unless told otherwise', async () => {
  await render(<SheetHeader title="Preis melden" />);
  expect(screen.getByRole('header', { name: 'Preis melden' })).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Schließen' }));
  expect(router.back).toHaveBeenCalledTimes(1);

  const onClose = jest.fn();
  await render(<SheetHeader title="Filter" onClose={onClose} />);
  await fireEvent.press(screen.getByRole('button', { name: 'Schließen' }));
  expect(onClose).toHaveBeenCalledTimes(1);
  expect(router.back).toHaveBeenCalledTimes(1);
});
