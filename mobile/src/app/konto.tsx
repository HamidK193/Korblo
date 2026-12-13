import { router } from 'expo-router';
import { useEffect, useState } from 'react';

import { LoginPanel } from '@/components/login-panel';
import { Page } from '@/components/settings';
import { AppText } from '@/components/ui';
import { Colors, Spacing } from '@/constants/theme';
import { useFamily } from '@/state/family-state';

// „Anmelden“ als normale Seite (Titel setzt der Stack in _layout.tsx). Abmelden und Konto löschen
// stehen im Profil unter „Konto“. Nach erfolgreicher Anmeldung geht es zurück, woher man kam.
export default function AccountScreen() {
  const { session } = useFamily();
  const signedIn = Boolean(session);
  // Beim Öffnen schon angemeldet (z. B. über Familie & Gruppen): nicht gleich wieder schließen.
  const [signedInAtStart] = useState(signedIn);

  useEffect(() => {
    if (!signedIn || signedInAtStart) return;
    if (router.canGoBack()) router.back();
    else router.replace('/profil');
  }, [signedIn, signedInAtStart]);

  if (session) {
    return (
      <Page>
        <AppText size={15}>Angemeldet als {session.user.email}.</AppText>
        <AppText size={13} color={Colors.textSecondary}>
          Abmelden und Konto löschen findest du im Profil unter „Konto“.
        </AppText>
      </Page>
    );
  }

  return (
    <Page contentStyle={{ gap: Spacing.four }}>
      <AppText size={15} color={Colors.textSecondary}>
        Mit Konto sind deine Körbe in der App und auf korblo.de gleich, und du kannst sie mit Familie oder Freunden teilen.
      </AppText>
      {/* Der Kopf heißt schon „Anmelden“; keine zweite Überschrift im Inhalt (Durchgang 13.12.2026). */}
      <LoginPanel heading={false} />
    </Page>
  );
}
