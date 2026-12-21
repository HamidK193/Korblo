import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect } from 'react';
import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useLanguage } from '@/i18n/language';

import { PrimaryButton } from '@/components/settings';
import { AppText, Card, IconBadge, StoreBadge } from '@/components/ui';
import { Colors, Spacing } from '@/constants/theme';
import { formatEuro } from '@/lib/pricing';
import { markShoppingClosed, markShoppingDone } from '@/lib/review-prompt';
import { useAppState } from '@/state/app-state';

// Einkauf abgeschlossen: Zusammenfassung mit geschaetzter Summe und Ersparnis.
export default function TripDoneScreen() {
  const { t } = useLanguage();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { trips, getStore, activeList } = useAppState();
  const trip = trips.find((item) => item.id === id);
  const remaining = activeList.lines.length;
  const tripId = trip?.id;

  // Bitte um Bewertung: Der Korb fragt vielleicht kurz nachdem diese Seite zugeht (lib/review-prompt.ts).
  useEffect(() => {
    if (!tripId) return undefined;
    markShoppingDone();
    return () => markShoppingClosed();
  }, [tripId]);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: Colors.background, padding: Spacing.five, justifyContent: 'center', gap: Spacing.five }}>
      <View style={{ alignItems: 'center', gap: Spacing.three }}>
        <IconBadge name={{ ios: 'checkmark.seal', android: 'task_alt', web: 'task_alt' }} size={80} />
        <AppText weight="extrabold" size={26} style={{ textAlign: 'center' }}>
          {t('shop.complete')}
        </AppText>
        {trip ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.two }}>
            {(trip.storeIds ?? [trip.storeId]).map((storeId) => <StoreBadge key={storeId} storeId={storeId} />)}
            {/* Lange Marktnamen und Korbnamen brechen um, statt über den Rand zu laufen. */}
            <AppText size={14} color={Colors.textSecondary} style={{ flexShrink: 1 }}>
              {(trip.storeIds ?? [trip.storeId]).map((storeId) => getStore(storeId).name).join(' + ')} · {trip.listName}
            </AppText>
          </View>
        ) : null}
      </View>

      {trip ? (
        <Card style={{ gap: Spacing.three }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <AppText size={15}>{t('shop.items')}</AppText>
            <AppText weight="bold" size={15}>
              {trip.itemCount}
            </AppText>
          </View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <AppText size={15}>{t('shop.estimatedTotal')}</AppText>
            <AppText weight="bold" size={15}>
              {t('basket.approx', { price: formatEuro(trip.total) })}
            </AppText>
          </View>
          {trip.estimatedSaving >= 0.01 ? (
            <View style={{ backgroundColor: Colors.greenSoft, borderRadius: 5, padding: Spacing.three, gap: 2 }}>
              <AppText weight="extrabold" size={20} color={Colors.green}>
                {t('shop.saved', { price: formatEuro(trip.estimatedSaving) })}
              </AppText>
              <AppText size={12} color={Colors.green}>
                {t('shop.savingEstimate')}
              </AppText>
            </View>
          ) : null}
          <AppText size={11} color={Colors.textSecondary}>
            {t('shop.estimateSource')}
            {trip.unpricedCount > 0 ? ` ${t('shop.unpricedExcluded', { count: trip.unpricedCount })}` : ''}
          </AppText>
        </Card>
      ) : null}

      {/* Eine Aktion: zurück zum Korb. Was noch im Korb liegt, steht nur als Text darüber. */}
      <View style={{ gap: Spacing.two }}>
        {remaining > 0 ? (
          <AppText size={14} color={Colors.textSecondary} style={{ textAlign: 'center' }}>
            {t('shop.remaining', { count: remaining })}
          </AppText>
        ) : null}
        <PrimaryButton label={t('shop.backToBasket')} onPress={() => router.dismissTo('/warenkorb')} />
      </View>
    </SafeAreaView>
  );
}
