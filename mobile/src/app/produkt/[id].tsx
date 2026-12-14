import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, Share, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PriceChart } from '@/components/price-chart';
import { ListState } from '@/components/system-states';
import { usePriceHistory } from '@/lib/price-history';
import { ProductImage } from '@/components/product-image';
import { ProductCard } from '@/components/product-card';
import { OtherSizes } from '@/components/other-sizes';
import {
  AdSlot, AppText, Card, DisplayText, Icon, type IconName, Kicker, observationText, ObservedDate, Pill, PriceRanking, RoundButton, Segmented,
} from '@/components/ui';
import { ADS_ENABLED } from '@/constants/app';
import { hydrateCatalogProducts } from '@/lib/catalog';
import { openStartGate } from '@/lib/start-gate';
import { Colors, Inset, PAGE, Radius, Spacing, TOUCH } from '@/constants/theme';
import { categories, getProduct, productsFor, rememberCatalogProducts, type Product } from '@/data/products';
import type { StoreId } from '@/data/stores';
import { observedDateText } from '@/lib/observed-date';
import { cheapestPrice, discountPercent, formatEuro, scopedToNearby, sortedPrices, unitPriceLabel } from '@/lib/pricing';
import { basicTypeProduct, isProductTypeId, useBasicOffers, withBasicPrices } from '@/lib/basket-prices';
import { alertGoalText, isAlertItemId, referenceSuffix } from '@/lib/price-alerts';
import { productTitle } from '@/lib/product-title';
import { rememberViewedProduct } from '@/lib/recent-products';
import { useAppState } from '@/state/app-state';
import { useFamily } from '@/state/family-state';
import { usePriceAlerts } from '@/state/price-alerts-state';
import { openLink } from '@/lib/open-link';

type Range = '8w' | '6m';
type Scope = 'near' | 'all';

function Section({ title, meta, children }: { title: string; meta?: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: Spacing.three }}>
      <View>
        <DisplayText size={21} accessibilityRole="header">
          {title}
        </DisplayText>
        {meta ? <AppText size={12} color={Colors.textSecondary}>{meta}</AppText> : null}
      </View>
      {children}
    </View>
  );
}

// Guenstigere Produkte derselben Kategorie, gemessen am Grundpreis. priceData zuerst, damit die Liste
// mit neuen Preisen neu berechnet wird.
function cheaperAlternatives(priceData: unknown, product: Product, storeIds: StoreId[], nearby: ReadonlySet<string> | null): Product[] {
  const ownUnitPrice = (cheapestPrice(product, storeIds)?.price ?? Infinity) / product.unitAmount;
  return productsFor(priceData)
    .filter((item) => item.id !== product.id && item.categoryId === product.categoryId && item.unit === product.unit)
    .map((item) => scopedToNearby(item, nearby))
    .filter((item) => (cheapestPrice(item, storeIds)?.price ?? Infinity) / item.unitAmount < ownUnitPrice)
    .slice(0, 4);
}

// Produktseite als eigene Seite (Push) wie im Konzept „Markt“.
export default function ProductScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { addToCart, favorites, toggleFavorite, activeStoreIds, activeList, alarms, getStore, priceData, nearby, reloadPrices } = useAppState();
  const { isReadOnly } = useFamily();
  const priceAlerts = usePriceAlerts();
  // Standardprodukte (Produkttypen) zeigen je Kette das günstigste echte Basics-Angebot.
  const offersFor = useBasicOffers(id ? [id] : [], priceData.loadedAt);
  // Basics-Typen ohne eigenes Standardprodukt bekommen ein Produkt aus ihrem Typ (Name, Menge, Bild).
  const typeOffers = id && isProductTypeId(id) ? offersFor(id) : undefined;
  const stored = getProduct(id) ?? (typeOffers?.length ? basicTypeProduct(typeOffers[0]) : undefined);
  const withBasics = stored && withBasicPrices(stored, offersFor(stored.id));
  // „In deiner Nähe“: Preise nur mit einer Filiale des Händlers im Umkreis (Netto je Händler);
  // „Deutschland“: je Kette der günstigste Preis überall.
  const product = withBasics && scopedToNearby(withBasics, nearby);
  const nationwide = withBasics && scopedToNearby(withBasics, null);
  const waitingForType = Boolean(id && isProductTypeId(id) && !stored && offersFor.loading);
  const [range, setRange] = useState<Range>('8w');
  const [scope, setScope] = useState<Scope>('near');
  const [historyOpen, setHistoryOpen] = useState(false);
  // Ergebnis der Katalog-Abfrage für diese ID; `failed` = Netz- oder Serverfehler (dann „Keine Verbindung“).
  const [lookedUp, setLookedUp] = useState<{ id: string; failed: boolean }>();
  const [attempt, setAttempt] = useState(0);
  // Echter Verlauf nur für echte Artikel; Demo-Artikel bringen ihren Beispielverlauf mit.
  const history = usePriceHistory(product?.id, historyOpen && Boolean(product) && !product?.history.length);

  // Ein Produkt braucht alle Preise: Die große Preisabfrage wartet nicht länger auf Start (lib/start-gate.ts).
  useEffect(() => openStartGate(), []);

  // Damit Liste und Einkaufsmodus den Artikel kennen (auch nach dem Neustart, über den Katalog).
  useEffect(() => {
    if (stored && !getProduct(stored.id)) rememberCatalogProducts([stored]);
  }, [stored]);

  // „Zuletzt angesehen“ auf Start: nur Produkte, die man selbst geöffnet hat (gleicher Artikel bleibt vorne).
  useEffect(() => {
    if (product) rememberViewedProduct(product);
  }, [product]);

  useEffect(() => {
    if (!id || product) return;
    const controller = new AbortController();
    void hydrateCatalogProducts([id], controller.signal).then(({ failed }) => {
      if (!controller.signal.aborted) setLookedUp({ id, failed });
    });
    return () => controller.abort();
  }, [id, product, attempt]);

  if (!product) {
    const loading = waitingForType || Boolean(id && id !== lookedUp?.id);
    // Ohne Netz ein eigener Zustand mit „Erneut laden“; „nicht gefunden“ nur, wenn der Katalog geantwortet hat.
    const offline = !loading && (Boolean(lookedUp?.failed) || priceData.kind === 'offline');
    // Die Seite hat keinen Kopf (headerShown: false): Zurück-Knopf wie auf der fertigen Seite.
    return (
      <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: Colors.background, paddingHorizontal: PAGE, paddingTop: Spacing.two }}>
        <View style={{ flexDirection: 'row' }}>
          <RoundButton icon={{ ios: 'chevron.left', android: 'arrow_back', web: 'arrow_back' }} label="Zurück" onPress={() => router.back()} />
        </View>
        {offline ? (
          <View style={{ flex: 1, justifyContent: 'center' }}>
            <ListState
              status="offline"
              title="Keine Verbindung"
              text="Das Produkt konnte nicht geladen werden. Prüfe deine Internetverbindung."
              actionLabel="Erneut laden"
              onRetry={() => {
                setLookedUp(undefined);
                setAttempt((count) => count + 1);
                if (priceData.kind === 'offline') reloadPrices();
              }}
            />
          </View>
        ) : (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: Spacing.two, padding: Spacing.five }}>
            <AppText weight="bold" style={{ textAlign: 'center' }}>{loading ? 'Produkt wird geladen …' : 'Produkt nicht gefunden.'}</AppText>
            {loading ? null : (
              <AppText size={14} color={Colors.textSecondary} style={{ textAlign: 'center' }}>
                Vielleicht ist es nicht mehr im Katalog.
              </AppText>
            )}
          </View>
        )}
      </SafeAreaView>
    );
  }

  const priced = product.prices.length > 0;
  const best = priced ? cheapestPrice(product, activeStoreIds) : undefined;
  const isFavorite = favorites.includes(product.id);
  // Angemeldet: Preisalarm im Konto (Katalogartikel und Basics-Typen, Preise vom Server).
  // Sonst wie bisher ein Alarm nur auf diesem Gerät (braucht einen Preis).
  const inAccount = priceAlerts.signedIn && isAlertItemId(product.id);
  const alert = inAccount ? priceAlerts.alertFor(product.id) : undefined;
  const localAlarm = inAccount ? undefined : alarms.find((item) => item.productId === product.id);
  const reference = offersFor(product.id)?.[0];
  const alertSuffix = referenceSuffix(reference && { amount: reference.referenceAmount, unit: reference.referenceUnit });
  const alertHit = alert && !alert.paused && alert.matchPrice !== undefined;
  const title = productTitle(product);
  const category = categories.find((item) => item.id === product.categoryId);
  const kicker = [product.brand.trim(), category && category.id !== 'sonstiges' ? category.shortLabel : undefined].filter(Boolean).join(' · ');
  const all = (nationwide ?? product).prices;
  const near = product.prices.filter((price) => activeStoreIds.includes(price.storeId));
  const segmented = near.length > 0 && near.length < all.length;
  const shown = segmented ? (scope === 'near' ? near : all) : near.length ? near : all;

  const offerShown = shown.some((price) => price.id && (price.isOffer ?? Boolean(price.validUntil || price.regularPrice)));
  // Ersparnis gegenüber dem teuersten Markt (wie auf dem iPhone), nur bei mehreren Märkten.
  const compared = priced ? sortedPrices(product, activeStoreIds) : [];
  const savings = best && compared.length > 1 ? Math.round((compared[compared.length - 1].price - best.price) * 100) / 100 : 0;
  const openReport = () => router.push({ pathname: '/preis-melden/[id]', params: { id: product.id } });
  // „Stimmt etwas nicht?“: „Preis melden“ nur hier, wenn es schon einen Preis gibt (sonst im Fuß).
  const reportRows: (ReportRowProps | undefined)[] = [
    priced ? { icon: { ios: 'camera', android: 'photo_camera', web: 'photo_camera' }, label: 'Preis melden', onPress: openReport } : undefined,
    offerShown ? {
      icon: { ios: 'tag', android: 'sell', web: 'sell' },
      label: 'Angebot schon vorbei?',
      onPress: () => router.push({ pathname: '/korrektur/[id]', params: { id: product.id, kind: 'offer_ended' } }),
    } : undefined,
    {
      icon: { ios: 'exclamationmark.bubble', android: 'feedback', web: 'feedback' },
      label: 'Fehler melden oder Vorschlag senden',
      onPress: () => router.push({ pathname: '/korrektur/[id]', params: { id: product.id } }),
    },
  ];

  const addButton = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="In den Korb legen"
      accessibilityHint="Legt das Produkt in deinen ausgewählten Korb."
      onPress={() => {
        // Ohne Plus ist in einer Gruppe nur die älteste gemeinsame Liste änderbar.
        if (isReadOnly(activeList)) {
          Alert.alert('Nur lesen – mit Plus wieder bearbeitbar', `„${activeList.name}“ kannst du ohne Korblo Plus nur ansehen. Wähle einen anderen Korb oder hol dir Plus.`, [
            { text: 'Abbrechen', style: 'cancel' },
            { text: 'Korblo Plus ansehen', onPress: () => router.push('/plus') },
          ]);
          return;
        }
        addToCart(product.id);
        router.back();
      }}
      style={({ pressed }) => ({
        flex: 1.25,
        minHeight: 54,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        paddingHorizontal: Spacing.two,
        borderRadius: Radius.pill,
        backgroundColor: pressed ? Colors.actionPressed : Colors.action,
      })}>
      <Icon name={{ ios: 'plus', android: 'add', web: 'add' }} size={20} color="#FFFFFF" />
      <AppText weight="extrabold" size={16} color="#FFFFFF" style={{ flexShrink: 1, textAlign: 'center' }}>In den Korb</AppText>
    </Pressable>
  );

  // Fester Fuß mit einer Hauptaktion „In den Korb“. Nur ohne Preis steht „Preis melden“ daneben;
  // sonst gehört es zu „Stimmt etwas nicht?“.
  const footer = (
    <View style={{ flexDirection: 'row', gap: 10, paddingTop: 12, paddingHorizontal: PAGE, paddingBottom: 12 }}>
      {priced ? null : (
        <Pressable
          accessibilityRole="button"
          onPress={openReport}
          style={({ pressed }) => ({
            flex: 1,
            minHeight: 54,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 6,
            paddingHorizontal: Spacing.one,
            borderRadius: Radius.pill,
            borderWidth: 2,
            borderColor: Colors.text,
            backgroundColor: pressed ? Colors.butterSoft : Colors.card,
          })}>
          <Icon name={{ ios: 'camera', android: 'photo_camera', web: 'photo_camera' }} size={20} />
          <AppText weight="extrabold" size={16} style={{ flexShrink: 1, textAlign: 'center' }}>Preis melden</AppText>
        </Pressable>
      )}
      {addButton}
    </View>
  );

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: Colors.background }}>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: PAGE, paddingTop: Spacing.two, gap: 12, paddingBottom: Spacing.five }}>
        {/* Kopf: Zurück, Merken, Teilen */}
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <RoundButton icon={{ ios: 'chevron.left', android: 'arrow_back', web: 'arrow_back' }} label="Zurück" onPress={() => router.back()} />
          <View style={{ flexDirection: 'row', gap: Spacing.two }}>
            <RoundButton
              icon={isFavorite ? { ios: 'heart.fill', android: 'favorite', web: 'favorite' } : { ios: 'heart', android: 'favorite_border', web: 'favorite_border' }}
              label={isFavorite ? 'Aus Favoriten entfernen' : 'Merken'}
              color={isFavorite ? Colors.primary : Colors.text}
              selected={isFavorite}
              onPress={() => toggleFavorite(product.id)}
            />
            <RoundButton
              icon={{ ios: 'square.and.arrow.up', android: 'share', web: 'share' }}
              label="Teilen"
              onPress={() => Share.share({
                message: best
                  ? `${title} ab ${formatEuro(best.price)} bei ${getStore(best.storeId).name} (Stand ${observedDateText(best.observedAt)}) – gefunden mit Korblo`
                  : `${title} – gefunden mit Korblo`,
              })}
            />
          </View>
        </View>

        {/* Großes Foto in weißer Karte */}
        <View style={{ height: 210, borderRadius: Radius.hero, backgroundColor: Colors.card, overflow: 'hidden' }}>
          {/* Ohne Foto füllt die Pastellfläche der Kategorie die ganze Karte. */}
          <ProductImage product={product} iconSize={88}
            style={product.imageUrl
              ? { flex: 1, marginVertical: 12, marginHorizontal: Spacing.five, backgroundColor: Colors.card }
              : { flex: 1, borderRadius: 0 }} />
        </View>

        {/* Marke · Kategorie, Name, Größe · GTIN */}
        <View style={{ gap: 2 }}>
          {kicker ? <AppText weight="extrabold" size={13} color={Colors.textSecondary}>{kicker}</AppText> : null}
          <DisplayText size={25} accessibilityRole="header" style={{ lineHeight: 29 }}>
            {product.name}
          </DisplayText>
          <AppText size={14} color={Colors.textSecondary}>
            {[product.packageSize, product.gtin ? `GTIN ${product.gtin}` : undefined].filter(Boolean).join(' · ')}
          </AppText>
        </View>

        {/* Butter-Karte „Günstigster Preis“: ab-Preis, Markt, Datum und die mögliche Ersparnis */}
        {best ? (
          <BestPriceCard product={product} storeName={getStore(best.storeId).name} best={best} savings={savings} />
        ) : (
          <View style={{ gap: 4, paddingVertical: 14, paddingHorizontal: Spacing.four, borderRadius: Radius.card, backgroundColor: Colors.butterSoft }}>
            <AppText weight="extrabold" size={15}>Noch kein Preis beobachtet</AppText>
            <AppText size={13} color={Colors.textSecondary} style={{ lineHeight: 18 }}>
              Für diesen Artikel liegt noch keine Preisbeobachtung vor. Du kannst ihn trotzdem in den Korb legen oder einen Preis melden.
            </AppText>
          </View>
        )}

        {/* Preise je Markt; Nähe und Deutschland nur, wenn sie sich unterscheiden */}
        {priced ? (
          <Section title="Preise je Markt" meta={segmented ? undefined : near.length ? 'In deiner Nähe' : 'In ganz Deutschland'}>
            {segmented ? (
              <Segmented
                label="Bereich"
                value={scope}
                onChange={setScope}
                options={[
                  { value: 'near', label: `In deiner Nähe · ${near.length}` },
                  { value: 'all', label: `Deutschland · ${all.length}` },
                ]}
              />
            ) : null}
            {/* Preisbeobachtungen bleiben strikt getrennt von Anzeigen (AdSlot steht unter der Liste). */}
            <PriceRanking product={product} prices={shown} distanceKm={(storeId) => getStore(storeId).distanceKm} />
            <Pressable
              accessibilityRole="link"
              accessibilityHint="Öffnet die Datenquellen"
              onPress={() => router.push('/einstellungen/datenquellen')}
              style={{ minHeight: TOUCH, justifyContent: 'center' }}>
              <AppText size={12} color={Colors.textSecondary} style={{ lineHeight: 17 }}>
                Preise sind Beobachtungen mit Datum, keine garantierten Marktpreise.{' '}
                <AppText weight="bold" size={12} color={Colors.primary}>Datenquellen ›</AppText>
              </AppText>
            </Pressable>
          </Section>
        ) : null}

        {/* Anzeige nur außerhalb der Preisliste, immer gekennzeichnet (derzeit aus). */}
        {ADS_ENABLED ? <AdSlot /> : null}

        <View style={{ gap: Spacing.five, marginTop: Spacing.three }}>
          {/* Preisverlauf, eingeklappt hinter Disclosure */}
          {priced && best ? (
            <Card style={{ gap: Spacing.four, borderWidth: 0, borderRadius: Radius.card }}>
              <Pressable
                onPress={() => setHistoryOpen(!historyOpen)}
                accessibilityRole="button"
                accessibilityState={{ expanded: historyOpen }}
                style={{ minHeight: TOUCH, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}
                accessibilityLabel={historyOpen ? 'Preisverlauf einklappen' : 'Preisverlauf anzeigen'}>
                <DisplayText size={19}>Preisverlauf</DisplayText>
                <Icon name={historyOpen ? { ios: 'chevron.up', android: 'expand_less', web: 'expand_less' } : { ios: 'chevron.down', android: 'keyboard_arrow_down', web: 'keyboard_arrow_down' }} size={16} color={Colors.textSecondary} />
              </Pressable>
              {historyOpen ? (
                <>
                  <Segmented
                    label="Zeitraum"
                    value={range}
                    onChange={setRange}
                    options={[{ value: '8w', label: '8 Wochen' }, { value: '6m', label: '6 Monate' }]}
                  />
                  {range === '8w' ? (
                    product.history.length ? (
                      <PriceChart values={[...product.history, best.price]} />
                    ) : history.status === 'ready' && history.days.length >= 2 ? (
                      <PriceChart values={history.days.map((day) => day.price)} />
                    ) : (
                      <AppText size={13} color={Colors.textSecondary} style={{ paddingVertical: Spacing.three }}>
                        {history.status === 'error'
                          ? 'Der Verlauf konnte gerade nicht geladen werden.'
                          : history.status === 'ready'
                            ? `Noch kein Verlauf – bisher ${history.days.length === 1 ? 'an einem Tag' : 'an keinem Tag'} in den letzten 8 Wochen beobachtet.`
                            : 'Verlauf wird geladen …'}
                      </AppText>
                    )
                  ) : (
                    <View style={{ alignItems: 'center', gap: Spacing.two, paddingVertical: Spacing.four }}>
                      <Icon name={{ ios: 'crown.fill', android: 'workspace_premium', web: 'workspace_premium' }} size={26} color={Colors.primary} />
                      <AppText weight="bold" size={15}>
                        Längerer Verlauf mit Korblo Plus
                      </AppText>
                      <AppText size={13} color={Colors.textSecondary} style={{ textAlign: 'center' }}>
                        Bis zu 12 Monate Preisverlauf – bald verfügbar.
                      </AppText>
                    </View>
                  )}
                  <AppText size={11} color={Colors.textSecondary}>
                    {product.history.length ? 'Beispielverlauf (Demo).' : 'Günstigster beobachteter Preis je Tag.'} Keine Garantie für den Preis im Markt.
                  </AppText>
                </>
              ) : null}
            </Card>
          ) : null}

          {/* Preisalarm */}
          {inAccount || priced ? (
            <Pressable
              onPress={() => router.push({ pathname: '/preisalarm/[id]', params: { id: product.id } })}
              accessibilityRole="button"
              style={({ pressed }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                gap: Spacing.three,
                padding: Inset.row,
                borderRadius: Radius.large,
                backgroundColor: pressed ? Colors.butterSoft : Colors.card,
              })}>
              <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: Colors.butterSoft, alignItems: 'center', justifyContent: 'center' }}>
                <Icon name={{ ios: 'bell', android: 'notifications', web: 'notifications' }} size={18} color={Colors.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <AppText weight="extrabold" size={15}>
                  {alert ? (alert.paused ? 'Preisalarm pausiert' : alertHit ? 'Preisalarm: Treffer' : 'Preisalarm aktiv') : localAlarm ? 'Preisalarm aktiv' : 'Preisalarm setzen'}
                </AppText>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.two }}>
                  <AppText size={12} color={alertHit ? Colors.greenText : Colors.textSecondary} style={{ flexShrink: 1 }}>
                    {alertHit
                      ? `${formatEuro(alert.matchPrice!)}${alertSuffix}${alert.matchRetailer ? ` bei ${alert.matchRetailer}` : ''}`
                      : alert
                        ? alertGoalText(alert, alertSuffix)
                        : localAlarm
                          ? `Alarm bei unter ${formatEuro(localAlarm.targetPrice)}`
                          : 'Wir melden uns, wenn der Preis fällt.'}
                  </AppText>
                  {alertHit && alert.matchObservedAt ? <ObservedDate observation={{ observedAt: alert.matchObservedAt, demo: false }} /> : null}
                </View>
              </View>
              <Icon name={{ ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }} size={13} color={Colors.textSecondary} />
            </Pressable>
          ) : null}

          {/* Gleiches Produkt in anderen Packungen (family_key), nach Grundpreis */}
          <OtherSizes productId={product.id} />

          {/* Produktinfos */}
          <Section title="Produktinfos">
            {product.info ? (
              <Card style={{ gap: Spacing.four, borderWidth: 0, borderRadius: Radius.card }}>
                {product.info.genericName ? (
                  <AppText weight="bold" size={15}>{product.info.genericName}</AppText>
                ) : null}
                {product.info.nutriScore || product.info.labels.length ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.two, flexWrap: 'wrap' }}>
                    {product.info.nutriScore ? <Pill tone="gray" label={`Nutri-Score ${product.info.nutriScore}`} /> : null}
                    {product.info.labels.map((label) => (
                      <Pill key={label} tone="green" label={label} />
                    ))}
                  </View>
                ) : null}
                <NutritionTable product={product} />
                {product.info.ingredients ? (
                  <View style={{ gap: 4 }}>
                    <AppText weight="bold" size={13} color={Colors.textSecondary}>
                      ZUTATEN
                    </AppText>
                    <AppText size={14}>{product.info.ingredients}</AppText>
                  </View>
                ) : null}
                {product.info.allergens?.length ? (
                  <View style={{ gap: 4 }}>
                    <AppText weight="bold" size={13} color={Colors.textSecondary}>
                      ALLERGENE
                    </AppText>
                    <AppText size={14}>{`Enthält ${product.info.allergens.join(', ')}`}</AppText>
                  </View>
                ) : null}
                {product.info.traces?.length ? (
                  <View style={{ gap: 4 }}>
                    <AppText weight="bold" size={13} color={Colors.textSecondary}>
                      KANN SPUREN ENTHALTEN VON
                    </AppText>
                    <AppText size={14}>{product.info.traces.join(', ')}</AppText>
                  </View>
                ) : null}
                <AppText size={12} color={Colors.textSecondary}>
                  EAN {product.info.ean} · {product.info.source ?? 'Demo-Produktdaten, später aus Open Food Facts'} · Angaben ohne Gewähr, maßgeblich ist die Packung.
                </AppText>
                {product.productSourcePage ? (
                  <Pressable accessibilityRole="link" onPress={() => openLink(product.productSourcePage!)} style={{ minHeight: TOUCH, justifyContent: 'center' }}>
                    <AppText weight="bold" size={14} color={Colors.primary}>Produktquelle öffnen</AppText>
                  </Pressable>
                ) : null}
              </Card>
            ) : (
              <Card style={{ borderWidth: 0, borderRadius: Radius.card }}>
                <AppText size={14} color={Colors.textSecondary}>
                  {isProductTypeId(product.id)
                    ? 'Hier sind vergleichbare Artikel verschiedener Marken zusammengefasst. Nährwerte und Zutaten stehen beim einzelnen Artikel.'
                    : 'Für dieses Produkt folgen Nährwerte und Zutaten aus Open Food Facts.'}
                </AppText>
              </Card>
            )}
          </Section>

          {/* Alternativen */}
          {priced ? <Alternatives product={product} storeIds={activeStoreIds} /> : null}

          {/* Melden und Korrekturen an einem Ort */}
          <Section title="Stimmt etwas nicht?">
            <View style={{ borderRadius: Radius.large, backgroundColor: Colors.card, overflow: 'hidden' }}>
              {reportRows.filter((row) => row !== undefined).map((row, index) => <ReportRow key={row.label} {...row} divider={index > 0} />)}
            </View>
          </Section>
        </View>
      </ScrollView>
      <SafeAreaView edges={['bottom']} style={{ backgroundColor: Colors.card, boxShadow: `0 -1px 0 ${Colors.border}` }}>
        {footer}
      </SafeAreaView>
    </SafeAreaView>
  );
}

type ReportRowProps = { icon: IconName; label: string; onPress: () => void };

// Eine Zeile der Gruppe „Stimmt etwas nicht?“, ab der zweiten mit Trennlinie.
function ReportRow({ icon, label, onPress, divider }: ReportRowProps & { divider: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: Spacing.three,
        minHeight: TOUCH,
        paddingVertical: Spacing.two,
        paddingHorizontal: Inset.card,
        borderTopWidth: divider ? 1 : 0,
        borderTopColor: Colors.divider,
        backgroundColor: pressed ? Colors.butterSoft : Colors.card,
      })}>
      <Icon name={icon} size={18} color={Colors.textSecondary} />
      <AppText weight="bold" size={15} style={{ flex: 1 }}>{label}</AppText>
      <Icon name={{ ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }} size={16} color={Colors.textSecondary} />
    </Pressable>
  );
}

function BestPriceCard({ product, storeName, best, savings }: { product: Product; storeName: string; best: Product['prices'][number]; savings: number }) {
  const discount = discountPercent(best);
  const details = [unitPriceLabel(product, best.price), best.demo ? 'Demo' : undefined].filter(Boolean).join(' · ');
  const deal = [
    best.regularPrice ? `statt ${formatEuro(best.regularPrice)}${discount ? ` (−${discount} %)` : ''}` : undefined,
    best.validUntil ? `bis ${observedDateText(best.validUntil)}` : undefined,
  ].filter(Boolean).join(' · ');
  const saving = savings >= 0.01 ? `Du sparst bis zu ${formatEuro(savings)}` : undefined;
  return (
    <View
      accessible
      accessibilityLabel={[
        `Günstigster Preis: ab ${formatEuro(best.price)} bei ${storeName}, ${unitPriceLabel(product, best.price)}${deal ? `, ${deal}` : ''}`,
        saving ? `${saving} gegenüber dem teuersten Markt` : undefined,
        observationText(best),
      ].filter(Boolean).join(', ')}
      style={{ gap: Spacing.two, paddingVertical: 14, paddingHorizontal: Spacing.four, borderRadius: Radius.card, backgroundColor: Colors.butter }}>
      <Kicker>Günstigster Preis</Kicker>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between', gap: Spacing.two }}>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6 }}>
          <AppText weight="extrabold" size={15}>ab</AppText>
          <DisplayText size={40} color={Colors.priceText} style={{ lineHeight: 44 }}>{formatEuro(best.price)}</DisplayText>
        </View>
        <View style={{ alignItems: 'flex-end', flexShrink: 1 }}>
          <AppText weight="extrabold" size={13} style={{ textAlign: 'right' }}>{storeName}</AppText>
          <AppText size={13} style={{ textAlign: 'right', lineHeight: 18 }}>{details}</AppText>
          {deal ? <AppText size={12} color={Colors.textSecondary} style={{ textAlign: 'right' }}>{deal}</AppText> : null}
          <ObservedDate observation={best} size={12} style={{ marginTop: 2 }} />
        </View>
      </View>
      {saving ? <Pill tone="green" label={saving} /> : null}
    </View>
  );
}

// Nährwerte gelten bei Flüssigkeiten je 100 ml (Open Food Facts wie auf der Packung), sonst je 100 g.
// Flüssig: Packung in Litern bzw. Millilitern, ohne erkennbare Packung ein Getränk.
function nutritionBasis(product: Pick<Product, 'unit' | 'categoryId'>): '100 ml' | '100 g' {
  return product.unit === 'l' || (product.unit === 'Stk' && product.categoryId === 'getraenke') ? '100 ml' : '100 g';
}

function NutritionTable({ product }: { product: Product }) {
  const nutrition = product.info?.nutrition ?? {};
  const rows = ([
    ['Energie', nutrition.energyKcal, 'kcal'],
    ['Fett', nutrition.fat, 'g'],
    ['Kohlenhydrate', nutrition.carbs, 'g'],
    ['davon Zucker', nutrition.sugar, 'g'],
    ['Eiweiß', nutrition.protein, 'g'],
    ['Salz', nutrition.salt, 'g'],
  ] as const).filter(([, amount]) => amount !== undefined);
  if (!rows.length) return null;
  return (
    <View>
      <AppText weight="bold" size={13} color={Colors.textSecondary} style={{ marginBottom: Spacing.two }}>
        {`NÄHRWERTE PRO ${nutritionBasis(product).toUpperCase()}`}
      </AppText>
      {rows.map(([label, amount, unit], index) => (
        <View
          key={label}
          style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: Spacing.two, borderTopWidth: index === 0 ? 0 : 1, borderTopColor: Colors.divider }}>
          <AppText size={14} color={label === 'davon Zucker' ? Colors.textSecondary : Colors.text}>
            {label}
          </AppText>
          <AppText weight="semibold" size={14}>
            {`${amount?.toLocaleString('de-DE')} ${unit}`}
          </AppText>
        </View>
      ))}
    </View>
  );
}

function Alternatives({ product, storeIds }: { product: Product; storeIds: StoreId[] }) {
  const { nearby, priceData } = useAppState();
  const alternatives = cheaperAlternatives(priceData, product, storeIds, nearby);
  if (!alternatives.length) return null;
  return (
    <Section title="Günstigere Alternativen">
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: Spacing.three }}>
        {alternatives.map((item) => (
          <ProductCard key={item.id} product={item} />
        ))}
      </ScrollView>
    </Section>
  );
}
