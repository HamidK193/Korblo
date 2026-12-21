import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { PlusPurchase } from '@/components/plus-purchase';
import { Page } from '@/components/settings';
import { AppText, Icon, IconBadge, type IconName } from '@/components/ui';
import { ADS_ENABLED, PLUS_OPEN_PHASE } from '@/constants/app';
import { Colors, Inset, Radius, Spacing, type ColorName } from '@/constants/theme';
import { PLUS_CARD, plusCardText, plusUntilText } from '@/lib/plus';
import { useFamily } from '@/state/family-state';
import { usePlus } from '@/state/plus-state';

// „Werbefrei“ nur, solange es überhaupt Anzeigen gibt (ADS_ENABLED); sonst wäre es ein leeres Versprechen.
const BENEFITS: { label: string; text: string; icon: IconName; tint: ColorName }[] = [
  ...(ADS_ENABLED ? [{ label: 'Werbefrei', text: 'Keine Anzeigen in der App', icon: { ios: 'nosign', android: 'block', web: 'block' }, tint: 'tintOrange' } as const] : []),
  { label: 'Unbegrenzte Alarme', text: 'Statt 3 kostenlosen', icon: { ios: 'bell.fill', android: 'notifications', web: 'notifications' }, tint: 'tintRed' },
  { label: 'Familie bis 6', text: 'Alle Körbe live geteilt', icon: { ios: 'person.3.fill', android: 'groups', web: 'groups' }, tint: 'tintBlue' },
  { label: '12 Monate Verlauf', text: 'Statt 8 Wochen', icon: { ios: 'chart.xyaxis.line', android: 'show_chart', web: 'show_chart' }, tint: 'tintGreen' },
];

// Grenzen nach docs/MONETARISIERUNG.md (Betreiberentscheidung 08.12.2026).
const COMPARISON: [string, string, string][] = [
  ['Preisvergleich & Korb', '✓', '✓'],
  ['Korb als Kopie senden', '✓', '✓'],
  ['Personen pro Gruppe', '2', 'bis 6'],
  ['Gruppen (Familie, WG)', '1', 'bis 3'],
  ['Live geteilte Körbe', '1', 'unbegrenzt'],
  ['Wer kauft gerade was', '–', '✓'],
  ['Preisalarme', '3', 'unbegrenzt'],
  ['Preisverlauf', '8 Wochen', '12 Monate'],
  ['Aufteilen auf Märkte', '2', '3'],
  ['Ersparnis-Statistik', 'Monat', 'ausführlich'],
  ...(ADS_ENABLED ? [['Werbefrei', '–', '✓'] as [string, string, string]] : []),
];

// Haken und „nicht enthalten“ als gleich große Symbole in beiden Spalten (vorher dünner und fetter Haken, der
// Strich wirkte wie eine leere Zelle; Durchgang 13.12.2026). Zahlen und Wörter bleiben Text.
const CHECK: IconName = { ios: 'checkmark', android: 'check', web: 'check' };
const NONE: IconName = { ios: 'minus', android: 'remove', web: 'remove' };
const cellText = (value: string) => (value === '✓' ? 'enthalten' : value === '–' ? 'nicht enthalten' : value);

function ComparisonCell({ value, strong }: { value: string; strong?: boolean }) {
  return (
    <View style={{ flex: 1, alignItems: 'center' }}>
      {value === '✓' ? (
        <Icon name={CHECK} size={18} color={Colors.green} />
      ) : value === '–' ? (
        <Icon name={NONE} size={18} color={Colors.textSecondary} />
      ) : (
        <AppText weight={strong ? 'bold' : 'regular'} size={13} color={strong ? Colors.text : Colors.textSecondary} style={{ textAlign: 'center' }}>
          {value}
        </AppText>
      )}
    </View>
  );
}

export default function PlusScreen() {
  const plus = usePlus();
  const { session } = useFamily();
  const signedIn = Boolean(session);
  const until = plusUntilText(plus.until);
  const openPhaseSignedOut = PLUS_OPEN_PHASE && !signedIn;

  // Normale Seite: Titel und Zurück setzt der Stack (_layout.tsx).
  return (
    <Page>
      <View style={{ alignItems: 'center', gap: Spacing.two }}>
        <IconBadge name={{ ios: 'sparkles', android: 'auto_awesome', web: 'auto_awesome' }} size={72} />
        <View style={{ backgroundColor: Colors.action, borderRadius: Radius.pill, paddingHorizontal: Inset.pillH, paddingVertical: Inset.pillV }}>
          <AppText weight="bold" size={11} color="#FFFFFF">
            {plus.active ? 'AKTIV' : PLUS_OPEN_PHASE ? 'TESTPHASE' : 'BALD VERFÜGBAR'}
          </AppText>
        </View>
        <AppText weight="extrabold" size={30}>
          Korblo Plus
        </AppText>
        <AppText size={15} color={Colors.textSecondary} style={{ textAlign: 'center' }}>
          {plusCardText(plus, signedIn)}
        </AppText>
      </View>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two }}>
        {BENEFITS.map((benefit) => (
          <View key={benefit.label} style={{ width: '48.5%', backgroundColor: `${Colors[benefit.tint]}14`, borderRadius: Radius.large, padding: Inset.card, gap: Spacing.two }}>
            <Icon name={benefit.icon} size={22} color={Colors[benefit.tint]} />
            <AppText weight="bold" size={15}>
              {benefit.label}
            </AppText>
            <AppText size={12} color={Colors.textSecondary}>
              {benefit.text}
            </AppText>
          </View>
        ))}
      </View>

      <View style={{ borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.large, overflow: 'hidden' }}>
        <View style={{ flexDirection: 'row', padding: Inset.compact, backgroundColor: Colors.tile }}>
          <AppText weight="bold" size={12} color={Colors.textSecondary} style={{ flex: 2 }}>
            FUNKTION
          </AppText>
          <AppText weight="bold" size={12} color={Colors.textSecondary} style={{ flex: 1, textAlign: 'center' }}>
            KOSTENLOS
          </AppText>
          <AppText weight="bold" size={12} color={Colors.primary} style={{ flex: 1, textAlign: 'center' }}>
            PLUS
          </AppText>
        </View>
        {COMPARISON.map(([feature, free, plus]) => (
          <View key={feature} accessible accessibilityLabel={`${feature}: kostenlos ${cellText(free)}, Plus ${cellText(plus)}`}
            style={{ flexDirection: 'row', alignItems: 'center', padding: Inset.compact, borderTopWidth: 1, borderTopColor: Colors.border }}>
            <AppText size={13} style={{ flex: 2 }}>
              {feature}
            </AppText>
            <ComparisonCell value={free} />
            <ComparisonCell value={plus} strong />
          </View>
        ))}
      </View>

      {plus.active ? (
        <View style={{ backgroundColor: Colors.primarySoft, borderRadius: Radius.large, padding: Inset.card, gap: 4 }}>
          <AppText weight="bold" size={15} color={Colors.primaryDark}>
            {plus.source === 'testphase' ? 'Testphase: Plus ist für alle freigeschaltet' : 'Plus ist für dein Konto freigeschaltet'}
          </AppText>
          <AppText size={13} color={Colors.primaryDark}>
            {plus.source === 'freigabe' || plus.source === 'testphase' ? 'Ohne Abo, ' : ''}
            {until ? `gültig bis ${until}.` : plus.source === 'testphase' ? 'bis auf Weiteres.' : 'unbefristet.'}
            {plus.source === 'freigabe' || plus.source === 'testphase' ? ' Es fallen keine Kosten an.' : ''}
          </AppText>
        </View>
      ) : openPhaseSignedOut ? (
        <Pressable
          onPress={() => router.push('/konto')}
          accessibilityRole="button"
          style={({ pressed }) => ({ backgroundColor: pressed ? Colors.actionPressed : Colors.action, borderRadius: Radius.pill, paddingVertical: Inset.buttonV, alignItems: 'center' })}>
          <AppText weight="bold" size={16} color="#FFFFFF">
            {PLUS_CARD.signIn}
          </AppText>
        </Pressable>
      ) : null}
      {!openPhaseSignedOut ? <PlusPurchase userId={session?.user.id} /> : null}
    </Page>
  );
}
