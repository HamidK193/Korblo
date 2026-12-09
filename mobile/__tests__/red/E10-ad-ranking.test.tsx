import './native-mocks';
import { render, screen, within } from '@testing-library/react-native';
import { Text, View } from 'react-native';
import { AdSlot, PriceRanking } from '@/components/ui';
import { testProduct } from './fixtures';

test('E10/A31: the price ranking has no ad slot; an Anzeige stays a separate, labelled block outside the list', async () => {
  await render(
    <View>
      <PriceRanking product={testProduct} />
      <AdSlot><Text>Beispielwerbung</Text></AdSlot>
    </View>,
  );
  const list = screen.getByLabelText('Preisvergleich');
  const names = within(list).getAllByLabelText(/Preis bei /).map((row) => row.props.accessibilityLabel);
  // Aufsteigend nach Preis, unabhängig von der Anzeige.
  expect(names).toEqual(['Preis bei Lidl', 'Preis bei Aldi Süd', 'Preis bei Rewe']);
  expect(within(list).queryByText('Anzeige')).not.toBeOnTheScreen();
  expect(within(list).queryByText('Beispielwerbung')).not.toBeOnTheScreen();
  const ad = screen.getByLabelText('Anzeige');
  expect(within(ad).getByText('Anzeige')).toBeOnTheScreen();
  expect(within(ad).getByText('Beispielwerbung')).toBeOnTheScreen();
});
