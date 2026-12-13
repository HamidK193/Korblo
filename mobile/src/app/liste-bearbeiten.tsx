import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, View } from 'react-native';

import { PrimaryButton } from '@/components/settings';
import { SheetScroll } from '@/components/sheet';
import { SheetHeader } from '@/components/sheet-header';
import { AppText, AppTextInput } from '@/components/ui';
import { Colors, Inset, Radius, Spacing, TOUCH } from '@/constants/theme';
import { listRoute } from '@/lib/cloud-lists';
import { useAppState } from '@/state/app-state';
import { useFamily } from '@/state/family-state';

const EMOJIS = ['🛒', '🎉', '🏠', '🥗', '🍝', '🧺', '👶', '🐶'];
// Vorlesetexte der Symbole für TalkBack/VoiceOver.
const EMOJI_LABELS: Record<string, string> = {
  '🛒': 'Einkaufswagen', '🎉': 'Party', '🏠': 'Haus', '🥗': 'Salat', '🍝': 'Nudeln', '🧺': 'Korb', '👶': 'Baby', '🐶': 'Hund',
};
const NAME_SUGGESTIONS = ['Wocheneinkauf', 'Party', 'WG', 'Grillen', 'Vorrat'];

// Neue Liste anlegen (ohne id) oder bestehende umbenennen bzw. loeschen.
export default function EditListScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { lists, createList, updateList, deleteList } = useAppState();
  const { personalHouseholdId } = useFamily();
  const existing = lists.find((list) => list.id === id);
  const [name, setName] = useState(existing?.name ?? '');
  const [emoji, setEmoji] = useState(existing?.emoji ?? EMOJIS[0]);
  const clean = name.trim();

  const save = () => {
    if (existing) {
      updateList(existing.id, { name: clean, emoji });
    } else {
      createList(clean, emoji);
    }
    router.back();
  };

  const confirmDelete = () => {
    if (!existing) return;
    const route = listRoute(existing, personalHouseholdId);
    const text = route === 'personal'
      ? 'Der Korb und seine Artikel werden auch aus deinem Konto gelöscht, also in der App und auf der Website.'
      : route === 'group'
        ? 'Der Korb wird von diesem Gerät entfernt. In der Gruppe bleibt er bestehen.'
        : 'Der Korb und seine Artikel werden von diesem Gerät entfernt.';
    Alert.alert(`„${existing.name}“ löschen?`, text, [
      { text: 'Abbrechen', style: 'cancel' },
      {
        text: 'Löschen',
        style: 'destructive',
        onPress: () => {
          deleteList(existing.id);
          router.back();
        },
      },
    ]);
  };

  return (
    <SheetScroll contentContainerStyle={{ padding: Spacing.four, gap: Spacing.four, paddingBottom: Spacing.six }} keyboardShouldPersistTaps="handled">
      <SheetHeader title={existing ? 'Korb bearbeiten' : 'Neuer Korb'} />

      <AppTextInput
        accessibilityLabel="Name des Korbs"
        value={name}
        onChangeText={setName}
        placeholder="Name des Korbs"
        placeholderTextColor={Colors.textSecondary}
        autoFocus={!existing}
        maxLength={40}
        style={{
          borderWidth: 1,
          borderColor: Colors.border,
          borderRadius: Radius.medium,
          padding: Inset.compact,
          fontSize: 17,
          fontWeight: '600',
          color: Colors.text,
          backgroundColor: Colors.card,
        }}
      />

      {existing ? null : (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two }}>
          {NAME_SUGGESTIONS.map((suggestion) => (
            <Pressable
              key={suggestion}
              accessibilityRole="button"
              accessibilityLabel={`Name ${suggestion} übernehmen`}
              onPress={() => setName(suggestion)}
              style={{ minHeight: TOUCH, justifyContent: 'center', backgroundColor: Colors.tile, borderRadius: Radius.pill, paddingHorizontal: Inset.chipH, paddingVertical: Inset.chipV }}>
              <AppText weight="semibold" size={13}>
                {suggestion}
              </AppText>
            </Pressable>
          ))}
        </View>
      )}

      <View style={{ gap: Spacing.two }}>
        <AppText weight="bold" size={13} color={Colors.textSecondary}>
          SYMBOL
        </AppText>
        <View accessibilityRole="radiogroup" accessibilityLabel="Symbol" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two }}>
          {EMOJIS.map((item) => (
            <Pressable
              key={item}
              onPress={() => setEmoji(item)}
              accessibilityRole="radio"
              accessibilityLabel={`Symbol ${EMOJI_LABELS[item] ?? item}`}
              accessibilityState={{ checked: item === emoji }}
              style={{
                width: Math.max(48, TOUCH),
                height: Math.max(48, TOUCH),
                borderRadius: Radius.medium,
                alignItems: 'center',
                justifyContent: 'center',
                borderWidth: 2,
                borderColor: item === emoji ? Colors.primary : Colors.border,
                backgroundColor: item === emoji ? Colors.primarySoft : Colors.card,
              }}>
              <AppText size={24}>{item}</AppText>
            </Pressable>
          ))}
        </View>
      </View>

      <PrimaryButton label={existing ? 'Speichern' : 'Korb anlegen'} onPress={save} disabled={clean.length === 0} />

      {existing && lists.length > 1 ? (
        <Pressable onPress={confirmDelete} accessibilityRole="button" style={{ alignItems: 'center', justifyContent: 'center', minHeight: TOUCH, paddingVertical: Inset.compact }}>
          <AppText weight="bold" size={14} color={Colors.danger}>
            Korb löschen
          </AppText>
        </Pressable>
      ) : null}
    </SheetScroll>
  );
}
