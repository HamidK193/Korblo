import { router } from 'expo-router';
import { View } from 'react-native';

import { Group, Page, SecondaryButton, ToggleRow } from '@/components/settings';
import { AppText, StoreBadge } from '@/components/ui';
import { Colors, Spacing } from '@/constants/theme';
import { chains } from '@/data/stores';
import { formatKm } from '@/lib/pricing';
import { useAppState } from '@/state/app-state';

// Meine Märkte: eine schlichte Schalterliste je Kette (Logo aus der Datenbank, sonst Kürzel). Die ganze
// Zeile schaltet. Die Karte mit den Filialen steht unter „Standort“.
export default function StoresScreen() {
  const { activeStoreIds, toggleStore, location, stores, storesFromOsm } = useAppState();
  const missing = chains.filter((chain) => !stores.some((store) => store.id === chain.id));
  const place = `${location.plz} ${location.city}`.trim();

  return (
    <Page>
      <View style={{ gap: Spacing.two }}>
        <AppText size={14} color={Colors.textSecondary}>
          Nur aktive Märkte zählen im Preisvergleich und in deinem Korb.
        </AppText>
        {!storesFromOsm ? (
          <AppText size={13} color={Colors.warningText}>
            {stores.length
              ? 'Beispielmärkte zum Ausprobieren. Lege unter „Standort“ deinen Standort fest, um die Märkte in deiner Nähe zu laden.'
              : 'Noch kein Standort festgelegt. Lege unter „Standort“ deinen Standort fest, um die Märkte in deiner Nähe zu laden.'}
          </AppText>
        ) : null}
      </View>

      {stores.length > 0 ? (
        <Group title={[`Im Umkreis von ${location.radiusKm} km`, place].filter(Boolean).join(' · ')} footer="Mindestens ein Markt bleibt aktiv.">
          {stores.map((store, index) => (
            <ToggleRow
              key={store.id}
              leading={<StoreBadge storeId={store.id} size="large" />}
              label={store.name}
              subtitle={`${store.branchCount} ${store.branchCount === 1 ? 'Filiale' : 'Filialen'} · nächste ${formatKm(store.distanceKm)}`}
              value={activeStoreIds.includes(store.id)}
              onValueChange={() => toggleStore(store.id)}
              last={index === stores.length - 1}
            />
          ))}
        </Group>
      ) : null}

      {missing.length > 0 ? (
        <AppText size={13} color={Colors.textSecondary}>
          Nicht im Umkreis: {missing.map((chain) => chain.name).join(', ')}. Vergrößere den Umkreis unter „Standort“.
        </AppText>
      ) : null}

      <SecondaryButton label="Standort ändern" onPress={() => router.push('/einstellungen/standort')} />
    </Page>
  );
}
