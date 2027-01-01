import { Redirect } from 'expo-router';
import { useCallback } from 'react';

import { PlayLicensePurchase } from '@/components/play-license-purchase';
import { Page } from '@/components/settings';
import { AppText } from '@/components/ui';
import { PLAY_LICENSE_TEST_IN_APP, playLicenseTestAllowed, usePlayLicenseTestAccess } from '@/lib/play-license-test-access';
import { useFamily } from '@/state/family-state';

export default function PlayLicenseTestScreen() {
  const { session } = useFamily();
  const access = usePlayLicenseTestAccess(session);
  const authorize = useCallback(() => playLicenseTestAllowed(session), [session]);

  if (!PLAY_LICENSE_TEST_IN_APP) return <Redirect href="/plus" />;
  return (
    <Page>
      {access === 'allowed' ? <PlayLicensePurchase authorize={authorize} /> : (
        <AppText accessibilityLiveRegion="polite">
          {access === 'checking' ? 'Lizenztestkonto wird geprüft …' : 'Die Play-Kaufprüfung ist nur mit deinem freigeschalteten Korblo-Konto verfügbar.'}
        </AppText>
      )}
    </Page>
  );
}
