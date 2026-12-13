import { Link, Stack, useLocalSearchParams } from 'expo-router';
import { Pressable, Switch, View } from 'react-native';

import { Group, PrimaryButton } from '@/components/settings';
import { StoreMap } from '@/components/store-map';
import { StoreProducts } from '@/components/store-shop';
import { AppText, Icon, Pill, StoreBadge } from '@/components/ui';
import { Colors, Inset, Radius, Spacing } from '@/constants/theme';
import type { StoreId } from '@/data/stores';
import { openRoute } from '@/lib/maps';
import { formatPeriods, isNationwideHoliday, openingStatus, parseOpeningHours, weekdayIndex } from '@/lib/opening-hours';
import { formatEuro, totalsPerStore } from '@/lib/pricing';
import { useBasketProducts } from '@/lib/use-basket';
import { useAppState } from '@/state/app-state';

const WEEKDAYS = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];

export default function StoreDetailScreen() {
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
    : status.kind === 'open' ? <Pill tone="green" label={`Geöffnet bis ${status.until}`} />
      : status.kind === 'closed' ? <Pill tone="red" label="Geschlossen" />
        : <Pill tone="gray" label="Feiertag: Zeiten können abweichen" />;
  const hoursFooter = [
    storesFromOsm ? 'Quelle: OpenStreetMap. Angaben können abweichen.' : 'Beispielwerte.',
    hours && !hours.holidays ? 'An Feiertagen können die Zeiten abweichen.' : undefined,
  ].filter(Boolean).join(' ');
  const total = totalsPerStore(cart, basketProducts, [store.id])[0];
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
              {nearby ? `Nächste Filiale: ${store.address}` : 'Keine Filiale im Umkreis'}
            </AppText>
            {nearby ? (
              <View style={{ flexDirection: 'row', gap: Spacing.two, flexWrap: 'wrap' }}>
                <Pill tone="gray" label={`${store.distanceKm.toLocaleString('de-DE')} km`} />
                {statusPill}
                {store.branchCount > 1 ? <Pill tone="gray" label={`${store.branchCount} Filialen im Umkreis`} /> : null}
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
                label="Route zur nächsten Filiale"
                onPress={() => openRoute(store)}
              />
            </>
          ) : null}
          <Group title="Im Preisvergleich">
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.three, padding: Inset.row }}>
              <AppText weight="semibold" size={15} style={{ flex: 1 }}>
                {store.name} berücksichtigen
              </AppText>
              <Switch value={active} onValueChange={() => toggleStore(store.id)} disabled={!nearby} trackColor={{ true: Colors.action }}
                accessibilityLabel={`${store.name} im Preisvergleich berücksichtigen`} />
            </View>
          </Group>

          {cart.length > 0 ? (
            <Link href="/marktvergleich" asChild>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Dein Korb hier: ${formatEuro(total.total)}, ${total.availableCount} von ${cart.length} Artikeln verfügbar. Zum Marktvergleich`}
                style={{ backgroundColor: Colors.greenSoft, borderRadius: Radius.large, padding: Inset.card, gap: 4 }}>
                <AppText weight="bold" size={12} color={Colors.green}>
                  DEIN KORB HIER
                </AppText>
                <AppText weight="extrabold" size={24} color={Colors.green}>
                  {formatEuro(total.total)}
                </AppText>
                {/* Bei großer Schrift bricht die Anzahl um, statt den Link aus der Karte zu schieben. */}
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.two }}>
                  <AppText size={13} color={Colors.green} style={{ flexShrink: 1 }}>
                    {total.availableCount} von {cart.length} Artikeln verfügbar
                  </AppText>
                  <AppText weight="bold" size={13} color={Colors.primary}>
                    Zum Marktvergleich ›
                  </AppText>
                </View>
              </Pressable>
            </Link>
          ) : null}

          {nearby ? (
            <Group title="Öffnungszeiten" footer={hoursFooter}>
              {hours ? (
                [...WEEKDAYS.map((day, index) => ({ day, periods: hours.days[index], today: index === todayIndex && !(holidayToday && hours.holidays) })),
                  ...(hours.holidays ? [{ day: 'Feiertage', periods: hours.holidays, today: holidayToday }] : [])].map(({ day, periods, today }) => {
                  const closed = periods.length === 0;
                  return (
                    <View
                      key={day}
                      style={{ flexDirection: 'row', justifyContent: 'space-between', gap: Spacing.two, paddingHorizontal: Inset.card, paddingVertical: 10, backgroundColor: today ? Colors.primarySoft : Colors.card }}>
                      <AppText weight={today ? 'bold' : 'regular'} size={14}>
                        {day}
                        {today ? ' (heute)' : ''}
                      </AppText>
                      <AppText weight={today ? 'bold' : 'regular'} size={14} color={closed ? Colors.danger : Colors.text} style={{ flexShrink: 1, textAlign: 'right' }}>
                        {formatPeriods(periods)}
                      </AppText>
                    </View>
                  );
                })
              ) : (
                <View style={{ padding: Inset.card }}>
                  <AppText size={14} color={Colors.textSecondary}>
                    {store.openingHours ?? 'Für diese Filiale sind keine Öffnungszeiten hinterlegt.'}
                  </AppText>
                </View>
              )}
            </Group>
          ) : null}

          <View style={{ flexDirection: 'row', gap: Spacing.two, alignItems: 'flex-start' }}>
            <Icon name={{ ios: 'info.circle', android: 'info', web: 'info' }} size={14} color={Colors.textSecondary} />
            <AppText size={12} color={Colors.textSecondary} style={{ flex: 1 }}>
              {storesFromOsm ? 'Filialen: © OpenStreetMap-Mitwirkende (ODbL).' : 'Beispiel-Filiale zum Ausprobieren.'} Preise sind
              Beobachtungen mit Datum am Preis; im Markt kann der Preis abweichen.
            </AppText>
          </View>
        </View>
      )} />
    </>
  );
}
