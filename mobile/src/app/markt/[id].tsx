import { Link, Stack, useLocalSearchParams } from 'expo-router';
import { Pressable, Switch, View } from 'react-native';

import { useLanguage } from '@/i18n/language';

import { Group, PrimaryButton } from '@/components/settings';
import { StoreMap } from '@/components/store-map';
import { StoreProducts } from '@/components/store-shop';
import { AppText, Icon, Pill, StoreBadge } from '@/components/ui';
import { Colors, Inset, Radius, Spacing } from '@/constants/theme';
import type { StoreId } from '@/data/stores';
import type { TextKey } from '@/i18n/catalog';
import { openRoute } from '@/lib/maps';
import { formatPeriods, isNationwideHoliday, openingStatus, parseOpeningHours, weekdayIndex } from '@/lib/opening-hours';
import { formatEuro, formatKm, totalsPerStore } from '@/lib/pricing';
import { useBasketProducts } from '@/lib/use-basket';
import { useAppState } from '@/state/app-state';

const WEEKDAYS: TextKey[] = ['market.monday', 'market.tuesday', 'market.wednesday', 'market.thursday', 'market.friday', 'market.saturday', 'market.sunday'];

export default function StoreDetailScreen() {
  const { t } = useLanguage();
  const { id } = useLocalSearchParams<{ id: StoreId }>();
  const { cart, activeStoreIds, toggleStore, getStore, branches, storesFromOsm } = useAppState();
  const store = getStore(id);
  const { products: basketProducts } = useBasketProducts();
  // Unklare Angaben: nur die Rohzeile, kein „Geöffnet bis“.
  const hours = parseOpeningHours(store.openingHours);
  const now = new Date();
  const todayIndex = weekdayIndex(now);
  const holidayToday = isNationwideHoliday(now);
  const status = hours ? openingStatus(hours, now) : undefined;
  const statusPill = !status ? null
    : status.kind === 'open' ? <Pill tone="green" label={t('market.openUntil', { time: status.until })} />
      : status.kind === 'closed' ? <Pill tone="red" label={t('market.closed')} />
        : <Pill tone="gray" label={t('market.holiday')} />;
  const hoursFooter = [
    storesFromOsm ? t('market.hoursMayVary') : t('market.demoHours'),
    hours && !hours.holidays ? t('market.holidayHours') : undefined,
  ].filter(Boolean).join(' ');
  const total = totalsPerStore(cart, basketProducts, [store.id])[0];
  const available = t('market.available', { count: total.availableCount, total: cart.length });
  const active = activeStoreIds.includes(store.id);
  const chainBranches = branches.filter((branch) => branch.chainId === store.id);
  const nearby = store.branchCount > 0;

  // Die Seite ist eine virtualisierte Liste (StoreProducts): Filiale oben, darunter die Artikel mit Preis,
  // danach Karte, Preisvergleich, Korb, Öffnungszeiten und Hinweis.
  return (
    <>
      <Stack.Screen options={{ title: store.name }} />
      <StoreProducts storeId={store.id} storeName={store.name} header={(
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.four }}>
          <StoreBadge storeId={store.id} size="large" />
          <View style={{ flex: 1, gap: 6 }}>
            <AppText size={14} color={Colors.textSecondary}>
              {nearby ? t('market.closest', { address: store.address }) : t('market.noneNearby')}
            </AppText>
            {nearby ? (
              <View style={{ flexDirection: 'row', gap: Spacing.two, flexWrap: 'wrap' }}>
                <Pill tone="gray" label={formatKm(store.distanceKm)} />
                {statusPill}
                {store.branchCount > 1 ? <Pill tone="gray" label={t('market.branchesNearby', { count: store.branchCount })} /> : null}
              </View>
            ) : null}
          </View>
        </View>
      )} footer={(
        <View style={{ gap: Spacing.five }}>
          {nearby ? (
            <>
              <StoreMap center={{ latitude: store.latitude, longitude: store.longitude }} radiusKm={1} branches={chainBranches} height={200} />
              <PrimaryButton
                label={t('market.directions')}
                onPress={() => openRoute(store)}
              />
            </>
          ) : null}
          <Group title={t('market.inComparison')}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.three, padding: Inset.row }}>
              <AppText weight="semibold" size={15} style={{ flex: 1 }}>
                {t('market.include', { store: store.name })}
              </AppText>
              <Switch value={active} onValueChange={() => toggleStore(store.id)} disabled={!nearby} trackColor={{ true: Colors.action }}
                accessibilityLabel={t('market.includeAccessible', { store: store.name })} />
            </View>
          </Group>

          {cart.length > 0 ? (
            <Link href="/marktvergleich" asChild>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('market.basketLine', { price: formatEuro(total.total), available })}
                style={{ backgroundColor: Colors.greenSoft, borderRadius: Radius.large, padding: Inset.card, gap: 4 }}>
                <AppText weight="bold" size={12} color={Colors.green}>
                  {t('market.basketTitle')}
                </AppText>
                <AppText weight="extrabold" size={24} color={Colors.green}>
                  {formatEuro(total.total)}
                </AppText>
                {/* Bei großer Schrift bricht die Anzahl um, statt den Link aus der Karte zu schieben. */}
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.two }}>
                  <AppText size={13} color={Colors.green} style={{ flexShrink: 1 }}>
                    {available}
                  </AppText>
                  <AppText weight="bold" size={13} color={Colors.primary}>
                    {t('market.compare')}
                  </AppText>
                </View>
              </Pressable>
            </Link>
          ) : null}

          {nearby ? (
            <Group title={t('market.hours')} footer={hoursFooter}>
              {hours ? (
                [...WEEKDAYS.map((day, index) => ({ day, periods: hours.days[index], today: index === todayIndex && !(holidayToday && hours.holidays) })),
                  ...(hours.holidays ? [{ day: 'market.holidays' as const, periods: hours.holidays, today: holidayToday }] : [])].map(({ day, periods, today }) => {
                  const closed = periods.length === 0;
                  return (
                    <View
                      key={day}
                      style={{ flexDirection: 'row', justifyContent: 'space-between', gap: Spacing.two, paddingHorizontal: Inset.card, paddingVertical: 10, backgroundColor: today ? Colors.primarySoft : Colors.card }}>
                      <AppText weight={today ? 'bold' : 'regular'} size={14}>
                        {today ? t('market.today', { day: t(day) }) : t(day)}
                      </AppText>
                      <AppText weight={today ? 'bold' : 'regular'} size={14} color={closed ? Colors.danger : Colors.text} style={{ flexShrink: 1, textAlign: 'right' }}>
                        {closed ? t('market.closedHours') : formatPeriods(periods)}
                      </AppText>
                    </View>
                  );
                })
              ) : (
                <View style={{ padding: Inset.card }}>
                  <AppText size={14} color={Colors.textSecondary}>
                    {store.openingHours ?? t('market.hoursUnknown')}
                  </AppText>
                </View>
              )}
            </Group>
          ) : null}

          <View style={{ flexDirection: 'row', gap: Spacing.two, alignItems: 'flex-start' }}>
            <Icon name={{ ios: 'info.circle', android: 'info', web: 'info' }} size={14} color={Colors.textSecondary} />
            <AppText size={12} color={Colors.textSecondary} style={{ flex: 1 }}>
              {storesFromOsm ? '' : t('market.demoBranch') + ' '}{t('market.priceNotice')}
            </AppText>
          </View>
        </View>
      )} />
    </>
  );
}
