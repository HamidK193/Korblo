import { useRouter } from 'expo-router';
import { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import * as Linking from 'expo-linking';

import { Colors } from '@/constants/theme';
import { currentInvitation, INVITATION_ROUTE } from '@/lib/group-invitation';
import { completeAuthFromUrl } from '@/lib/social-auth';

// Rueckleitung nach der Anmeldung im Browser, falls das System die App direkt oeffnet
// (sonst uebernimmt openAuthSessionAsync die Adresse). Danach zurueck zum Start.
export default function AuthCallbackScreen() {
  const router = useRouter();
  const url = Linking.useLinkingURL();

  useEffect(() => {
    if (!url) return;
    let active = true;
    completeAuthFromUrl(url)
      .catch(() => undefined)
      .finally(() => {
        if (!active) return;
        if (currentInvitation()?.code) router.dismissTo(INVITATION_ROUTE);
        else router.replace('/');
      });
    return () => { active = false; };
  }, [router, url]);

  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: Colors.background }}>
      <ActivityIndicator color={Colors.primary} />
    </View>
  );
}
