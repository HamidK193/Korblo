import { useFocusEffect, useNavigation, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator } from 'react-native';

import { useLanguage } from '@/i18n/language';

import { LoginPanel } from '@/components/login-panel';
import { PlusRequiredNote } from '@/components/plus-required';
import { Page, PrimaryButton, SecondaryButton } from '@/components/settings';
import { AppText } from '@/components/ui';
import { Colors } from '@/constants/theme';
import { displayNameFor } from '@/lib/cloud-lists';
import { familyErrorText, joinHousehold, PLUS_REQUIRED_TEXT } from '@/lib/family';
import { clearInvitation, currentInvitation, INVALID_INVITATION, useInvitation } from '@/lib/group-invitation';
import { useFamily } from '@/state/family-state';

export default function InvitationScreen() {
  const { t } = useLanguage();
  const router = useRouter();
  const invitation = useInvitation();
  const navigation = useNavigation();
  const { authReady, available, session, refresh } = useFamily();
  const user = session?.user;
  const userId = user?.is_anonymous ? undefined : user?.id;
  const displayName = displayNameFor(user?.email);
  const [failure, setFailure] = useState<{ invitation: typeof invitation; userId: string; text: string }>();
  const error = failure?.invitation === invitation && failure?.userId === userId ? failure?.text : undefined;

  useEffect(() => {
    const unsubscribe = navigation.addListener('removed', () => {
      if (invitation) clearInvitation(invitation);
    });
    // Expo Router meldet die Entfernung direkt nach dem Aufräumen der Seite.
    return () => queueMicrotask(unsubscribe);
  }, [invitation, navigation]);

  useFocusEffect(useCallback(() => {
    const code = invitation?.code;
    if (!authReady || !invitation || !code || !userId || error) return;
    let active = true;
    const stillCurrent = () => active && currentInvitation() === invitation;
    void invitation.join(userId, () => joinHousehold(code, displayName, userId))
      .then(async (id) => {
        if (!stillCurrent()) return;
        // Nach einem Ladefehler nur das Laden wiederholen, auch bei einmalig nutzbaren Einladungen.
        await refresh();
        if (!stillCurrent()) return;
        clearInvitation(invitation, true);
        router.replace({ pathname: '/familie/[id]', params: { id } });
      })
      .catch((cause: unknown) => {
        if (stillCurrent()) setFailure({ invitation, userId, text: familyErrorText(cause) });
      });
    return () => { active = false; };
  }, [authReady, displayName, error, invitation, refresh, router, userId]));

  const close = () => {
    if (invitation) clearInvitation(invitation);
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };

  return (
    <Page keyboardShouldPersistTaps="handled">
      {!invitation?.code ? (
        <AppText accessibilityLiveRegion="polite">{t('groups.invalidCode')}</AppText>
      ) : !available ? (
        <AppText>{t('groups.invitesUnavailable')}</AppText>
      ) : !authReady ? (
        <ActivityIndicator color={Colors.primary} accessibilityLabel={t('groups.checkingLogin')} />
      ) : !userId ? (
        <>
          <AppText>{t('groups.signInToJoin')}</AppText>
          <LoginPanel heading={false} />
        </>
      ) : error ? (
        <>
          {error === PLUS_REQUIRED_TEXT ? <PlusRequiredNote text={error} /> : <AppText accessibilityLiveRegion="polite">{error === INVALID_INVITATION ? t('groups.invalidCode') : error}</AppText>}
          {error !== INVALID_INVITATION && error !== PLUS_REQUIRED_TEXT ? (
            <PrimaryButton label={t('common.retry')} onPress={() => setFailure(undefined)} />
          ) : null}
        </>
      ) : (
        <ActivityIndicator color={Colors.primary} accessibilityLabel={t('groups.accepting')} />
      )}
      <SecondaryButton label={t('common.close')} onPress={close} />
    </Page>
  );
}
