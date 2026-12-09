import { router } from 'expo-router';
import { Alert, Share, View } from 'react-native';

import { Group, Page, Row, SecondaryButton, ToggleRow } from '@/components/settings';
import { AppText } from '@/components/ui';
import { Colors, Inset, Radius, Spacing } from '@/constants/theme';
import { useAppState } from '@/state/app-state';

export default function PrivacyScreen() {
  const state = useAppState();
  const { consent, updateConsent, resetAllData } = state;

  const exportData = () => {
    const { lists, favorites, location, activeStoreIds, notifications, alarms, trips } = state;
    Share.share({
      title: 'Korblo-Daten',
      message: JSON.stringify({ lists, favorites, location, activeStoreIds, notifications, consent, alarms, trips }, null, 2),
    });
  };

  const deleteData = () =>
    Alert.alert('Alle Daten löschen?', 'Listen, Favoriten, Preisalarme und Einstellungen werden auf diesem Gerät gelöscht.', [
      { text: 'Abbrechen', style: 'cancel' },
      { text: 'Löschen', style: 'destructive', onPress: resetAllData },
    ]);

  return (
    <Page>
      <View style={{ backgroundColor: Colors.tile, borderRadius: Radius.large, padding: Inset.card }}>
        <AppText size={14} color={Colors.textSecondary}>
          Korblo nutzt derzeit keine Werbe- oder Analyse-Werkzeuge. Sollte sich das ändern, fragen wir vorher nach
          deiner Einwilligung. Listen, Favoriten und Preisalarme bleiben auf deinem Gerät, solange du kein Konto
          anlegst. Mitteilungen zu Preisalarmen erzeugt dein Handy selbst, ohne Push-Dienst.
        </AppText>
      </View>

      {/* Die Schalter bleiben für später (ADS_ENABLED in constants/app.ts); bis dahin wirken sie nicht. */}
      <Group
        title="Einwilligungen"
        footer="Anzeigen und Nutzungsstatistik gibt es in Korblo derzeit nicht, die beiden Schalter wirken deshalb noch nicht. Du kannst deine Auswahl jederzeit hier ändern.">
        <ToggleRow
          label="Notwendige Funktionen"
          subtitle="Speichern von Listen, Favoriten und Einstellungen"
          value
          disabled
          onValueChange={() => undefined}
        />
        <ToggleRow
          label="Personalisierte Anzeigen"
          subtitle="Derzeit keine Anzeigen in Korblo"
          value={consent.personalizedAds}
          onValueChange={(value) => updateConsent({ personalizedAds: value })}
        />
        <ToggleRow
          label="Anonyme Nutzungsstatistik"
          subtitle="Derzeit keine Statistik in Korblo"
          value={consent.analytics}
          onValueChange={(value) => updateConsent({ analytics: value })}
          last
        />
      </Group>

      {/* Ablehnen und Akzeptieren gleichwertig */}
      <View style={{ flexDirection: 'row', gap: Spacing.two, marginTop: -Spacing.two }}>
        <SecondaryButton label="Alle ablehnen" onPress={() => updateConsent({ personalizedAds: false, analytics: false })} style={{ flex: 1 }} />
        <SecondaryButton label="Alle akzeptieren" onPress={() => updateConsent({ personalizedAds: true, analytics: true })} style={{ flex: 1 }} />
      </View>

      <Group title="Deine Daten" footer="Dein Konto löschst du unter Profil → Konto verwalten.">
        <Row
          icon={{ ios: 'doc.text.fill', android: 'description', web: 'description' }}
          tint={Colors.tintViolet}
          label="Datenschutzerklärung"
          subtitle="Kamera, Standort, Meldungen, Konto"
          onPress={() => router.push({ pathname: '/einstellungen/dokument/[doc]', params: { doc: 'datenschutz' } })}
        />
        <Row
          icon={{ ios: 'square.and.arrow.up', android: 'ios_share', web: 'ios_share' }}
          tint={Colors.tintBlue}
          label="Daten exportieren"
          subtitle="Als Text teilen oder speichern"
          onPress={exportData}
        />
        <Row
          icon={{ ios: 'trash.fill', android: 'delete', web: 'delete' }}
          tint={Colors.danger}
          label="Alle Daten löschen"
          subtitle="Setzt die App auf diesem Gerät zurück"
          danger
          onPress={deleteData}
          last
        />
      </Group>
    </Page>
  );
}
