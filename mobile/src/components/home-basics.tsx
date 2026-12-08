import { Link } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { AppText, SectionHeader } from '@/components/ui';
import { Colors, Inset, Radius, Spacing } from '@/constants/theme';
import { loadBasicSummaries, marketCountLabel, type BasicSummary } from '@/lib/basics';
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
    <View style={{ gap: Spacing.three }}>
      <View style={{ paddingHorizontal: Spacing.four }}>
        <SectionHeader title="Basics im Preisvergleich" meta="Vergleichbare Artikel aller Marken, günstigster Preis je Menge" />
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: Spacing.three, paddingHorizontal: Spacing.four }}>
        {basics.map((basic) => <BasicCard key={basic.id} basic={basic} />)}
      </ScrollView>
    </View>
  );
}

function BasicCard({ basic }: { basic: BasicSummary }) {
  const markets = marketCountLabel(basic.retailerCount);
  return (
    <Link href={{ pathname: '/basic/[id]', params: { id: basic.id, name: basic.name } }} asChild>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${basic.name}, ab ${formatEuro(basic.minComparablePrice)}, ${markets}`}
        accessibilityHint="Zeigt das günstigste Angebot je Kette."
        style={({ pressed }) => ({
          width: 156,
          minHeight: 104,
          justifyContent: 'space-between',
          gap: Spacing.two,
          padding: Inset.compact,
          borderRadius: Radius.large,
          borderWidth: 1,
          borderColor: Colors.border,
          backgroundColor: pressed ? Colors.tile : Colors.card,
        })}>
        <AppText weight="bold" size={14} numberOfLines={2}>{basic.name}</AppText>
        <View style={{ gap: 2 }}>
          <AppText weight="extrabold" size={17}>ab {formatEuro(basic.minComparablePrice)}</AppText>
          <AppText size={12} color={Colors.textSecondary}>{markets}</AppText>
        </View>
      </Pressable>
    </Link>
  );
}
