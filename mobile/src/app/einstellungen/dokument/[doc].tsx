import { Stack, useLocalSearchParams } from 'expo-router';
import { Linking, Pressable } from 'react-native';

import { Page } from '@/components/settings';
import { AppText } from '@/components/ui';
import { Colors, TOUCH } from '@/constants/theme';
import { getLegalDocument } from '@/data/legal';

export default function LegalDocumentScreen() {
  const { doc } = useLocalSearchParams<{ doc: string }>();
  const document = getLegalDocument(doc);
  const link = document?.link;

  return (
    <Page>
      <Stack.Screen options={{ title: document?.title ?? 'Rechtliches' }} />
      {document ? (
        document.body.map((paragraph) => (
          <AppText key={paragraph} size={15} style={{ lineHeight: 22 }}>
            {paragraph}
          </AppText>
        ))
      ) : (
        <AppText color={Colors.textSecondary}>Dokument nicht gefunden.</AppText>
      )}
      {link ? (
        <Pressable
          accessibilityRole="link"
          accessibilityHint="Öffnet die Seite im Browser"
          onPress={() => void Linking.openURL(link.url)}
          style={{ minHeight: TOUCH, justifyContent: 'center', alignSelf: 'flex-start' }}>
          <AppText weight="bold" size={15} color={Colors.primary}>
            {link.label}
          </AppText>
        </Pressable>
      ) : null}
    </Page>
  );
}
