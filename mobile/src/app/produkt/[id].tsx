import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { AccessibilityInfo, Alert, Pressable, ScrollView, Share, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useLanguage } from '@/i18n/language';

import { PriceChart } from '@/components/price-chart';
import { ListState } from '@/components/system-states';
import { HISTORY_DAYS, usePriceHistory } from '@/lib/price-history';
import { ProductImage } from '@/components/product-image';
import { ProductCard } from '@/components/product-card';
import { OtherSizes } from '@/components/other-sizes';
import {
  AdSlot, AppText, Card, ContentTitle, DisplayText, Icon, type IconName, Kicker, observationText, ObservedDate, OfferPrice, Pill, PriceRanking, RoundButton, Segmented, SupportingText,
} from '@/components/ui';
import { ADS_ENABLED } from '@/constants/app';
import { hydrateCatalogProducts } from '@/lib/catalog';
import { MAX_QUANTITY } from '@/lib/cloud-lists';
import { openStartGate } from '@/lib/start-gate';
import { Colors, Inset, PAGE, Radius, Spacing, TOUCH } from '@/constants/theme';
import { categories, getProduct, productsFor, rememberCatalogProducts, type Product } from '@/data/products';
import type { StoreId } from '@/data/stores';
import { categoryLabel } from '@/i18n/catalog-labels';
import { observedDateText } from '@/lib/observed-date';
import { cheapestPrice, formatEuro, offerBadgeLabel, scopedToNearby, sortedPrices, unitPriceLabel } from '@/lib/pricing';
import { basicTypeProduct, isProductTypeId, useBasicOffers, withBasicPrices } from '@/lib/basket-prices';
import { alertGoalText, alertPriceAtStore, isAlertItemId, referenceSuffix } from '@/lib/price-alerts';
import { productTitle } from '@/lib/product-title';
import { rememberViewedProduct } from '@/lib/recent-products';
import { useAppState } from '@/state/app-state';
import { useFamily } from '@/state/family-state';
import { usePriceAlerts } from '@/state/price-alerts-state';

type Scope = 'near' | 'all';

function Section({ title, meta, children }: { title: string; meta?: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: Spacing.three }}>
      <View>
        <ContentTitle>{title}</ContentTitle>
        {meta ? <SupportingText>{meta}</SupportingText> : null}
      </View>
      {children}
    </View>
  );
}

function ProductSectionAction({ title, icon, testID, expanded, label, onPress, children }: {
  title: string; icon: IconName; testID: string; expanded?: boolean; label?: string; onPress: () => void; children: React.ReactNode;
}) {
  const disclosureIcon: IconName = expanded === undefined
    ? { ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }
    : expanded
      ? { ios: 'chevron.up', android: 'expand_less', web: 'expand_less' }
      : { ios: 'chevron.down', android: 'keyboard_arrow_down', web: 'keyboard_arrow_down' };
  return (
    <Pressable testID={testID} onPress={onPress} accessibilityRole="button"
      accessibilityLabel={label} accessibilityState={expanded === undefined ? undefined : { expanded }}
      style={({ pressed }) => ({
        flexDirection: 'row', alignItems: 'center', gap: Spacing.three, minHeight: TOUCH, padding: Inset.card,
        borderRadius: Radius.card, backgroundColor: pressed ? Colors.butterSoft : Colors.card,
      })}>
      <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: Colors.butterSoft, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={icon} size={18} color={Colors.primary} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <ContentTitle accessibilityRole="text">{title}</ContentTitle>
        {children}
      </View>
      <Icon name={disclosureIcon} size={16} color={Colors.textSecondary} />
    </Pressable>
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
  const { language, t } = useLanguage();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { addToCart, setQuantity, cart, favorites, toggleFavorite, activeStoreIds, activeList, alarms, getStore, priceData, nearby, reloadPrices } = useAppState();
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
          <RoundButton icon={{ ios: 'chevron.left', android: 'arrow_back', web: 'arrow_back' }} label={t('common.back')} onPress={() => router.back()} />
        </View>
        {offline ? (
          <View style={{ flex: 1, justifyContent: 'center' }}>
            <ListState
              status="offline"
              title={t('product.offline')}
              text={t('product.loadFailed')}
              actionLabel={t('common.reload')}
              onRetry={() => {
                setLookedUp(undefined);
                setAttempt((count) => count + 1);
                if (priceData.kind === 'offline') reloadPrices();
              }}
            />
          </View>
        ) : (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: Spacing.two, padding: Spacing.five }}>
            <AppText weight="bold" style={{ textAlign: 'center' }}>{loading ? t('product.loading') : t('product.notFound')}</AppText>
            {loading ? null : (
              <AppText size={14} color={Colors.textSecondary} style={{ textAlign: 'center' }}>
                {t('product.noCatalog')}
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
  const kicker = [product.brand.trim(), category && category.id !== 'sonstiges' ? categoryLabel(category.id, category.shortLabel, language) : undefined].filter(Boolean).join(' · ');
  const all = (nationwide ?? product).prices;
  const near = product.prices.filter((price) => activeStoreIds.includes(price.storeId));
  const segmented = near.length > 0 && near.length < all.length;
  const shown = segmented ? (scope === 'near' ? near : all) : near.length ? near : all;
  const gtin = product.gtin || product.info?.ean;
  const hasDemoHistory = product.history.length > 0;
  const historySubtitle = hasDemoHistory ? t('product.demoHistory') : t('product.recentHistory', { weeks: HISTORY_DAYS / 7 });
  const historyValues = hasDemoHistory && best
    ? [...product.history, best.price]
    : history.status === 'ready' ? history.days.map((day) => day.price) : [];
  const singleHistoryDay = history.status === 'ready' && history.days.length === 1 ? history.days[0]?.day : undefined;
  const alertTitle = alert?.paused ? t('alerts.pausedTitle') : alertHit ? t('alerts.hitTitle')
    : alert || localAlarm ? t('alerts.active') : t('alerts.set');

  const offerShown = shown.some((price) => price.id && (price.isOffer ?? Boolean(price.validUntil || price.regularPrice)));
  // Ersparnis gegenüber dem teuersten Markt (wie auf dem iPhone), nur bei mehreren Märkten.
  const compared = priced ? sortedPrices(product, activeStoreIds) : [];
  const savings = best && compared.length > 1 ? Math.round((compared[compared.length - 1].price - best.price) * 100) / 100 : 0;
  const openReport = () => router.push({ pathname: '/preis-melden/[id]', params: { id: product.id } });
  // „Stimmt etwas nicht?“: „Preis melden“ nur hier, wenn es schon einen Preis gibt (sonst im Fuß).
  const reportRows: (ReportRowProps | undefined)[] = [
    priced ? { icon: { ios: 'camera', android: 'photo_camera', web: 'photo_camera' }, label: t('product.reportPrice'), onPress: openReport } : undefined,
    offerShown ? {
      icon: { ios: 'tag', android: 'sell', web: 'sell' },
      label: t('product.reportExpired'),
      onPress: () => router.push({ pathname: '/korrektur/[id]', params: { id: product.id, kind: 'offer_ended' } }),
    } : undefined,
    {
      icon: { ios: 'exclamationmark.bubble', android: 'feedback', web: 'feedback' },
      label: t('product.reportIssue'),
      onPress: () => router.push({ pathname: '/korrektur/[id]', params: { id: product.id } }),
    },
  ];

  // Ohne Plus ist in einer Gruppe nur die älteste gemeinsame Liste änderbar.
  const editable = () => {
    if (!isReadOnly(activeList)) return true;
    Alert.alert(t('product.readOnly'), t('product.readOnlyHelp', { name: activeList.name }), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('plus.view'), onPress: () => router.push('/plus') },
    ]);
    return false;
  };
  const quantity = cart.find((line) => line.productId === product.id)?.quantity ?? 0;
  // Die Seite bleibt nach dem Hineinlegen offen; an derselben Stelle steht dann die Mengenwahl
  // (docs/UX_V3_EINFACH.md „Produktkarte und Produktseite“).
  const addButton = quantity ? (
    <QuantityStepper
      title={title}
      quantity={quantity}
      onChange={(next) => {
        if (!editable()) return;
        setQuantity(product.id, Math.min(MAX_QUANTITY, next));
        if (next <= 0) AccessibilityInfo.announceForAccessibility(t('product.removed', { name: title }));
      }}
    />
  ) : (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('product.addLabel')}
      accessibilityHint={t('product.addHint')}
      onPress={() => {
        if (!editable()) return;
        addToCart(product.id);
        AccessibilityInfo.announceForAccessibility(t('product.added', { name: title, count: 1 }));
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
      <AppText weight="extrabold" size={16} color="#FFFFFF" style={{ flexShrink: 1, textAlign: 'center' }}>{t('product.add')}</AppText>
    </Pressable>
  );

  // Fester Fuß mit einer Hauptaktion „In den Korb“ bzw. der Mengenwahl. Nur ohne Preis steht „Preis melden“
  // daneben; sonst gehört es zu „Stimmt etwas nicht?“.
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
          <AppText weight="extrabold" size={16} style={{ flexShrink: 1, textAlign: 'center' }}>{t('product.reportPrice')}</AppText>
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
          <RoundButton icon={{ ios: 'chevron.left', android: 'arrow_back', web: 'arrow_back' }} label={t('common.back')} onPress={() => router.back()} />
          <View style={{ flexDirection: 'row', gap: Spacing.two }}>
            <RoundButton
              icon={isFavorite ? { ios: 'heart.fill', android: 'favorite', web: 'favorite' } : { ios: 'heart', android: 'favorite_border', web: 'favorite_border' }}
              label={isFavorite ? t('product.unfavorite') : t('product.favorite')}
              color={isFavorite ? Colors.primary : Colors.text}
              selected={isFavorite}
              onPress={() => toggleFavorite(product.id)}
            />
            <RoundButton
              icon={{ ios: 'square.and.arrow.up', android: 'share', web: 'share' }}
              label={t('product.share')}
              onPress={() => Share.share({
                message: best
                  ? t('product.sharePrice', { name: title, price: formatEuro(best.price), store: getStore(best.storeId).name, date: observedDateText(best.observedAt) })
                  : t('product.shareName', { name: title }),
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
            {[product.packageSize, gtin ? `GTIN ${gtin}` : undefined].filter(Boolean).join(' · ')}
          </AppText>
        </View>

        {/* Butter-Karte „Günstigster Preis“: ab-Preis, Markt, Datum und die mögliche Ersparnis */}
        {best ? (
          <BestPriceCard product={product} storeName={getStore(best.storeId).name} best={best} savings={savings} />
        ) : (
          <View style={{ paddingVertical: 14, paddingHorizontal: Spacing.four, borderRadius: Radius.card, backgroundColor: Colors.butterSoft }}>
            <AppText weight="extrabold" size={15}>{t('price.unobserved')}</AppText>
          </View>
        )}

        {/* Preise je Markt; Nähe und Deutschland nur, wenn sie sich unterscheiden */}
        {priced ? (
          <Section title={t('product.storePrices')} meta={segmented ? undefined : near.length ? t('product.near') : t('product.country')}>
            {segmented ? (
              <Segmented
                label={t('product.scope')}
                value={scope}
                onChange={setScope}
                options={[
                  { value: 'near', label: `${t('product.near')} · ${near.length}` },
                  { value: 'all', label: `${t('product.germany')} · ${all.length}` },
                ]}
              />
            ) : null}
            {/* Preisbeobachtungen bleiben strikt getrennt von Anzeigen (AdSlot steht unter der Liste). */}
            <PriceRanking product={product} prices={shown} distanceKm={(storeId) => getStore(storeId).distanceKm} />
            <SupportingText>
              {t('product.observations')}
            </SupportingText>
          </Section>
        ) : null}

        {/* Anzeige nur außerhalb der Preisliste, immer gekennzeichnet (derzeit aus). */}
        {ADS_ENABLED ? <AdSlot /> : null}

        <View style={{ gap: Spacing.five, marginTop: Spacing.three }}>
          {/* Preisverlauf, eingeklappt hinter Disclosure */}
          {priced && best ? (
            <View style={{ backgroundColor: Colors.card, borderRadius: Radius.card }}>
              <ProductSectionAction title={t('product.history')} testID="product-price-history"
                icon={{ ios: 'chart.xyaxis.line', android: 'show_chart', web: 'show_chart' }}
                expanded={historyOpen} label={`${t('product.history')}, ${historySubtitle}`} onPress={() => setHistoryOpen((open) => !open)}>
                <SupportingText>{historySubtitle}</SupportingText>
              </ProductSectionAction>
              {historyOpen ? (
                <View testID="product-price-history-content" style={{ paddingHorizontal: Inset.card, paddingBottom: Inset.card }}>
                  {historyValues.length >= 2 ? <PriceChart values={historyValues} /> : (
                    <SupportingText accessibilityLiveRegion="polite">
                      {history.status === 'error'
                        ? t('product.historyFailed')
                        : history.status === 'ready'
                          ? singleHistoryDay
                            ? t('product.oneObservation', { date: observedDateText(singleHistoryDay) })
                            : t('product.noHistory')
                          : t('product.historyLoading')}
                    </SupportingText>
                  )}
                </View>
              ) : null}
            </View>
          ) : null}

          {/* Preisalarm */}
          {inAccount || priced ? (
            <ProductSectionAction title={alertTitle} testID="product-price-alert"
              icon={{ ios: 'bell', android: 'notifications', web: 'notifications' }}
              onPress={() => router.push({ pathname: '/preisalarm/[id]', params: { id: product.id } })}>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', gap: Spacing.two }}>
                <SupportingText color={alertHit ? Colors.greenText : undefined} style={{ flexShrink: 1 }}>
                  {alertHit
                    ? alertPriceAtStore(t, alert.matchPrice!, alertSuffix, alert.matchRetailer)
                    : alert
                      ? alertGoalText(alert, alertSuffix, t)
                      : localAlarm
                        ? t('alerts.localTarget', { price: formatEuro(localAlarm.targetPrice) })
                        : t('alerts.description')}
                </SupportingText>
                {alertHit && alert.matchObservedAt ? <ObservedDate observation={{ observedAt: alert.matchObservedAt, demo: false }} /> : null}
              </View>
            </ProductSectionAction>
          ) : null}

          {/* Gleiches Produkt in anderen Packungen (family_key), nach Grundpreis */}
          <OtherSizes productId={product.id} />

          {/* Produktinfos */}
          <Section title={t('product.info')}>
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
                      {t('product.ingredients')}
                    </AppText>
                    <AppText size={14}>{product.info.ingredients}</AppText>
                  </View>
                ) : null}
                {product.info.allergens?.length ? (
                  <View style={{ gap: 4 }}>
                    <AppText weight="bold" size={13} color={Colors.textSecondary}>
                      {t('product.allergens')}
                    </AppText>
                    <AppText size={14}>{t('product.contains', { items: product.info.allergens.join(', ') })}</AppText>
                  </View>
                ) : null}
                {product.info.traces?.length ? (
                  <View style={{ gap: 4 }}>
                    <AppText weight="bold" size={13} color={Colors.textSecondary}>
                      {t('product.traces')}
                    </AppText>
                    <AppText size={14}>{product.info.traces.join(', ')}</AppText>
                  </View>
                ) : null}
                <SupportingText>
                  {t('product.packaging')}
                </SupportingText>
              </Card>
            ) : (
              <Card style={{ borderWidth: 0, borderRadius: Radius.card }}>
                <SupportingText>
                  {isProductTypeId(product.id)
                    ? t('product.typeInfo')
                    : t('product.noInfo')}
                </SupportingText>
              </Card>
            )}
          </Section>

          {/* Alternativen */}
          {priced ? <Alternatives product={product} storeIds={activeStoreIds} /> : null}

          {/* Melden und Korrekturen an einem Ort */}
          <Section title={t('product.somethingWrong')}>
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

// Mengenwahl „− 2 im Korb +“ im Fuß der Produktseite, Knöpfe 52 dp (Vorbild: Blatt eines Listenartikels).
// „−“ bei Menge 1 nimmt den Artikel aus dem Korb, „+“ endet bei MAX_QUANTITY.
function QuantityStepper({ title, quantity, onChange }: { title: string; quantity: number; onChange: (quantity: number) => void }) {
  const { t } = useLanguage();
  const atMax = quantity >= MAX_QUANTITY;
  const step = (icon: IconName, label: string, next: number, disabled = false) => (
    <Pressable
      onPress={() => onChange(next)}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      style={({ pressed }) => ({
        width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center',
        backgroundColor: pressed ? Colors.butter : 'transparent', opacity: disabled ? 0.4 : 1,
      })}>
      <Icon name={icon} size={22} color={Colors.text} />
    </Pressable>
  );
  return (
    <View testID="product-quantity" style={{
      flex: 1.25, minHeight: 54, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
      paddingHorizontal: 1, borderRadius: Radius.pill, backgroundColor: Colors.butterSoft,
    }}>
      {step({ ios: 'minus', android: 'remove', web: 'remove' }, quantity > 1 ? t('product.decrease') : t('product.remove', { name: title }), quantity - 1)}
      <AppText weight="extrabold" size={16} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}
        accessibilityLiveRegion="polite" style={{ flexShrink: 1, textAlign: 'center' }}>
        {t('product.quantity', { count: quantity })}
      </AppText>
      {step({ ios: 'plus', android: 'add', web: 'add' }, t('product.increase'), quantity + 1, atMax)}
    </View>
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
  const { t } = useLanguage();
  const offerLabel = offerBadgeLabel(best);
  const offer = offerLabel === 'Angebot' ? t('product.offer') : offerLabel;
  const details = [unitPriceLabel(product, best.price), best.demo ? 'Demo' : undefined].filter(Boolean).join(' · ');
  const regularPrice = best.regularPrice && best.regularPrice > best.price ? formatEuro(best.regularPrice) : undefined;
  const validity = best.validUntil ? t('product.validUntil', { date: observedDateText(best.validUntil) }) : undefined;
  const saving = savings >= 0.01 ? t('product.savings', { price: formatEuro(savings) }) : undefined;
  return (
    <View
      accessible
      accessibilityLabel={[
        t('product.bestA11y', { price: formatEuro(best.price), regular: regularPrice ? t('product.instead', { price: regularPrice }) : '', store: storeName, unit: unitPriceLabel(product, best.price) }),
        offer,
        validity,
        saving ? t('product.savingsCompare', { saving }) : undefined,
        observationText(best, t),
      ].filter(Boolean).join(', ')}
      style={{ gap: Spacing.two, paddingVertical: 14, paddingHorizontal: Spacing.four, borderRadius: Radius.card, backgroundColor: offer ? Colors.offerSurface : Colors.butter }}>
      <Kicker>{t('product.best')}</Kicker>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between', gap: Spacing.two }}>
        <View style={{ flexShrink: 1 }}>
          {offer ? <OfferPrice observation={best} label={offer} size={40} regularSize={13} prefix={t('product.priceFrom')} /> : (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', gap: 6 }}>
              <AppText weight="extrabold" size={15}>{t('product.priceFrom')}</AppText>
              <DisplayText size={40} color={Colors.priceText} style={{ lineHeight: 44 }}>{formatEuro(best.price)}</DisplayText>
            </View>
          )}
        </View>
        <View style={{ alignItems: 'flex-end', flexShrink: 1 }}>
          <AppText weight="extrabold" size={13} style={{ textAlign: 'right' }}>{storeName}</AppText>
          <AppText size={13} style={{ textAlign: 'right', lineHeight: 18 }}>{details}</AppText>
          {validity ? <AppText size={13} color={Colors.textSecondary} style={{ textAlign: 'right', lineHeight: 18 }}>{validity}</AppText> : null}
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
  const { t } = useLanguage();
  const nutrition = product.info?.nutrition ?? {};
  const rows = ([
    ['product.energy', nutrition.energyKcal, 'kcal'],
    ['product.fat', nutrition.fat, 'g'],
    ['product.carbs', nutrition.carbs, 'g'],
    ['product.sugar', nutrition.sugar, 'g'],
    ['product.protein', nutrition.protein, 'g'],
    ['product.salt', nutrition.salt, 'g'],
  ] as const).filter(([, amount]) => amount !== undefined);
  if (!rows.length) return null;
  return (
    <View>
      <AppText weight="bold" size={13} color={Colors.textSecondary} style={{ marginBottom: Spacing.two }}>
        {t('product.nutrition', { basis: nutritionBasis(product).toUpperCase() })}
      </AppText>
      {rows.map(([label, amount, unit], index) => (
        <View
          key={label}
          style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: Spacing.two, borderTopWidth: index === 0 ? 0 : 1, borderTopColor: Colors.divider }}>
          <AppText size={14} color={label === 'product.sugar' ? Colors.textSecondary : Colors.text}>
            {t(label)}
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
  const { t } = useLanguage();
  const { nearby, priceData } = useAppState();
  const alternatives = cheaperAlternatives(priceData, product, storeIds, nearby);
  if (!alternatives.length) return null;
  return (
    <Section title={t('product.alternatives')}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: Spacing.three }}>
        {alternatives.map((item) => (
          <ProductCard key={item.id} product={item} />
        ))}
      </ScrollView>
    </Section>
  );
}
