import { Modal, Platform, Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Group, PrimaryButton, ToggleRow } from '@/components/settings';
import { AppText, Icon, StoreBadge } from '@/components/ui';
import { Colors, Inset, Radius, Spacing, TOUCH } from '@/constants/theme';
import type { StoreId } from '@/data/stores';
import { effectiveSort, MAX_AGE_DAYS, searchSorts, type SearchFilters } from '@/lib/search-filters';
import { useAppState } from '@/state/app-state';

// Gleiche Namen und Regeln wie im Web und auf dem iPhone (docs/SUCHE.md, „Filter, Sortierung und Umkreis“).
export type { SearchFilters };

type Props = {
  visible: boolean;
  filters: SearchFilters;
  // Standort mit geladenen Filialen: erst dann gibt es die Sortierung „Entfernung“.
  distanceAvailable: boolean;
  resultCount: number;
  onChange: (filters: SearchFilters) => void;
  onReset: () => void;
  onClose: () => void;
};

// Auf Android ist das Modal randlos (Vollbild unter Status- und Navigationsleiste): Kopf und
// „Treffer anzeigen“ halten dort Abstand. SafeAreaView misst im eigenen Fenster des Modals.
// Auf iOS ist es ein Page-Sheet unter der Statusleiste und bleibt wie bisher.
const SHEET_EDGES = Platform.OS === 'android' ? (['top', 'bottom'] as const) : ([] as const);

// Filter und Sortierung der Suche als iOS-Sheet.
export function SearchFilterSheet({ visible, filters, distanceAvailable, resultCount, onChange, onReset, onClose }: Props) {
  const { stores, activeStoreIds } = useAppState();
  const activeStores = stores.filter((store) => activeStoreIds.includes(store.id));
  const selected = filters.storeIds ?? activeStoreIds;
  // Ohne Standort ist „Entfernung“ nicht im Angebot und „Empfohlen“ gewählt.
  const sort = effectiveSort(filters.sort, distanceAvailable);

  const toggleStore = (storeId: StoreId) => {
    const next = selected.includes(storeId) ? selected.filter((id) => id !== storeId) : [...selected, storeId];
    // Mindestens ein Markt; alle gewaehlt = kein Marktfilter.
    if (next.length === 0) return;
    onChange({ ...filters, storeIds: next.length === activeStoreIds.length ? undefined : next });
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <SafeAreaView edges={SHEET_EDGES} style={{ flex: 1, backgroundColor: Colors.background }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: Spacing.four }}>
          <Pressable onPress={onReset} accessibilityRole="button" style={{ minHeight: TOUCH, justifyContent: 'center' }}>
            <AppText weight="semibold" size={15} color={Colors.primary}>
              Zurücksetzen
            </AppText>
          </Pressable>
          <AppText weight="bold" size={17}>
            Filter & Sortierung
          </AppText>
          <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Schließen"
            style={{ minWidth: TOUCH, minHeight: TOUCH, alignItems: 'flex-end', justifyContent: 'center' }}>
            <Icon name={{ ios: 'xmark.circle.fill', android: 'cancel', web: 'cancel' }} size={26} color={Colors.textSecondary} />
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={{ padding: Spacing.four, gap: Spacing.five }}>
          <Group title="Sortieren nach">
            {searchSorts(distanceAvailable).map((option, index) => {
              const active = sort === option.key;
              return (
                <Pressable
                  key={option.key}
                  onPress={() => onChange({ ...filters, sort: option.key })}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: active }}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: Spacing.three,
                    padding: Inset.row,
                    minHeight: TOUCH,
                    borderTopWidth: index === 0 ? 0 : 1,
                    borderTopColor: Colors.border,
                  }}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <AppText weight="semibold" size={15}>
                      {option.label}
                    </AppText>
                    <AppText size={12} color={Colors.textSecondary}>
                      {option.hint}
                    </AppText>
                  </View>
                  {active ? <Icon name={{ ios: 'checkmark', android: 'check', web: 'check' }} size={17} color={Colors.primary} /> : null}
                </Pressable>
              );
            })}
          </Group>

          <Group title="Eigenschaften">
            <ToggleRow
              label="Nur Basics"
              subtitle="Produkttypen aller Marken, günstigster Preis je Menge"
              value={filters.onlyBasics}
              onValueChange={(value) => onChange({ ...filters, onlyBasics: value })}
            />
            <ToggleRow label="Nur Angebote" subtitle="Aktionspreis oder Streichpreis" value={filters.onlyDeals} onValueChange={(value) => onChange({ ...filters, onlyDeals: value })} />
            <ToggleRow
              label="Bio"
              subtitle="Bio-Siegel laut Produktdaten, sonst „Bio“ in Name oder Marke"
              value={filters.onlyBio}
              onValueChange={(value) => onChange({ ...filters, onlyBio: value })}
            />
            <ToggleRow
              label="Eigenmarke"
              subtitle="Nur Handelsmarken der Märkte laut Produktdaten"
              value={filters.onlyPrivateLabel}
              onValueChange={(value) => onChange({ ...filters, onlyPrivateLabel: value })}
            />
            <ToggleRow
              label={`Höchstens ${MAX_AGE_DAYS} Tage alt`}
              subtitle={`Nur Preise, die in den letzten ${MAX_AGE_DAYS} Tagen beobachtet wurden`}
              value={filters.onlyRecent}
              onValueChange={(value) => onChange({ ...filters, onlyRecent: value })}
              last
            />
          </Group>

          <View style={{ gap: Spacing.two }}>
            <AppText weight="bold" size={13} color={Colors.textSecondary} style={{ paddingHorizontal: Spacing.one, letterSpacing: 0.4 }}>
              MÄRKTE
            </AppText>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two }}>
              {activeStores.map((store) => {
                const active = selected.includes(store.id);
                return (
                  <Pressable
                    key={store.id}
                    onPress={() => toggleStore(store.id)}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: active }}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: Spacing.two,
                      paddingHorizontal: Inset.compact,
                      paddingVertical: Spacing.two,
                      borderRadius: Radius.medium,
                      borderWidth: active ? 2 : 1,
                      borderColor: active ? Colors.primary : Colors.border,
                    }}>
                    <StoreBadge storeId={store.id} size="large" />
                    <AppText weight="semibold" size={14}>
                      {store.name}
                    </AppText>
                  </Pressable>
                );
              })}
            </View>
            <AppText size={12} color={Colors.textSecondary} style={{ paddingHorizontal: Spacing.one }}>
              Welche Märkte aktiv sind, legst du unter Profil › Meine Märkte fest.
            </AppText>
          </View>
        </ScrollView>

        <View style={{ padding: Spacing.four, borderTopWidth: 1, borderTopColor: Colors.border }}>
          <PrimaryButton label={`${resultCount} Treffer anzeigen`} onPress={onClose} />
        </View>
      </SafeAreaView>
    </Modal>
  );
}
