import { Pressable, ScrollView, useWindowDimensions, View } from 'react-native';

import { FilterChip } from '@/components/filter-chip';
import { Icon, SupportingText, type IconName } from '@/components/ui';
import { Colors, Radius, Spacing, TOUCH } from '@/constants/theme';
import type { StoreId } from '@/data/stores';
import { isLargeFont } from '@/lib/font-scale';
import type { ResultLayout } from '@/lib/result-layout';
import { marketsLabel, type ActiveFilter, type FilterKey } from '@/lib/search-filters';

type Props = {
  // „33 Treffer“ bzw. „274 Angebote“.
  count?: string;
  filterCount: number;
  onOpenFilter: () => void;
  layout: ResultLayout;
  onLayoutChange: (layout: ResultLayout) => void;
  // Nur Angebote: Pille „Alle Märkte ▾“ (zeigt „Rewe“ oder „3 Märkte“); undefined = alle aktiven Märkte.
  markets?: { storeIds: readonly StoreId[] | undefined; onPress: () => void };
  // Gesetzte Filter als Chips zum Entfernen; ohne Filter steht unter der Zeile nichts.
  chips?: readonly ActiveFilter[];
  onRemove?: (key: FilterKey) => void;
  onClearAll?: () => void;
};

const FILTER: IconName = { ios: 'slider.horizontal.3', android: 'tune', web: 'tune' };
const LAYOUTS: { value: ResultLayout; label: string; icon: IconName }[] = [
  { value: 'grid', label: 'Kacheln', icon: { ios: 'square.grid.2x2', android: 'grid_view', web: 'grid_view' } },
  { value: 'list', label: 'Liste', icon: { ios: 'list.bullet', android: 'view_list', web: 'view_list' } },
];

// Ab dieser Systemschrift (oder auf schmalen Geräten) passen Märkte, Filter und Umschalter nicht mehr in eine Zeile.
// Dann steht die Kopfzeile geplant in zwei Zeilen statt zufällig umzubrechen (Durchgang 13.12.2026).
export function stackedResultBar({ fontScale, width }: { fontScale: number; width: number }) {
  return isLargeFont(fontScale) || width < 380;
}

// Eine ruhige Zeile über jeder Liste: links die Anzahl, rechts „Filter (n)“ und der Umschalter Kacheln ↔ Liste.
// Mit Märkte-Pille (Angebote) wie auf dem iPhone: Märkte und Filter links, Umschalter rechts, die Anzahl klein
// darunter, damit alles in eine Zeile passt. Bei großer Schrift zwei Zeilen: oben Märkte und Filter, darunter
// Anzahl und Umschalter.
export function ResultBar({ count, filterCount, onOpenFilter, layout, onLayoutChange, markets, chips = [], onRemove, onClearAll }: Props) {
  const stacked = stackedResultBar(useWindowDimensions());
  const marketText = marketsLabel(markets?.storeIds);
  const countText = count ? (
    <SupportingText weight="semibold" accessibilityLiveRegion="polite" style={markets ? undefined : { flexGrow: 1 }}>
      {count}
    </SupportingText>
  ) : null;
  const filter = (
    <FilterChip label="Filter" icon={FILTER} count={filterCount} selected={filterCount > 0} onPress={onOpenFilter}
      accessibilityLabel={filterCount ? `Filter, ${filterCount} gesetzt` : 'Filter'} />
  );
  return (
    <View style={{ gap: Spacing.two }}>
      {markets && stacked ? (
        <>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Spacing.two }}>
            <FilterChip label={marketText} caret selected={Boolean(markets.storeIds?.length)} onPress={markets.onPress}
              accessibilityLabel={`Märkte: ${marketText}`} />
            {filter}
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.two }}>
            <View style={{ flex: 1 }}>{countText}</View>
            <LayoutSwitch layout={layout} onChange={onLayoutChange} />
          </View>
        </>
      ) : markets ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Spacing.two }}>
          <FilterChip label={marketText} caret selected={Boolean(markets.storeIds?.length)} onPress={markets.onPress}
            accessibilityLabel={`Märkte: ${marketText}`} />
          {filter}
          <View style={{ marginLeft: 'auto' }}>
            <LayoutSwitch layout={layout} onChange={onLayoutChange} />
          </View>
        </View>
      ) : (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: Spacing.two }}>
          {countText}
          {/* Reicht auch die eigene Zeile nicht (sehr große Schrift), rutscht der Umschalter darunter statt über den Rand. */}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', alignItems: 'center', gap: Spacing.two, marginLeft: 'auto', flexShrink: 1 }}>
            {filter}
            <LayoutSwitch layout={layout} onChange={onLayoutChange} />
          </View>
        </View>
      )}
      {markets && !stacked ? countText : null}
      {chips.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ gap: Spacing.two, alignItems: 'center' }}>
          {chips.map((chip) => (
            <FilterChip key={chip.key} label={chip.label} removable onPress={() => onRemove?.(chip.key)} />
          ))}
          <Pressable onPress={onClearAll} accessibilityRole="button"
            style={({ pressed }) => ({ minHeight: TOUCH, justifyContent: 'center', paddingHorizontal: Spacing.two, opacity: pressed ? 0.7 : 1 })}>
            <SupportingText weight="bold" color={Colors.primary} style={{ textDecorationLine: 'underline' }}>Alle löschen</SupportingText>
          </Pressable>
        </ScrollView>
      ) : null}
    </View>
  );
}

// Umschalter Kacheln ↔ Liste (zwei Symbole, je 48 dp).
function LayoutSwitch({ layout, onChange }: { layout: ResultLayout; onChange: (layout: ResultLayout) => void }) {
  return (
    <View style={{ flexDirection: 'row', borderRadius: Radius.pill, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.card, overflow: 'hidden' }}>
      {LAYOUTS.map((option) => {
        const selected = layout === option.value;
        return (
          <Pressable key={option.value} onPress={() => onChange(option.value)} accessibilityRole="button"
            accessibilityLabel={option.label} accessibilityState={{ selected }}
            style={({ pressed }) => ({
              width: TOUCH, height: TOUCH, alignItems: 'center', justifyContent: 'center',
              backgroundColor: pressed ? Colors.butterSoft : selected ? Colors.butter : 'transparent',
            })}>
            <Icon name={option.icon} size={20} color={selected ? Colors.text : Colors.textSecondary} />
          </Pressable>
        );
      })}
    </View>
  );
}
