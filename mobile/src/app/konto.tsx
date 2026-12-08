import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, View } from 'react-native';

import { LoginPanel } from '@/components/login-panel';
import { PrimaryButton, SecondaryButton } from '@/components/settings';
import { SheetScroll } from '@/components/sheet';
import { AppText, IconBadge } from '@/components/ui';
import { Colors, Inset, Spacing } from '@/constants/theme';
import { useFamily } from '@/state/family-state';

// Konto: anmelden (E-Mail-Code), abmelden, löschen. Mit Konto sind die Listen in App und Website
// gleich und lassen sich mit Familie & Gruppen teilen; ohne Konto bleibt alles auf dem Gerät.
export default function AccountSheet() {
  const { session, signOut, deleteAccount } = useFamily();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | undefined>();

  const run = async (action: () => Promise<void>, failText: string) => {
    setBusy(true);
    setError(undefined);
    try {
      await action();
    } catch {
      setError(failText);
    } finally {
      setBusy(false);
    }
  };

  if (session) {
    return (
      <SheetScroll contentContainerStyle={{ padding: Spacing.five, paddingTop: Spacing.six, gap: Spacing.four }}>
        <View style={{ alignItems: 'center', gap: Spacing.three }}>
          <IconBadge name={{ ios: 'person.crop.circle.badge.checkmark', android: 'verified_user', web: 'verified_user' }} size={64} />
          <AppText weight="extrabold" size={22}>
            Angemeldet
          </AppText>
          <AppText size={15} color={Colors.textSecondary}>
            {session.user.email}
          </AppText>
        </View>
        <PrimaryButton label="Familie & Gruppen" onPress={() => router.replace('/familie')} />
        <SecondaryButton label={busy ? 'Bitte warten …' : 'Abmelden'} onPress={() => run(signOut, 'Abmelden hat nicht geklappt.')} />
        <AppText size={12} color={Colors.textSecondary} style={{ textAlign: 'center' }}>
          Deine Listen liegen in deinem Konto und sind in der App und auf der Website gleich. Nach dem Abmelden bleibt eine
          Kopie auf diesem Gerät, die nicht mehr abgeglichen wird.
        </AppText>
        <Pressable
          onPress={() =>
            Alert.alert('Konto löschen?', 'Du verlässt alle Gruppen, und dein Konto wird mit seinen Listen endgültig gelöscht. Eine Kopie deiner Listen bleibt auf diesem Gerät.', [
              { text: 'Abbrechen', style: 'cancel' },
              { text: 'Löschen', style: 'destructive', onPress: () => run(deleteAccount, 'Das Konto konnte nicht gelöscht werden.') },
            ])
          }
          style={{ alignItems: 'center', paddingVertical: Inset.compact }}>
          <AppText weight="bold" size={14} color={Colors.danger}>
            Konto löschen
          </AppText>
        </Pressable>
        {error ? (
          <AppText size={13} color={Colors.danger} style={{ textAlign: 'center' }}>
            {error}
          </AppText>
        ) : null}
      </SheetScroll>
    );
  }

  return (
    <SheetScroll contentContainerStyle={{ padding: Spacing.five, paddingTop: Spacing.six, gap: Spacing.four }} keyboardShouldPersistTaps="handled">
      <View style={{ alignItems: 'center', gap: Spacing.three }}>
        <IconBadge name={{ ios: 'person.2', android: 'group', web: 'group' }} size={64} />
        <AppText weight="extrabold" size={24}>
          Gemeinsam einkaufen
        </AppText>
        <AppText size={15} color={Colors.textSecondary} style={{ textAlign: 'center' }}>
          Mit einem Konto sind deine Listen in der App und auf der Website gleich, und du kannst sie mit Familie oder Freunden
          live teilen. Alles andere geht ohne.
        </AppText>
      </View>

      <LoginPanel />

      <AppText size={12} color={Colors.textSecondary} style={{ textAlign: 'center' }}>
        Gespeichert werden deine E-Mail-Adresse, dein Anzeigename in Gruppen und deine Listen. Beim ersten Anmelden
        werden die Listen dieses Geräts in dein Konto übernommen.
      </AppText>

      <Pressable onPress={() => router.back()} style={{ alignItems: 'center', paddingVertical: Inset.compact }}>
        <AppText weight="bold" size={15} color={Colors.textSecondary}>
          Später
        </AppText>
      </Pressable>
    </SheetScroll>
  );
}
