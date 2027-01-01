import { useContext, useEffect } from 'react';
import { AppState, Pressable, View } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

import { AppText } from '@/components/ui';
import { Colors, PAGE, Radius, Spacing, TOUCH } from '@/constants/theme';
import { useLanguage } from '@/i18n/language';
import { commitUndo, undoNow, useUndoOffer } from '@/lib/undo';

// Leiste „Preisalarm gelöscht · Rückgängig“ unten über allen Seiten, über der Tab-Leiste bzw. dem festen
// Fuß der Produktseite. Geht die App in den Hintergrund, gilt das Löschen sofort.
export function UndoToast() {
  const { t } = useLanguage();
  const offer = useUndoOffer();
  // Ohne SafeAreaProvider (Tests einzelner Seiten) ohne Abstand.
  const bottom = useContext(SafeAreaInsetsContext)?.bottom ?? 0;

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (next) => {
      if (next !== 'active') commitUndo();
    });
    return () => subscription.remove();
  }, []);

  if (!offer) return null;
  return (
    <View
      pointerEvents="box-none"
      style={{ position: 'absolute', left: PAGE, right: PAGE, bottom: bottom + 96 }}>
      <View
        accessibilityLiveRegion="polite"
        style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.two, paddingLeft: Spacing.four, paddingRight: 6, borderRadius: Radius.pill, backgroundColor: Colors.inverse }}>
        <AppText weight="bold" size={14} color={Colors.onInverse} style={{ flex: 1 }} numberOfLines={2}>
          {offer.text}
        </AppText>
        <Pressable
          onPress={undoNow}
          accessibilityRole="button"
          accessibilityLabel={t('common.undoAction', { action: offer.text })}
          style={({ pressed }) => ({ minHeight: TOUCH, justifyContent: 'center', paddingHorizontal: Spacing.three, borderRadius: Radius.pill, backgroundColor: pressed ? Colors.actionPressed : 'transparent' })}>
          <AppText weight="extrabold" size={14} color={Colors.butter}>{t('common.undo')}</AppText>
        </Pressable>
      </View>
    </View>
  );
}
