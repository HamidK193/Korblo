import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { SheetScroll } from '@/components/sheet';
import { AppText, Icon } from '@/components/ui';
import { Colors, Inset, Radius, Spacing, TOUCH } from '@/constants/theme';
import { useAppState } from '@/state/app-state';
import { useFamily } from '@/state/family-state';

// Meine Listen: zwischen Einkaufslisten wechseln, neue anlegen, bearbeiten, teilen.
export default function ListsScreen() {
  const { lists, activeListId, setActiveList } = useAppState();
  const { session } = useFamily();

  return (
    <SheetScroll contentContainerStyle={{ padding: Spacing.four, gap: Spacing.three, paddingBottom: Spacing.six }}>
      <AppText weight="extrabold" size={22}>
        Meine Körbe
      </AppText>
      <AppText size={13} color={Colors.textSecondary}>
        Der Tab „Korb“ zeigt immer den ausgewählten Korb.{' '}
        {session
          ? 'Deine Körbe liegen in deinem Konto und sind in der App und auf der Website gleich.'
          : 'Körbe bleiben auf diesem Gerät gespeichert. Mit einem Konto siehst du sie auch auf der Website.'}
      </AppText>

      {lists.map((list) => {
        const active = list.id === activeListId;
        // Verschiedene Artikel wie auf Start und am Tab, nicht die Summe der Mengen.
        const count = list.lines.length;
        return (
          <View
            key={list.id}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: Spacing.three,
              padding: Inset.row,
              borderRadius: Radius.large,
              borderWidth: 1.5,
              borderColor: active ? Colors.primary : Colors.border,
              backgroundColor: active ? Colors.primarySoft : Colors.card,
            }}>
            <Pressable
              onPress={() => {
                setActiveList(list.id);
                router.back();
              }}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: Spacing.three }}>
              <AppText size={28}>{list.emoji}</AppText>
              <View style={{ flex: 1 }}>
                <AppText weight="bold" size={16} numberOfLines={1}>
                  {list.name}
                </AppText>
                <AppText size={12} color={Colors.textSecondary}>
                  {count === 1 ? '1 Artikel' : `${count} Artikel`}
                  {active ? ' · ausgewählt' : ''}
                </AppText>
              </View>
            </Pressable>
            <Pressable
              onPress={() => router.push({ pathname: '/liste-teilen/[id]', params: { id: list.id } })}
              accessibilityRole="button"
              accessibilityLabel={`${list.name} teilen`}
              style={{ minWidth: TOUCH, minHeight: TOUCH, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name={{ ios: 'square.and.arrow.up', android: 'share', web: 'share' }} size={20} color={Colors.primary} />
            </Pressable>
            <Pressable
              onPress={() => router.push({ pathname: '/liste-bearbeiten', params: { id: list.id } })}
              accessibilityRole="button"
              accessibilityLabel={`${list.name} bearbeiten`}
              style={{ minWidth: TOUCH, minHeight: TOUCH, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name={{ ios: 'pencil', android: 'edit', web: 'edit' }} size={20} color={Colors.textSecondary} />
            </Pressable>
          </View>
        );
      })}

      <Pressable
        onPress={() => router.push('/liste-bearbeiten')}
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: Spacing.two,
          borderRadius: Radius.pill,
          borderWidth: 1.5,
          borderStyle: 'dashed',
          borderColor: Colors.primary,
          paddingVertical: Inset.buttonV,
          backgroundColor: pressed ? Colors.primarySoft : Colors.card,
        })}>
        <Icon name={{ ios: 'plus', android: 'add', web: 'add' }} size={16} color={Colors.primary} />
        <AppText weight="bold" size={15} color={Colors.primary}>
          Neuer Korb
        </AppText>
      </Pressable>
    </SheetScroll>
  );
}
