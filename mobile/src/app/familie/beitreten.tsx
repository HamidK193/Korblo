import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { groupKindLabel } from '@/i18n/catalog-labels';
import { useLanguage } from '@/i18n/language';

import { PlusRequiredNote } from '@/components/plus-required';
import { inputStyle, Page, PrimaryButton, SecondaryButton } from '@/components/settings';
import { AppText, AppTextInput, Card } from '@/components/ui';
import { Colors, Spacing } from '@/constants/theme';
import { familyErrorText, PLUS_REQUIRED_TEXT, previewInvite, type InvitePreview } from '@/lib/family';
import { useFamily } from '@/state/family-state';

// Einladung annehmen: Code eingeben (oder per Link), Gruppe ansehen, beitreten.
export default function JoinGroupScreen() {
  const { t } = useLanguage();
  const params = useLocalSearchParams<{ code?: string }>();
  const { session, joinGroup } = useFamily();
  const [code, setCode] = useState((params.code ?? '').toUpperCase());
  const [displayName, setDisplayName] = useState(session?.user.email?.split('@')[0] ?? '');
  const [preview, setPreview] = useState<InvitePreview | undefined>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | undefined>();

  if (!session) {
    return (
      <Page>
        <AppText size={15}>{t('groups.signInManual')}</AppText>
        <PrimaryButton label={t('account.signIn')} onPress={() => router.push('/konto')} />
      </Page>
    );
  }

  const check = async () => {
    setBusy(true);
    setError(undefined);
    try {
      const found = await previewInvite(code);
      if (!found) setError('Der Code ist ungültig oder abgelaufen.');
      setPreview(found);
    } catch (failure) {
      setError(familyErrorText(failure));
    } finally {
      setBusy(false);
    }
  };

  const join = async () => {
    setBusy(true);
    setError(undefined);
    try {
      const id = await joinGroup(code, displayName.trim());
      router.replace({ pathname: '/familie/[id]', params: { id } });
    } catch (failure) {
      setError(familyErrorText(failure));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Page>
      <View style={{ gap: Spacing.two }}>
        <AppText weight="bold" size={13} color={Colors.textSecondary}>
          {t('groups.codeHeading')}
        </AppText>
        <AppTextInput
          accessibilityLabel={t('groups.code')}
          value={code}
          onChangeText={(text) => {
            setCode(text.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8));
            setPreview(undefined);
          }}
          placeholder="ABCD2345"
          placeholderTextColor={Colors.textSecondary}
          autoCapitalize="characters"
          autoCorrect={false}
          style={[inputStyle(), { fontSize: 22, letterSpacing: 4, fontWeight: '700', textAlign: 'center' }]}
        />
      </View>

      {preview ? (
        <>
          <Card style={{ gap: Spacing.one, alignItems: 'center' }}>
            <AppText size={36}>{preview.emoji}</AppText>
            <AppText weight="extrabold" size={19}>
              {preview.name}
            </AppText>
            <AppText size={13} color={Colors.textSecondary}>
              {groupKindLabel(preview.kind, t)} · {t(preview.memberCount === 1 ? 'groups.member' : 'groups.members', { count: preview.memberCount })}
            </AppText>
          </Card>
          <View style={{ gap: Spacing.two }}>
            <AppText weight="bold" size={13} color={Colors.textSecondary}>
              {t('groups.displayHeading')}
            </AppText>
            <AppTextInput accessibilityLabel={t('groups.displayName')} value={displayName} onChangeText={setDisplayName} placeholder="z. B. Anna" placeholderTextColor={Colors.textSecondary} maxLength={30} style={inputStyle()} />
          </View>
          <PrimaryButton label={busy ? t('groups.joining') : t('groups.join')} disabled={busy || displayName.trim().length === 0} onPress={join} />
        </>
      ) : (
        <PrimaryButton label={busy ? t('groups.checking') : t('groups.checkCode')} disabled={busy || code.length !== 8} onPress={check} />
      )}

      {error === PLUS_REQUIRED_TEXT ? (
        <PlusRequiredNote text={error} />
      ) : error ? (
        <AppText size={13} color={Colors.danger}>
          {error}
        </AppText>
      ) : null}
      <SecondaryButton label={t('common.cancel')} onPress={() => router.back()} />
    </Page>
  );
}
