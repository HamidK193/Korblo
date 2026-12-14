import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { FlatList, Pressable, View } from 'react-native';

import { CategoryIcon, categoryTint } from '@/components/category-icon';
import { AppText, DisplayText, observationText, ObservedDate, SectionHeader } from '@/components/ui';
import { Colors, PAGE, Radius, Spacing } from '@/constants/theme';
import { BASIC_CATEGORIES } from '@/data/basic-categories';
import { getProduct, type ImageKind, type PriceObservation, type Product } from '@/data/products';
import type { StoreId } from '@/data/stores';
import { basicTypeProduct, withBasicPrices } from '@/lib/basket-prices';
import { loadAllBasicOffers, loadBasicSummaries, marketCountLabel, type BasicOffer, type BasicSummary } from '@/lib/basics';
import { useKiBasicImage, useKiBasicImages } from '@/lib/ki-basic-images';
import { cheapestPrice, formatEuro, scopedToNearby } from '@/lib/pricing';
import { useAppState } from '@/state/app-state';

const NO_FAILED: ReadonlySet<string> = new Set();

export type BasicCardData = { basic: BasicSummary; product: Product; best: PriceObservation; markets: number };
// Bild einer Karte aus start_page; „produce“ (lose Ware) füllt die Fläche.
type BasicImage = { imageUrl: string; imageKind: ImageKind };

// Karte aus denselben Angeboten wie die Produktseite (nur Standardketten, je Kette das günstigste):
// „ab“-Preis, Menge, Datum und Marktzahl gehören zur selben Beobachtung bzw. denselben Angeboten.
// Ohne Angebot einer Standardkette gibt es keine Karte (die Übersicht allein zählt auch andere Händler
// und nennt nur das neueste Datum). Netto zählt als eine Kette, mit dem Preis des Händlers im Umkreis (`nearby`).
export function basicCard(
  basic: BasicSummary,
  offers: readonly BasicOffer[] | undefined,
  storeIds: StoreId[],
  nearby: ReadonlySet<string> | null = null,
): BasicCardData | undefined {
  if (!offers?.length) return undefined;
  const base = getProduct(basic.id) ?? basicTypeProduct({
    basicType: basic.id, basicName: basic.name, referenceAmount: basic.referenceAmount, referenceUnit: basic.referenceUnit,
  });
  const priced = scopedToNearby(withBasicPrices(base, offers), nearby);
  const prices = priced.prices.filter((price) => !price.demo);
  if (!prices.length) return undefined;
  const product = { ...priced, prices };
  const best = cheapestPrice(product, storeIds);
  return best ? { basic, product, best, markets: prices.length } : undefined;
}

// „Günstig in deiner Nähe“: Basics, vergleichbare Artikel aller Marken je Produkttyp. Nur sichtbar, wenn Daten da sind.
// Eigene Datei, weil sie Supabase laedt; home-sections bleibt ohne Netzwerk-Abhaengigkeit.
export function HomeBasics() {
  const { priceData, activeStoreIds, nearby } = useAppState();
  const [data, setData] = useState<{ basics: BasicSummary[]; offers: Record<string, BasicOffer[]> }>();

  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      const basics = await loadBasicSummaries(controller.signal);
      if (controller.signal.aborted || !basics.length) return;
      const offers = await loadAllBasicOffers(basics.map((basic) => basic.id), controller.signal);
      if (!controller.signal.aborted && offers) setData({ basics, offers });
    })();
    return () => controller.abort();
  }, [priceData.loadedAt]);

  // Auf Start nur Basics mit freigegebenem Bild (docs/APP_ABGLEICH.md „Start“).
  const kiImages = useKiBasicImages();
  const demo = priceData.kind === 'demo';
  const cards = basicCards(data, activeStoreIds, nearby, HOME_BASICS_MAX + 4, (id) => demo || Boolean(kiImages?.has(id)));
  return <HomeBasicsRow cards={cards} />;
}

const HOME_BASICS_MAX = 12;

// Die Leiste „Günstig in deiner Nähe“ mit höchstens 12 Karten; lädt ein Bild nicht, verschwindet die Karte und die
// nächste rückt nach. Karten aus start_page bringen ihr Bild mit (imageUrl), sonst das KI-Bild des Typs.
export function HomeBasicsRow({ cards: all }: { cards: readonly (BasicCardData & Partial<BasicImage>)[] }) {
  const { storesFromOsm } = useAppState();
  const [failed, setFailed] = useState<ReadonlySet<string>>(NO_FAILED);
  const hide = (id: string) => setFailed((current) => (current.has(id) ? current : new Set(current).add(id)));
  const cards = all.filter((card) => !failed.has(card.basic.id)).slice(0, HOME_BASICS_MAX);
  if (!cards.length) return null;
  return (
    <View style={{ gap: 14 }}>
      <View style={{ paddingHorizontal: PAGE }}>
        {/* „In deiner Nähe“ nur mit Standort; sonst stammen die Preise aus ganz Deutschland (wie auf dem iPhone). */}
        <SectionHeader title={storesFromOsm ? 'Günstig in deiner Nähe' : 'Günstige Basics'} meta="Alle Marken, günstigster Preis je Menge"
          action="Alle" onAction={() => router.navigate({ pathname: '/suche', params: { nurBasics: '1' } })} />
      </View>
      <FlatList
        testID="home-row-Günstig in deiner Nähe"
        horizontal
        data={cards}
        keyExtractor={(card) => card.basic.id}
        renderItem={({ item }) => <BasicCard card={item} onImageError={hide} />}
        initialNumToRender={3}
        windowSize={3}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: Spacing.three, paddingHorizontal: PAGE }}
      />
    </View>
  );
}

// Höchstens `limit` Karten in der Reihenfolge der Basics-Übersicht (Start: 12 und 4 zum Nachrücken).
export function basicCards(
  data: { basics: BasicSummary[]; offers: Record<string, BasicOffer[]> } | undefined,
  storeIds: StoreId[],
  nearby: ReadonlySet<string> | null,
  limit = 12,
  shown: (basicId: string) => boolean = () => true,
): BasicCardData[] {
  if (!data) return [];
  const cards: BasicCardData[] = [];
  for (const basic of data.basics) {
    if (cards.length >= limit) break;
    if (!shown(basic.id)) continue;
    const card = basicCard(basic, data.offers[basic.id], storeIds, nearby);
    if (card) cards.push(card);
  }
  return cards;
}

// Karte im Stil der Produktkarten: KI-Bild der Ware oder Pastellfläche mit Kategorie-Symbol,
// „ab“-Preis in Tomate, Menge und Märkte.
function BasicCard({ card: { basic, product, best, markets: count, imageUrl, imageKind }, onImageError }: {
  card: BasicCardData & Partial<BasicImage>; onImageError?: (id: string) => void;
}) {
  const markets = marketCountLabel(count);
  // Weicht die Packung des Preises von der Menge des Basics ab: „umgerechnet auf 400 g“ statt „je 400 g“.
  const amount = best.convertedTo ? `umgerechnet auf ${best.convertedTo}` : `je ${product.packageSize}`;
  const category = BASIC_CATEGORIES[basic.id] ?? 'sonstiges';
  const kiImage = useKiBasicImage(basic.id);
  const image = imageUrl ?? kiImage?.thumb;
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/produkt/[id]', params: { id: basic.id } })}
      accessibilityRole="button"
      accessibilityLabel={[
        `${basic.name}, ab ${formatEuro(best.price)} ${amount}, ${markets}`,
        observationText(best),
        image ? 'Bild: KI-Bild' : undefined,
      ].filter(Boolean).join(', ')}
      accessibilityHint="Öffnet das Produkt mit den Preisen je Markt."
      style={({ pressed }) => ({
        width: 150,
        gap: 6,
        padding: 10,
        borderRadius: Radius.card,
        backgroundColor: Colors.card,
        opacity: pressed ? 0.85 : 1,
      })}>
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
        style={{ height: 72, borderRadius: Radius.medium, overflow: 'hidden', alignItems: 'center', justifyContent: 'center',
          backgroundColor: image ? Colors.tile : categoryTint(category, { surface: true }) }}>
        {image ? (
          <Image source={image} style={{ width: '100%', height: '100%' }} contentFit={imageKind === 'produce' ? 'cover' : 'contain'} cachePolicy="memory-disk"
            onError={() => onImageError?.(basic.id)} />
        ) : <CategoryIcon id={category} size={40} />}
      </View>
      <AppText weight="bold" size={13} numberOfLines={2} style={{ lineHeight: 17, minHeight: 34 }}>{basic.name}</AppText>
      <View style={{ gap: 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 4 }}>
          <AppText weight="extrabold" size={13}>ab</AppText>
          <DisplayText size={21} color={Colors.priceText}>{formatEuro(best.price)}</DisplayText>
        </View>
        {/* Unten rechts das Datum des gezeigten Preises. */}
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 4 }}>
          <AppText size={11} color={Colors.textSecondary} style={{ flex: 1 }}>{amount} · {markets}</AppText>
          <ObservedDate observation={best} />
        </View>
      </View>
    </Pressable>
  );
}
