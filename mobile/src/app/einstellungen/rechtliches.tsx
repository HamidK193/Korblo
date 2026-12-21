import { useRouter } from 'expo-router';
import { Alert, Share } from 'react-native';

import { Group, Page, Row } from '@/components/settings';
import { AppText } from '@/components/ui';
import { Colors } from '@/constants/theme';
import { legalDocuments } from '@/data/legal';
import { useAppState } from '@/state/app-state';

// Rechtliches: die Dokumente und deine Daten (Export, Löschen) an einem Ort. Das Konto löschst du im
// Profil unter „Konto“; /einstellungen/datenschutz leitet hierher.
export default function LegalScreen() {
  const router = useRouter();
  const state = useAppState();
  const { resetAllData } = state;

  const exportData = () => {
    const { lists, favorites, location, activeStoreIds, notifications, consent, alarms, trips } = state;
    void Share.share({
      title: 'Korblo-Daten',
      message: JSON.stringify({ lists, favorites, location, activeStoreIds, notifications, consent, alarms, trips }, null, 2),
    });
  };

  const deleteData = () =>
    Alert.alert('Alle Daten löschen?', 'Körbe, Favoriten, Preisalarme und Einstellungen werden auf diesem Gerät gelöscht.', [
      { text: 'Abbrechen', style: 'cancel' },
      { text: 'Löschen', style: 'destructive', onPress: resetAllData },
    ]);

  return (
    <Page>
      <Group title="Dokumente">
        {legalDocuments.map((document, index) => (
          <Row
            key={document.id}
            label={document.title}
            subtitle={document.subtitle}
            onPress={() => router.push({ pathname: '/einstellungen/dokument/[doc]', params: { doc: document.id } })}
            last={index === legalDocuments.length - 1}
          />
        ))}
      </Group>

      <Group title="Deine Daten" footer="Dein Konto löschst du im Profil unter Konto.">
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

      <AppText size={13} color={Colors.textSecondary}>
        Korblo nutzt keine Werbe- oder Analyse-Werkzeuge. Ohne Konto bleiben Körbe, Favoriten und Preisalarme auf
        diesem Gerät.
      </AppText>
      <AppText size={12} color={Colors.textSecondary}>
        Alle Markennamen und Logos sind Eigentum der jeweiligen Inhaber.
      </AppText>
    </Page>
  );
}
