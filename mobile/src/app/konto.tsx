import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';

import { useLanguage } from '@/i18n/language';

import { LoginPanel } from '@/components/login-panel';
import { Page } from '@/components/settings';
import { AppText } from '@/components/ui';
import { Colors, Spacing } from '@/constants/theme';
import { useFamily } from '@/state/family-state';

// „Anmelden“ als normale Seite (Titel setzt der Stack in _layout.tsx). Abmelden und Konto löschen
// stehen im Profil unter „Konto“. Nach erfolgreicher Anmeldung geht es zurück, woher man kam.
export default function AccountScreen() {
  const router = useRouter();
  const { t } = useLanguage();
  const { session } = useFamily();
  const signedIn = Boolean(session);
  // Beim Öffnen schon angemeldet (z. B. über Familie & Gruppen): nicht gleich wieder schließen.
  const [signedInAtStart] = useState(signedIn);

  useEffect(() => {
    if (!signedIn || signedInAtStart) return;
    if (router.canGoBack()) router.back();
    else router.replace('/profil');
  }, [router, signedIn, signedInAtStart]);

  if (session) {
    return (
      <Page>
        <AppText size={15}>{t('account.signedIn', { email: session.user.email ?? '' })}.</AppText>
        <AppText size={13} color={Colors.textSecondary}>
          {t('account.controls')}
        </AppText>
      </Page>
    );
  }

  return (
    <Page keyboardShouldPersistTaps="handled" contentStyle={{ gap: Spacing.four }}>
      <AppText size={15} color={Colors.textSecondary}>
        {t('account.syncIntro')}
      </AppText>
      {/* Der Kopf heißt schon „Anmelden“; keine zweite Überschrift im Inhalt (Durchgang 13.12.2026). */}
      <LoginPanel heading={false} />
    </Page>
  );
}
