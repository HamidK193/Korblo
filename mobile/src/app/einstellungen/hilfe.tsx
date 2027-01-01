import { useState } from 'react';
import { Alert, Linking, Pressable, View } from 'react-native';

import { Group, Page, Row } from '@/components/settings';
import { AppText, Icon } from '@/components/ui';
import { CONTACT_EMAIL } from '@/constants/app';
import { Colors, Inset, Spacing } from '@/constants/theme';
import { WEBSITE_LINKS } from '@/data/legal';
import { useLanguage } from '@/i18n/language';
import { openLink } from '@/lib/open-link';

const FAQ = ['prices', 'stores', 'comparison', 'plus', 'delete'] as const;

// Häufige Fragen zum Aufklappen und der Weg zu uns. Die Einführung steht im Profil unter „Hilfe“.
export default function HelpScreen() {
  const { t } = useLanguage();
  const [open, setOpen] = useState<(typeof FAQ)[number] | undefined>(FAQ[0]);
  const openMail = (url: string) => {
    void Linking.openURL(url).catch(() => Alert.alert(t('help.noMail'), t('help.writeUs', { email: CONTACT_EMAIL })));
  };

  return (
    <Page>
      <Group title={t('help.faq')}>
        {FAQ.map((item, index) => {
          const expanded = open === item;
          return (
            <Pressable
              key={item}
              onPress={() => setOpen(expanded ? undefined : item)}
              accessibilityRole="button"
              accessibilityState={{ expanded }}
              style={{ padding: Inset.card, gap: Spacing.two, borderTopWidth: index === 0 ? 0 : 1, borderTopColor: Colors.border }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.three }}>
                <AppText weight="semibold" size={15} style={{ flex: 1 }}>
                  {t(`help.${item}Question`)}
                </AppText>
                <Icon
                  name={expanded ? { ios: 'chevron.up', android: 'expand_less', web: 'expand_less' } : { ios: 'chevron.down', android: 'expand_more', web: 'expand_more' }}
                  size={13}
                  color={Colors.textSecondary}
                />
              </View>
              {expanded ? (
                <AppText size={14} color={Colors.textSecondary}>
                  {t(`help.${item}Answer`)}
                </AppText>
              ) : null}
            </Pressable>
          );
        })}
      </Group>

      <Group title={t('help.contact')}>
        <Row
          icon={{ ios: 'bubble.left.fill', android: 'chat', web: 'chat' }}
          tint={Colors.tintRed}
          label={t('help.feedback')}
          onPress={() => openMail(`mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(t('help.mailSubject'))}`)}
        />
        <Row
          icon={{ ios: 'envelope.fill', android: 'mail', web: 'mail' }}
          tint={Colors.tintTeal}
          label={t('help.email')}
          onPress={() => openMail(`mailto:${CONTACT_EMAIL}`)}
        />
        <Row
          icon={{ ios: 'questionmark.circle.fill', android: 'help', web: 'help' }}
          tint={Colors.tintTeal}
          label={t('help.website')}
          onPress={() => openLink(WEBSITE_LINKS.support)}
          last
        />
      </Group>
    </Page>
  );
}
