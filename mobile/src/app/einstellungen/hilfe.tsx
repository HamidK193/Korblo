import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Linking, Pressable, View } from 'react-native';

import { Group, Page, PrimaryButton, Row } from '@/components/settings';
import { AppText, AppTextInput, Icon } from '@/components/ui';
import { CONTACT_EMAIL } from '@/constants/app';
import { Colors, Inset, Radius, Spacing, TOUCH } from '@/constants/theme';
import { WEBSITE_LINKS } from '@/data/legal';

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
      'Korblo addiert die beobachteten Preise deiner Liste pro Markt. Fehlende Artikel werden nicht eingerechnet, sondern angezeigt. Auf Wunsch rechnet Korblo aus, ob sich zwei Märkte lohnen.',
  },
  {
    question: 'Was kostet Korblo Plus?',
    answer:
      'Preisvergleich, Liste und Preise melden bleiben kostenlos, ebenso eine Gruppe mit 2 Personen und einer gemeinsamen Liste. Plus kostet 12,99 € im Jahr oder 1,99 € im Monat (14 Tage kostenlos testen) und gilt für die ganze Gruppe: werbefrei, bis zu 6 Personen und 3 Gruppen, unbegrenzt viele gemeinsame Listen und Preisalarme, 12 Monate Preisverlauf. Plus ist bald verfügbar.',
  },
  {
    question: 'Wie lösche ich meine Daten?',
    answer: 'Unter Profil → Datenschutz & Werbung → Alle Daten löschen. Ohne Konto liegen deine Daten nur auf diesem Gerät.',
  },
];

// Ohne Mail-App passiert sonst nichts: dann die Adresse zeigen, damit man sie abschreiben kann.
function openMail(url: string) {
  Linking.openURL(url).catch(() => Alert.alert('Keine Mail-App gefunden', `Schreib uns an ${CONTACT_EMAIL}.`));
}

export default function HelpScreen() {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState<string | undefined>(FAQ[0].question);
  const [stars, setStars] = useState(0);
  const [feedback, setFeedback] = useState('');

  const needle = query.trim().toLowerCase();
  const visible = FAQ.filter((item) => !needle || `${item.question} ${item.answer}`.toLowerCase().includes(needle));

  const sendFeedback = () => {
    const body = `Bewertung: ${stars} von 5\n\n${feedback}`;
    openMail(`mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent('Feedback zu Korblo')}&body=${encodeURIComponent(body)}`);
  };

  return (
    <Page>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.two, borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.medium, paddingHorizontal: Inset.card, height: 48 }}>
        <Icon name={{ ios: 'magnifyingglass', android: 'search', web: 'search' }} size={16} color={Colors.textSecondary} />
        <AppTextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Frage suchen"
          placeholderTextColor={Colors.textSecondary}
          style={{ flex: 1, fontSize: 16, color: Colors.text }}
        />
      </View>

      <Group>
        <Row
          icon={{ ios: 'sparkles', android: 'auto_awesome', web: 'auto_awesome' }}
          tint={Colors.tintRed}
          label="Einführung ansehen"
          subtitle="Liste, Märkte, Teilen und Preise kurz erklärt"
          onPress={() => router.push('/einfuehrung')}
          last
        />
      </Group>

      <Group title="Häufige Fragen">
        {visible.length === 0 ? (
          <View style={{ padding: Inset.card }}>
            <AppText size={14} color={Colors.textSecondary}>
              Keine passende Frage gefunden. Schreib uns gerne.
            </AppText>
          </View>
        ) : null}
        {visible.map((item, index) => {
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

      <Group title="Feedback geben">
        <View style={{ padding: Inset.card, gap: Spacing.three }}>
          <AppText weight="semibold" size={15}>
            Wie zufrieden bist du mit Korblo?
          </AppText>
          <View accessibilityRole="radiogroup" accessibilityLabel="Bewertung" style={{ flexDirection: 'row', gap: Spacing.one }}>
            {[1, 2, 3, 4, 5].map((value) => (
              <Pressable key={value} onPress={() => setStars(value)}
                accessibilityRole="radio"
                accessibilityState={{ checked: value === stars }}
                accessibilityLabel={value === 1 ? '1 Stern' : `${value} Sterne`}
                style={{ minWidth: TOUCH, minHeight: TOUCH, alignItems: 'center', justifyContent: 'center' }}>
                <Icon
                  name={value <= stars ? { ios: 'star.fill', android: 'star', web: 'star' } : { ios: 'star', android: 'star_border', web: 'star_border' }}
                  size={28}
                  color={Colors.primary}
                />
              </Pressable>
            ))}
          </View>
          <AppTextInput
            value={feedback}
            onChangeText={setFeedback}
            placeholder="Was können wir verbessern? Welcher Markt fehlt dir?"
            placeholderTextColor={Colors.textSecondary}
            multiline
            style={{ minHeight: 96, borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.medium, padding: Inset.compact, fontSize: 15, color: Colors.text, textAlignVertical: 'top' }}
          />
          <PrimaryButton label="Feedback senden" disabled={stars === 0 && !feedback.trim()} onPress={sendFeedback} />
        </View>
      </Group>

      <Group>
        <Row
          icon={{ ios: 'envelope.fill', android: 'mail', web: 'mail' }}
          tint={Colors.tintTeal}
          label="Support per E-Mail"
          onPress={() => openMail(`mailto:${CONTACT_EMAIL}`)}
        />
        <Row
          icon={{ ios: 'questionmark.circle.fill', android: 'help', web: 'help' }}
          tint={Colors.tintTeal}
          label="Hilfe und Kontakt auf korblo.de"
          onPress={() => void Linking.openURL(WEBSITE_LINKS.support)}
          last
        />
      </Group>
    </Page>
  );
}
