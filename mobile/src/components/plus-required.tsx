import { router } from 'expo-router';
import { View } from 'react-native';

import { useLanguage } from '@/i18n/language';

import { SecondaryButton } from '@/components/settings';
import { AppText } from '@/components/ui';
import { Colors, Inset, Radius, Spacing } from '@/constants/theme';

// Hinweis an einer Plus-Grenze (Preisalarme, Gruppen, Listen) mit dem Weg zur Plus-Seite.
export function PlusRequiredNote({ text }: { text: string }) {
  const { t } = useLanguage();
  return (
    <View accessibilityLiveRegion="polite" style={{ backgroundColor: Colors.primarySoft, borderRadius: Radius.large, padding: Inset.card, gap: Spacing.three }}>
      <AppText weight="bold" size={14} color={Colors.primaryDark}>
        {text}
      </AppText>
      <SecondaryButton label={t('plus.view')} onPress={() => router.push('/plus')} />
    </View>
  );
}
