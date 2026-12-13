import { useState } from 'react';
import { Alert, Linking, Pressable, View } from 'react-native';

import { Group, Page, Row } from '@/components/settings';
import { AppText, Icon } from '@/components/ui';
import { CONTACT_EMAIL } from '@/constants/app';
import { Colors, Inset, Spacing } from '@/constants/theme';
import { WEBSITE_LINKS } from '@/data/legal';
import { openLink } from '@/lib/open-link';

const FAQ = [
  {
    question: 'Woher kommen die Preise?',
    answer:
      'Aus Händler-Prospekten, der offenen Datenbank Open Prices und Meldungen der Community. Jeder Preis zeigt, wann er beobachtet wurde. Alle Datenquellen und Lizenzen stehen unter Profil → Datenquellen.',
  },
  {
    question: 'Warum fehlt mein Markt?',
    answer:
      'Für manche Ketten liegen noch keine Preise vor. Unter Profil → Meine Märkte siehst du, welche Märkte im Vergleich sind. Weitere Ketten kommen mit neuen Datenquellen dazu.',
  },
  {
    question: 'Wie funktioniert der Marktvergleich?',
    answer:
      'Korblo addiert die beobachteten Preise deines Korbs pro Markt. Fehlende Artikel werden nicht eingerechnet, sondern angezeigt. Auf Wunsch rechnet Korblo aus, ob sich zwei Märkte lohnen.',
  },
  {
    question: 'Was kostet Korblo Plus?',
    answer: 'In der Testphase ist Plus mit Konto für alle frei. Danach kannst du Plus 14 Tage kostenlos testen.',
  },
  {
    question: 'Wie lösche ich meine Daten?',
    answer: 'Unter Profil → Rechtliches → Alle Daten löschen. Ohne Konto liegen deine Daten nur auf diesem Gerät.',
  },
];

// Ohne Mail-App passiert sonst nichts: dann die Adresse zeigen, damit man sie abschreiben kann.
function openMail(url: string) {
  Linking.openURL(url).catch(() => Alert.alert('Keine Mail-App gefunden', `Schreib uns an ${CONTACT_EMAIL}.`));
}

// Häufige Fragen zum Aufklappen und der Weg zu uns. Die Einführung steht im Profil unter „Hilfe“.
export default function HelpScreen() {
  const [open, setOpen] = useState<string | undefined>(FAQ[0].question);

  return (
    <Page>
      <Group title="Häufige Fragen">
        {FAQ.map((item, index) => {
          const expanded = open === item.question;
          return (
            <Pressable
              key={item.question}
              onPress={() => setOpen(expanded ? undefined : item.question)}
              accessibilityRole="button"
              accessibilityState={{ expanded }}
              style={{ padding: Inset.card, gap: Spacing.two, borderTopWidth: index === 0 ? 0 : 1, borderTopColor: Colors.border }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.three }}>
                <AppText weight="semibold" size={15} style={{ flex: 1 }}>
                  {item.question}
                </AppText>
                <Icon
                  name={expanded ? { ios: 'chevron.up', android: 'expand_less', web: 'expand_less' } : { ios: 'chevron.down', android: 'expand_more', web: 'expand_more' }}
                  size={13}
                  color={Colors.textSecondary}
                />
              </View>
              {expanded ? (
                <AppText size={14} color={Colors.textSecondary}>
                  {item.answer}
                </AppText>
              ) : null}
            </Pressable>
          );
        })}
      </Group>

      <Group title="Kontakt">
        <Row
          icon={{ ios: 'bubble.left.fill', android: 'chat', web: 'chat' }}
          tint={Colors.tintRed}
          label="Feedback senden"
          onPress={() => openMail(`mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent('Feedback zu Korblo')}`)}
        />
        <Row
          icon={{ ios: 'envelope.fill', android: 'mail', web: 'mail' }}
          tint={Colors.tintTeal}
          label="Support per E-Mail"
          onPress={() => openMail(`mailto:${CONTACT_EMAIL}`)}
        />
        <Row
          icon={{ ios: 'questionmark.circle.fill', android: 'help', web: 'help' }}
          tint={Colors.tintTeal}
          label="Hilfe auf korblo.de"
          onPress={() => openLink(WEBSITE_LINKS.support)}
          last
        />
      </Group>
    </Page>
  );
}
