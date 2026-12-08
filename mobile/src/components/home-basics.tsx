import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { CategoryIcon, categoryTint } from '@/components/category-icon';
import { AiBadge } from '@/components/product-image';
import { AppText, DisplayText, observationText, ObservedDate, SectionHeader } from '@/components/ui';
import { Colors, PAGE, Radius, Spacing } from '@/constants/theme';
import { BASIC_CATEGORIES } from '@/data/basic-categories';
import { KI_BASIC_IMAGES } from '@/data/ki-basics';
import { formatReferenceAmount, loadBasicSummaries, marketCountLabel, type BasicSummary } from '@/lib/basics';
import { formatEuro } from '@/lib/pricing';
import { useAppState } from '@/state/app-state';

// Basics: vergleichbare Artikel aller Marken je Produkttyp. Nur sichtbar, wenn Daten da sind.
// Eigene Datei, weil sie Supabase laedt; home-sections bleibt ohne Netzwerk-Abhaengigkeit.
export function HomeBasics() {
  const { priceData } = useAppState();
  const [basics, setBasics] = useState<BasicSummary[]>([]);

  useEffect(() => {
    const controller = new AbortController();
    void loadBasicSummaries(controller.signal).then((items) => {
      if (!controller.signal.aborted) setBasics(items);
    });
    return () => controller.abort();
  }, [priceData.loadedAt]);

  if (!basics.length) return null;
  return (
    <View style={{ gap: 14 }}>
      <View style={{ paddingHorizontal: PAGE }}>
        <SectionHeader title="Basics im Preisvergleich" meta="Vergleichbare Artikel aller Marken, günstigster Preis je Menge" />
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: Spacing.three, paddingHorizontal: PAGE }}>
        {basics.map((basic) => <BasicCard key={basic.id} basic={basic} />)}
      </ScrollView>
    </View>
  );
}

// Karte im Stil der Produktkarten: KI-Bild der Ware (mit „KI“) oder Pastellfläche mit Kategorie-Symbol,
// „ab“-Preis in Tomate, Menge und Märkte.
function BasicCard({ basic }: { basic: BasicSummary }) {
  const markets = marketCountLabel(basic.retailerCount);
  const amount = formatReferenceAmount(basic.referenceAmount, basic.referenceUnit);
  const category = BASIC_CATEGORIES[basic.id] ?? 'sonstiges';
  const kiImage = KI_BASIC_IMAGES[basic.id];
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/basic/[id]', params: { id: basic.id, name: basic.name } })}
      accessibilityRole="button"
      accessibilityLabel={[
        `${basic.name}, ab ${formatEuro(basic.minComparablePrice)} je ${amount}, ${markets}`,
        basic.newestObservedAt ? observationText({ observedAt: basic.newestObservedAt, demo: false }) : undefined,
        kiImage ? 'Bild: KI-Bild' : undefined,
      ].filter(Boolean).join(', ')}
      accessibilityHint="Zeigt das günstigste Angebot je Kette."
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
          backgroundColor: kiImage ? Colors.tile : categoryTint(category, { surface: true }) }}>
        {kiImage ? (
          <>
            <Image source={kiImage} style={{ width: '100%', height: '100%' }} contentFit="contain" />
            <AiBadge compact />
          </>
        ) : <CategoryIcon id={category} size={40} />}
      </View>
      <AppText weight="bold" size={13} numberOfLines={2} style={{ lineHeight: 17, minHeight: 34 }}>{basic.name}</AppText>
      <View style={{ gap: 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 4 }}>
          <AppText weight="extrabold" size={13}>ab</AppText>
          <DisplayText size={21} color={Colors.priceText}>{formatEuro(basic.minComparablePrice)}</DisplayText>
        </View>
        {/* Unten rechts nur das Datum der neuesten Beobachtung. */}
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 4 }}>
          <AppText size={11} color={Colors.textSecondary} style={{ flex: 1 }}>je {amount} · {markets}</AppText>
          {basic.newestObservedAt ? <ObservedDate observation={{ observedAt: basic.newestObservedAt, demo: false }} /> : null}
        </View>
      </View>
    </Pressable>
  );
}
