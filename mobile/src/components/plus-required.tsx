import { router } from 'expo-router';
import { View } from 'react-native';

import { SecondaryButton } from '@/components/settings';
import { AppText } from '@/components/ui';
import { Colors, Inset, Radius, Spacing } from '@/constants/theme';

// Hinweis an einer Plus-Grenze (Preisalarme, Gruppen, Listen) mit dem Weg zur Plus-Seite.
export function PlusRequiredNote({ text }: { text: string }) {
  return (
    <View accessibilityLiveRegion="polite" style={{ backgroundColor: Colors.primarySoft, borderRadius: Radius.large, padding: Inset.card, gap: Spacing.three }}>
      <AppText weight="bold" size={14} color={Colors.primaryDark}>
        {text}
      </AppText>
      <SecondaryButton label="Korblo Plus ansehen" onPress={() => router.push('/plus')} />
    </View>
  );
}
