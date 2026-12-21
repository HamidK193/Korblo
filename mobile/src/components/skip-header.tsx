import { Pressable, View } from 'react-native';

import { useLanguage } from '@/i18n/language';

import { AppText, Kicker } from '@/components/ui';
import { Colors, PAGE, Spacing, TOUCH } from '@/constants/theme';

// Gemeinsame Kopfzeile für Einstieg und Einführung: links optional ein Kicker, rechts „Überspringen“ in gleicher
// Schrift und Lage (Durchgang 13.12.2026; vorher halbfett mit 24 dp Rand bzw. fett mit 20 dp Rand).
export function SkipHeader({ title, onSkip, hint }: { title?: string; onSkip: () => void; hint?: string }) {
  const { t } = useLanguage();
  return (
    <View style={{ minHeight: TOUCH, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: PAGE, paddingTop: Spacing.two }}>
      {title ? <Kicker>{title}</Kicker> : <View />}
      <Pressable onPress={onSkip} accessibilityRole="button" accessibilityHint={hint}
        style={{ minHeight: TOUCH, justifyContent: 'center', paddingHorizontal: Spacing.two, marginRight: -Spacing.two }}>
        <AppText weight="bold" size={15} color={Colors.textSecondary}>{t('intro.skip')}</AppText>
      </Pressable>
    </View>
  );
}
