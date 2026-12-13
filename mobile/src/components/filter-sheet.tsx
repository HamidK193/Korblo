import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Group, PrimaryButton, ToggleRow } from '@/components/settings';
import { AppText, DisplayText, Icon, StoreBadge, type IconName } from '@/components/ui';
import { Colors, Inset, Radius, Spacing, TOUCH } from '@/constants/theme';
import type { StoreId } from '@/data/stores';
import type { SortOption } from '@/lib/search-filters';
import { useAppState } from '@/state/app-state';

export type FilterProperty = { key: string; label: string; hint?: string; value: boolean; onChange: (value: boolean) => void };
export type CategoryOption = { id: string; label: string; count?: number };

type Props<S extends string> = {
  visible: boolean;
  onClose: () => void;
  // Überschrift, Standard „Filter“ (die Märkte-Pille der Angebote öffnet „Märkte“).
  title?: string;
  // „33 Treffer“ → Knopf „33 Treffer zeigen“.
  resultLabel: string;
  // „Zurücksetzen“ ist nur aktiv, wenn etwas gesetzt ist.
  canReset: boolean;
  onReset: () => void;
  // Abschnitte: nur die übergebenen erscheinen, in dieser Reihenfolge.
  markets?: { value: readonly StoreId[] | undefined; onChange: (storeIds: StoreId[] | undefined) => void };
  sort?: { options: readonly SortOption<S>[]; value: S; onChange: (sort: S) => void };
  category?: { options: readonly CategoryOption[]; value: string | undefined; onChange: (id: string | undefined) => void };
  properties?: readonly FilterProperty[];
};

const CHECK: IconName = { ios: 'checkmark', android: 'check', web: 'check' };

// Filter als Blatt unten (höchstens 85 % hoch), gleiche Namen und Regeln wie im Web und auf dem iPhone
// (docs/SUCHE.md, „Filter, Sortierung und Umkreis“). Tippen daneben oder „Zurück“ schließt es.
export function FilterSheet<S extends string>({ visible, onClose, title = 'Filter', resultLabel, canReset, onReset, markets, sort, category, properties }: Props<S>) {
  const bottom = useSafeAreaInsets().bottom;
  return (
    <Modal visible={visible} transparent animationType="slide" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      <View style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={`${title} schließen`}
          style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.35)' }]} />
        <View style={{
          maxHeight: '85%', backgroundColor: Colors.background, borderTopLeftRadius: Radius.panel, borderTopRightRadius: Radius.panel,
          paddingBottom: bottom,
        }}>
          <View style={{ alignSelf: 'center', width: 40, height: 4, borderRadius: 2, marginTop: Spacing.two, backgroundColor: Colors.checkRing }} />
          <View style={{ flexDirection: 'row', alignItems: 'center', paddingLeft: Spacing.four, paddingRight: Spacing.two }}>
            <DisplayText size={22} accessibilityRole="header" style={{ flex: 1 }}>{title}</DisplayText>
            <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Schließen"
              style={{ width: TOUCH, height: TOUCH, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name={{ ios: 'xmark', android: 'close', web: 'close' }} size={22} color={Colors.textSecondary} />
            </Pressable>
          </View>

          <ScrollView style={{ flexGrow: 0, flexShrink: 1 }} contentContainerStyle={{ paddingHorizontal: Spacing.four, paddingBottom: Spacing.four, gap: Spacing.five }}>
            {markets ? <MarketsSection {...markets} /> : null}
            {sort ? (
              <Group title="Sortierung">
                {sort.options.map((option, index) => (
                  <OptionRow key={option.key} label={option.label} hint={option.hint} checked={sort.value === option.key}
                    first={index === 0} onPress={() => sort.onChange(option.key)} />
                ))}
              </Group>
            ) : null}
            {category ? <CategorySection {...category} /> : null}
            {properties?.length ? (
              <Group title="Eigenschaften">
                {properties.map((property, index) => (
                  <ToggleRow key={property.key} label={property.label} subtitle={property.hint} value={property.value}
                    onValueChange={property.onChange} last={index === properties.length - 1} />
                ))}
              </Group>
            ) : null}
          </ScrollView>

          <View style={{ paddingHorizontal: Spacing.four, paddingTop: Spacing.three, borderTopWidth: 1, borderTopColor: Colors.border }}>
            <PrimaryButton label={`${resultLabel} zeigen`} onPress={onClose} />
            <Pressable onPress={onReset} disabled={!canReset} accessibilityRole="button" accessibilityState={{ disabled: !canReset }}
              style={{ minHeight: TOUCH, alignItems: 'center', justifyContent: 'center' }}>
              <AppText weight="bold" size={14} color={canReset ? Colors.primary : Colors.textSecondary}>Zurücksetzen</AppText>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

// Einzeilige Auswahl (radio) mit Haken rechts; den Hinweis bekommt nur „Grundpreis“.
function OptionRow({ label, hint, checked, first, onPress }: { label: string; hint?: string; checked: boolean; first: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="radio" accessibilityState={{ checked }}
      style={({ pressed }) => ({
        flexDirection: 'row', alignItems: 'center', gap: Spacing.three, paddingHorizontal: Inset.card, paddingVertical: Spacing.two,
        minHeight: TOUCH, borderTopWidth: first ? 0 : 1, borderTopColor: Colors.border, backgroundColor: pressed ? Colors.tile : Colors.card,
      })}>
      <View style={{ flex: 1 }}>
        <AppText weight={checked ? 'bold' : 'semibold'} size={15}>{label}</AppText>
        {hint ? <AppText size={12} color={Colors.textSecondary} numberOfLines={1}>{hint}</AppText> : null}
      </View>
      {checked ? <Icon name={CHECK} size={18} color={Colors.primary} /> : null}
    </Pressable>
  );
}

// Märkte: Schalter „Alle Märkte“; ausgeschaltet zwei Spalten mit Häkchen. Mindestens ein Markt bleibt gewählt,
// alle gewählt heißt wieder „Alle Märkte“ (undefined).
function MarketsSection({ value, onChange }: { value: readonly StoreId[] | undefined; onChange: (storeIds: StoreId[] | undefined) => void }) {
  const { stores, activeStoreIds } = useAppState();
  const active = stores.filter((store) => activeStoreIds.includes(store.id));
  const [custom, setCustom] = useState(Boolean(value?.length));
  const selected = value?.length ? value : activeStoreIds;
  const toggle = (storeId: StoreId) => {
    const next = selected.includes(storeId) ? selected.filter((id) => id !== storeId) : [...selected, storeId];
    if (!next.length) return;
    onChange(next.length >= activeStoreIds.length ? undefined : next);
  };
  return (
    <Group title="Märkte">
      <ToggleRow label="Alle Märkte" value={!custom} last={!custom}
        onValueChange={(all) => {
          setCustom(!all);
          if (all) onChange(undefined);
        }} />
      {custom ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', padding: Spacing.two }}>
          {active.map((store) => {
            const checked = selected.includes(store.id);
            return (
              <Pressable key={store.id} onPress={() => toggle(store.id)} accessibilityRole="checkbox" accessibilityState={{ checked }}
                accessibilityLabel={store.name}
                style={({ pressed }) => ({
                  width: '50%', minHeight: TOUCH, flexDirection: 'row', alignItems: 'center', gap: Spacing.two,
                  paddingHorizontal: Spacing.two, borderRadius: Radius.medium, backgroundColor: pressed ? Colors.tile : 'transparent',
                })}>
                <Icon name={checked
                  ? { ios: 'checkmark.square.fill', android: 'check_box', web: 'check_box' }
                  : { ios: 'square', android: 'check_box_outline_blank', web: 'check_box_outline_blank' }}
                size={22} color={checked ? Colors.primary : Colors.textSecondary} />
                <StoreBadge storeId={store.id} />
                <AppText weight="semibold" size={14} numberOfLines={1} style={{ flexShrink: 1 }}>{store.name}</AppText>
              </Pressable>
            );
          })}
        </View>
      ) : null}
    </Group>
  );
}

// Kategorie: eine Zeile „Kategorie: Alle ›“, die beim Tippen die Gänge aufklappt.
function CategorySection({ options, value, onChange }: { options: readonly CategoryOption[]; value: string | undefined; onChange: (id: string | undefined) => void }) {
  const [open, setOpen] = useState(false);
  const current = options.find((option) => option.id === value)?.label ?? 'Alle';
  const choose = (id: string | undefined) => {
    onChange(id);
    setOpen(false);
  };
  return (
    <Group title="Kategorie">
      <Pressable onPress={() => setOpen(!open)} accessibilityRole="button" accessibilityState={{ expanded: open }}
        style={({ pressed }) => ({
          flexDirection: 'row', alignItems: 'center', gap: Spacing.two, paddingHorizontal: Inset.card, minHeight: TOUCH + 4,
          backgroundColor: pressed ? Colors.tile : Colors.card,
        })}>
        <AppText weight="semibold" size={15} style={{ flex: 1 }}>{`Kategorie: ${current}`}</AppText>
        <Icon name={open
          ? { ios: 'chevron.up', android: 'expand_less', web: 'expand_less' }
          : { ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }} size={16} color={Colors.chevron} />
      </Pressable>
      {open ? [{ id: undefined, label: 'Alle' }, ...options].map((option) => (
        <OptionRow key={option.id ?? 'alle'} label={'count' in option && option.count !== undefined ? `${option.label} · ${option.count}` : option.label}
          checked={value === option.id} first={false} onPress={() => choose(option.id)} />
      )) : null}
    </Group>
  );
}
