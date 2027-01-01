import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { ContentTitle, Icon } from '@/components/ui';
import { useLanguage } from '@/i18n/language';
import { Colors, Spacing, TOUCH } from '@/constants/theme';

// Kopf jedes Blatts: Titel in Fredoka 22 und rechts „Schließen“ (X, 48 dp). Gleich in allen Blättern, auch im
// Filter-Blatt; den Greifer zeichnet das System bzw. das Filter-Blatt selbst (Durchgang 13.12.2026: vorher 22 oder 24, mal mit X, mal ohne,
// mal mit Emoji im Titel). Das X ragt 8 dp in den Seitenabstand, damit das Symbol bündig zum Inhalt steht.
export function SheetHeader({ title, onClose = () => router.back() }: { title: string; onClose?: () => void }) {
  const { t } = useLanguage();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.two }}>
      <ContentTitle kind="sheetTitle" style={{ flex: 1 }}>{title}</ContentTitle>
      <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={t('common.close')}
        style={({ pressed }) => ({
          width: TOUCH, height: TOUCH, alignItems: 'center', justifyContent: 'center',
          marginRight: -Spacing.two, opacity: pressed ? 0.65 : 1,
        })}>
        <Icon name={{ ios: 'xmark', android: 'close', web: 'close' }} size={22} color={Colors.textSecondary} />
      </Pressable>
    </View>
  );
}
