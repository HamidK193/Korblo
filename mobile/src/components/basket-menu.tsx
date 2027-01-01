import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useLanguage } from '@/i18n/language';

import { SheetHeader } from '@/components/sheet-header';
import { AppText, Icon, type IconName } from '@/components/ui';
import { Colors, Radius, Spacing, TOUCH } from '@/constants/theme';

export type BasketMenuItem = { label: string; icon: IconName; onPress: () => void; danger?: boolean };

// Menü „…“ im Korb (UX v3, docs/UX_V3_EINFACH.md „Korb“): alles, was nicht Ergebnis, Einkaufen oder Artikel ist,
// als Blatt von unten. Gruppen werden durch eine Linie getrennt. Tippen daneben oder „Zurück“ schließt es.
export function BasketMenu({ visible, onClose, groups }: {
  visible: boolean; onClose: () => void; groups: readonly (readonly BasketMenuItem[])[];
}) {
  const { t } = useLanguage();
  const bottom = useSafeAreaInsets().bottom;
  const shown = groups.filter((group) => group.length > 0);
  return (
    <Modal visible={visible} transparent animationType="slide" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      <View style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={t('basket.closeMenu')}
          style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.35)' }]} />
        <View style={{
          backgroundColor: Colors.background, borderTopLeftRadius: Radius.panel, borderTopRightRadius: Radius.panel,
          paddingHorizontal: Spacing.four, paddingBottom: bottom + Spacing.three,
        }}>
          <View style={{ alignSelf: 'center', width: 40, height: 4, borderRadius: 2, marginTop: Spacing.two, backgroundColor: Colors.checkRing }} />
          <SheetHeader title={t('tabs.basket')} onClose={onClose} />
          {shown.map((group, index) => (
            <View key={group[0].label} style={index > 0 ? { borderTopWidth: 1, borderTopColor: Colors.border, marginTop: Spacing.one, paddingTop: Spacing.one } : undefined}>
              {group.map((item) => (
                <Pressable
                  key={item.label}
                  accessibilityRole="button"
                  onPress={() => {
                    onClose();
                    item.onPress();
                  }}
                  style={({ pressed }) => ({
                    minHeight: TOUCH + 4, flexDirection: 'row', alignItems: 'center', gap: Spacing.three,
                    paddingHorizontal: Spacing.two, borderRadius: Radius.row, backgroundColor: pressed ? Colors.butterSoft : 'transparent',
                  })}>
                  <Icon name={item.icon} size={20} color={item.danger ? Colors.primary : Colors.text} />
                  <AppText weight="bold" size={16} color={item.danger ? Colors.primary : Colors.text}>{item.label}</AppText>
                </Pressable>
              ))}
            </View>
          ))}
        </View>
      </View>
    </Modal>
  );
}
