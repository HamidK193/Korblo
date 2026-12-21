import { useRouter } from 'expo-router';
import { View } from 'react-native';

import { useLanguage } from '@/i18n/language';

import { Group, Page, SecondaryButton, ToggleRow } from '@/components/settings';
import { AppText, StoreBadge } from '@/components/ui';
import { Colors, Spacing } from '@/constants/theme';
import { chains } from '@/data/stores';
import { formatKm } from '@/lib/pricing';
import { useAppState } from '@/state/app-state';

// Meine Märkte: eine schlichte Schalterliste je Kette (Logo aus der Datenbank, sonst Kürzel). Die ganze
// Zeile schaltet. Die Karte mit den Filialen steht unter „Standort“.
export default function StoresScreen() {
  const router = useRouter();
  const { t } = useLanguage();
  const { activeStoreIds, toggleStore, location, stores, storesFromOsm } = useAppState();
  const missing = chains.filter((chain) => !stores.some((store) => store.id === chain.id));
  const place = `${location.plz} ${location.city}`.trim();

  return (
    <Page>
      <View style={{ gap: Spacing.two }}>
        <AppText size={14} color={Colors.textSecondary}>
          {t('market.activeOnly')}
        </AppText>
        {!storesFromOsm ? (
          <AppText size={13} color={Colors.warningText}>
            {stores.length
              ? t('market.demoStores')
              : t('market.noLocation')}
          </AppText>
        ) : null}
      </View>

      {stores.length > 0 ? (
        <Group title={[t('market.radius', { distance: location.radiusKm }), place].filter(Boolean).join(' · ')} footer={t('market.keepOne')}>
          {stores.map((store, index) => (
            <ToggleRow
              key={store.id}
              leading={<StoreBadge storeId={store.id} size="large" />}
              label={store.name}
              subtitle={t(store.branchCount === 1 ? 'market.oneNearest' : 'market.manyNearest', { count: store.branchCount, distance: formatKm(store.distanceKm) })}
              value={activeStoreIds.includes(store.id)}
              onValueChange={() => toggleStore(store.id)}
              last={index === stores.length - 1}
            />
          ))}
        </Group>
      ) : null}

      {missing.length > 0 ? (
        <AppText size={13} color={Colors.textSecondary}>
          {t('market.outsideRadius', { stores: missing.map((chain) => chain.name).join(', ') })}
        </AppText>
      ) : null}

      <SecondaryButton label={t('market.changeLocation')} onPress={() => router.push('/einstellungen/standort')} />
    </Page>
  );
}
