import { render } from '@testing-library/react-native';

import { CategoryIcon } from '@/components/category-icon';

// Koordination 13.12.2026: Die Schrift-Kachel eines Hähnchenartikels zeigte einen Fisch, weil „Fleisch, Wurst &
// Fisch“ ein Fisch-Symbol hatte. Jetzt neutral (Gabel und Messer).
test('the meat, sausage and fish category has a neutral symbol, not a fish', async () => {
  const { toJSON } = await render(<CategoryIcon id="fleisch-fisch" />);
  const svg = JSON.stringify(toJSON());
  expect(svg).not.toContain('M3 12c3-4.5 9-6 14-2');
  expect(svg).toContain('M6 3v5a2 2 0 0 0 4 0V3');
});
