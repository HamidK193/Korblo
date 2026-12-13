import { Alert, Linking } from 'react-native';

import { openLink } from '@/lib/open-link';

test('a link that cannot be opened names the address instead of doing nothing', async () => {
  const open = jest.spyOn(Linking, 'openURL').mockRejectedValueOnce(new Error('kein Browser'));
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  openLink('https://korblo.de/support/');
  await new Promise((resolve) => setImmediate(resolve));
  expect(open).toHaveBeenCalledWith('https://korblo.de/support/');
  expect(alert).toHaveBeenCalledWith('Link lässt sich nicht öffnen', 'Die Adresse ist https://korblo.de/support/');
  open.mockRestore();
  alert.mockRestore();
});
