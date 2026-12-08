import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';

import { SheetScroll } from '@/components/sheet';
import { EmptyState } from '@/components/system-states';
import { AppText, observationText, ObservedDate } from '@/components/ui';
import { Colors, Inset, Radius, Spacing } from '@/constants/theme';
import { getProduct } from '@/data/products';
import { cheapestOfferPerRetailer, formatComparablePrice, formatReferenceAmount, loadBasicOffers, type BasicOffer } from '@/lib/basics';
import { formatDate, formatEuro } from '@/lib/pricing';
import { useAppState } from '@/state/app-state';

// Sheet zu einem Basic: günstigstes Angebot je Kette, sortiert nach Vergleichspreis.
// Keine Quellenangabe am Preis, nur das Datum der Beobachtung.
export default function BasicSheet() {
  const { id, name } = useLocalSearchParams<{ id: string; name?: string }>();
  const { addToCart } = useAppState();
  const [result, setResult] = useState<{ key: string; offers: BasicOffer[] }>();
  const [attempt, setAttempt] = useState(0);
  const [addedId, setAddedId] = useState<string>();
  const key = `${id}#${attempt}`;

  useEffect(() => {
    if (!id) return;
    const controller = new AbortController();
    void loadBasicOffers(id, controller.signal).then((offers) => {
      if (!controller.signal.aborted) setResult({ key: `${id}#${attempt}`, offers });
    });
    return () => controller.abort();
  }, [id, attempt]);

  const loading = Boolean(id) && result?.key !== key;
  const offers = loading ? [] : cheapestOfferPerRetailer(result?.offers ?? []);
  const best = offers[0];
  const title = name || best?.basicName || 'Basics';
  // Nur Artikel, die die Einkaufsliste schon kennt (Listen-State speichert Artikel-IDs).
  const listable = best?.articleId && getProduct(best.articleId) ? best.articleId : undefined;

  return (
    <SheetScroll contentContainerStyle={{ padding: Spacing.four, paddingTop: Spacing.five, gap: Spacing.four, paddingBottom: Spacing.six }}>
      <View style={{ gap: Spacing.one }}>
        <AppText weight="extrabold" size={22} accessibilityRole="header">
          {title}
        </AppText>
        <AppText size={13} color={Colors.textSecondary}>
          {best
            ? `Günstigstes Angebot je Kette, sortiert nach Preis je ${formatReferenceAmount(best.referenceAmount, best.referenceUnit)}.`
            : 'Günstigstes Angebot je Kette, sortiert nach Vergleichspreis.'}
        </AppText>
      </View>

      {loading ? (
        <View style={{ paddingVertical: Inset.empty, alignItems: 'center' }}>
          <ActivityIndicator accessibilityLabel="Angebote werden geladen" color={Colors.primary} />
        </View>
      ) : offers.length ? (
        <>
          <View
            accessibilityRole="list"
            accessibilityLabel={`Angebote für ${title}`}
            style={{ borderRadius: Radius.large, borderWidth: 1, borderColor: Colors.border, overflow: 'hidden' }}>
            {offers.map((offer, index) => <OfferRow key={offer.id} offer={offer} best={index === 0} />)}
          </View>

          {listable && best ? (
            <Pressable
              onPress={() => {
                addToCart(listable);
                setAddedId(listable);
              }}
              disabled={addedId === listable}
              accessibilityRole="button"
              accessibilityState={{ disabled: addedId === listable }}
              accessibilityLabel={addedId === listable
                ? `${best.productName} steht auf der Liste`
                : `Günstigstes Angebot auf die Liste: ${best.productName} bei ${best.retailerName}`}
              style={({ pressed }) => ({
                minHeight: 48,
                alignItems: 'center',
                justifyContent: 'center',
                paddingHorizontal: Inset.buttonH,
                borderRadius: Radius.pill,
                backgroundColor: addedId === listable ? Colors.greenSoft : pressed ? Colors.primaryDark : Colors.primary,
              })}>
              <AppText weight="bold" size={15} color={addedId === listable ? Colors.green : '#FFFFFF'}>
                {addedId === listable ? 'Auf der Liste ✓' : `Auf die Liste · ${best.retailerName}`}
              </AppText>
            </Pressable>
          ) : null}

          <AppText size={11} color={Colors.textSecondary}>
            Vergleichspreise sind auf dieselbe Menge umgerechnet. Preise sind Beobachtungen aus ganz Deutschland, keine
            garantierten Marktpreise – im Markt kann der Preis abweichen.
          </AppText>
        </>
      ) : (
        <EmptyState
          title="Gerade keine aktuellen Angebote"
          text="Für diesen Artikel liegen im Moment keine aktuellen Preisbeobachtungen vor.">
          <Pressable
            onPress={() => setAttempt((value) => value + 1)}
            accessibilityRole="button"
            accessibilityLabel="Angebote erneut laden"
            style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: Inset.buttonH }}>
            <AppText weight="bold" size={15} color={Colors.primary}>
              Erneut laden
            </AppText>
          </Pressable>
        </EmptyState>
      )}
    </SheetScroll>
  );
}

function OfferRow({ offer, best }: { offer: BasicOffer; best: boolean }) {
  const comparable = formatComparablePrice(offer.comparablePrice, offer.referenceAmount, offer.referenceUnit);
  const reference = formatReferenceAmount(offer.referenceAmount, offer.referenceUnit);
  const article = [offer.brandName, offer.productName].filter(Boolean).join(' ');
  const observed = { observedAt: offer.observedAt, demo: false };
  const app = offer.requiresApp ? `nur mit ${offer.appName ?? 'Händler-App'}` : undefined;
  const validUntil = offer.validUntil ? `gültig bis ${formatDate(offer.validUntil)}` : undefined;
  const pack = `${offer.packageLabel ? `${offer.packageLabel} · ` : ''}Packpreis ${formatEuro(offer.price)}`;
  const label = [
    `${offer.retailerName}${best ? ', bester Preis' : ''}`,
    article,
    comparable,
    pack,
    offer.regularPrice ? `statt ${formatEuro(offer.regularPrice)}` : undefined,
    app,
    validUntil,
    observationText(observed),
  ].filter(Boolean).join(', ');

  return (
    <View
      accessible
      accessibilityLabel={label}
      style={{
        flexDirection: 'row',
        gap: Spacing.three,
        padding: Inset.row,
        minHeight: 44,
        backgroundColor: best ? Colors.greenSoft : Colors.card,
        borderTopWidth: best ? 0 : 1,
        borderTopColor: Colors.border,
      }}>
      <View style={{ flex: 1, gap: 2 }}>
        <AppText weight="bold" size={15}>
          {offer.retailerName}
          {best ? <AppText weight="bold" size={12} color={Colors.green}>{'  · Bester Preis'}</AppText> : null}
        </AppText>
        <AppText size={13} numberOfLines={2}>{article}</AppText>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 6 }}>
          <AppText size={12} color={Colors.textSecondary}>{pack}</AppText>
          {offer.regularPrice ? (
            <AppText size={12} color={Colors.textSecondary} style={{ textDecorationLine: 'line-through' }}>
              {formatEuro(offer.regularPrice)}
            </AppText>
          ) : null}
        </View>
        {app || validUntil ? (
          <AppText size={11} weight="semibold" color={Colors.deal}>
            {[app, validUntil].filter(Boolean).join(' · ')}
          </AppText>
        ) : null}
      </View>
      {/* Rechts Vergleichspreis, unten rechts nur das Datum. */}
      <View style={{ alignItems: 'flex-end', justifyContent: 'space-between', gap: 2 }}>
        <View style={{ alignItems: 'flex-end', gap: 2 }}>
          <AppText weight="extrabold" size={17} color={best ? Colors.green : Colors.text}>
            {formatEuro(offer.comparablePrice)}
          </AppText>
          <AppText size={11} color={Colors.textSecondary}>je {reference}</AppText>
        </View>
        <ObservedDate observation={observed} />
      </View>
    </View>
  );
}
