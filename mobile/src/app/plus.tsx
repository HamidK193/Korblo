import { useRouter } from 'expo-router';
import { Pressable, View } from 'react-native';

import { useLanguage } from '@/i18n/language';

import { PlusPurchase } from '@/components/plus-purchase';
import { Group, Page, Row } from '@/components/settings';
import { AppText, Icon, IconBadge, type IconName } from '@/components/ui';
import { ADS_ENABLED, PLUS_OPEN_PHASE } from '@/constants/app';
import { Colors, Inset, Radius, Spacing, type ColorName } from '@/constants/theme';
import type { TextKey } from '@/i18n/catalog';
import { usePlayLicenseTestAccess } from '@/lib/play-license-test-access';
import { PLAY_SALES_CONFIGURED } from '@/lib/plus-purchases';
import { plusCardText, plusUntilText } from '@/lib/plus';
import { useFamily } from '@/state/family-state';
import { usePlus } from '@/state/plus-state';

// „Werbefrei“ nur, solange es überhaupt Anzeigen gibt (ADS_ENABLED); sonst wäre es ein leeres Versprechen.
const BENEFITS: { label: TextKey; text: TextKey; icon: IconName; tint: ColorName }[] = [
  ...(ADS_ENABLED ? [{ label: 'plus.adFree', text: 'plus.adFreeHelp', icon: { ios: 'nosign', android: 'block', web: 'block' }, tint: 'tintOrange' } as const] : []),
  { label: 'plus.unlimitedAlarms', text: 'plus.threeFree', icon: { ios: 'bell.fill', android: 'notifications', web: 'notifications' }, tint: 'tintRed' },
  { label: 'plus.family', text: 'plus.liveSharing', icon: { ios: 'person.3.fill', android: 'groups', web: 'groups' }, tint: 'tintBlue' },
  { label: 'plus.history', text: 'plus.eightWeeksHelp', icon: { ios: 'chart.xyaxis.line', android: 'show_chart', web: 'show_chart' }, tint: 'tintGreen' },
];

// Grenzen nach docs/MONETARISIERUNG.md (Betreiberentscheidung 08.12.2026).
type CellValue = '✓' | '–' | '1' | '2' | '3' | TextKey;
const COMPARISON: [TextKey, CellValue, CellValue][] = [
  ['plus.basket', '✓', '✓'],
  ['plus.sendCopy', '✓', '✓'],
  ['plus.people', '2', 'plus.upToSix'],
  ['plus.groups', '1', 'plus.upToThree'],
  ['plus.shared', '1', 'plus.unlimited'],
  ['plus.activity', '–', '✓'],
  ['alerts.list', '3', 'plus.unlimited'],
  ['product.history', 'plus.eightWeeks', 'plus.twelveMonths'],
  ['plus.split', '2', '3'],
  ['plus.savings', 'plus.month', 'plus.detailed'],
  ...(ADS_ENABLED ? [['plus.adFree', '–', '✓'] as [TextKey, CellValue, CellValue]] : []),
];

// Haken und „nicht enthalten“ als gleich große Symbole in beiden Spalten (vorher dünner und fetter Haken, der
// Strich wirkte wie eine leere Zelle; Durchgang 13.12.2026). Zahlen und Wörter bleiben Text.
const CHECK: IconName = { ios: 'checkmark', android: 'check', web: 'check' };
const NONE: IconName = { ios: 'minus', android: 'remove', web: 'remove' };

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
  const router = useRouter();
  const { t } = useLanguage();
  const cellValue = (value: CellValue) => value === '✓' || value === '–' || value === '1' || value === '2' || value === '3' ? value : t(value);
  const cellText = (value: CellValue) => value === '✓' ? t('plus.included') : value === '–' ? t('plus.excluded') : cellValue(value);
  const plus = usePlus();
  const { session } = useFamily();
  const playLicenseTestAccess = usePlayLicenseTestAccess(session);
  const signedIn = Boolean(session);
  const until = plusUntilText(plus.until);
  const duration = until ? t('plus.expires', { date: until }) : t(plus.source === 'testphase' ? 'plus.untilFurtherNotice' : 'plus.indefinite');
  const freeAccess = plus.source === 'freigabe' || plus.source === 'testphase';
  const openPhaseSignedOut = PLUS_OPEN_PHASE && !signedIn;
  const badge = plus.active ? t('plus.activeBadge') : PLUS_OPEN_PHASE ? t('plus.trialBadge')
    : PLAY_SALES_CONFIGURED ? null : t('plus.soonBadge');

  // Normale Seite: Titel und Zurück setzt der Stack (_layout.tsx).
  return (
    <Page>
      <View style={{ alignItems: 'center', gap: Spacing.two }}>
        <IconBadge name={{ ios: 'sparkles', android: 'auto_awesome', web: 'auto_awesome' }} size={72} />
        {badge ? (
          <View style={{ backgroundColor: Colors.action, borderRadius: Radius.pill, paddingHorizontal: Inset.pillH, paddingVertical: Inset.pillV }}>
            <AppText weight="bold" size={11} color="#FFFFFF">{badge}</AppText>
          </View>
        ) : null}
        <AppText weight="extrabold" size={30}>
          Korblo Plus
        </AppText>
        <AppText size={15} color={Colors.textSecondary} style={{ textAlign: 'center' }}>
          {plusCardText(plus, signedIn, PLUS_OPEN_PHASE, t)}
        </AppText>
      </View>

      {plus.active ? (
        <View style={{ backgroundColor: Colors.primarySoft, borderRadius: Radius.large, padding: Inset.card, gap: 4 }}>
          <AppText weight="bold" size={15} color={Colors.primaryDark}>
            {plus.source === 'testphase' ? t('plus.openPhaseAll') : t('plus.accountActive')}
          </AppText>
          <AppText size={13} color={Colors.primaryDark}>
            {plus.source === 'freigabe' && until ? t('plus.freeAccessEnds', { date: until })
              : freeAccess ? t('plus.freeAccess', { duration }) : duration}
          </AppText>
        </View>
      ) : openPhaseSignedOut ? (
        <Pressable
          onPress={() => router.push('/konto')}
          accessibilityRole="button"
          style={({ pressed }) => ({ backgroundColor: pressed ? Colors.actionPressed : Colors.action, borderRadius: Radius.pill, paddingVertical: Inset.buttonV, alignItems: 'center' })}>
          <AppText weight="bold" size={16} color="#FFFFFF">
            {t('plus.signIn')}
          </AppText>
        </Pressable>
      ) : null}
      <PlusPurchase userId={session?.user.id} />
      {playLicenseTestAccess === 'allowed' ? (
        <Group>
          <Row label="Play-Kaufprüfung" subtitle="Plus-Monatsabo mit Google-Testzahlung prüfen"
            onPress={() => router.push('/plus-kaufpruefung')} last />
        </Group>
      ) : null}

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two }}>
        {BENEFITS.map((benefit) => (
          <View key={benefit.label} style={{ width: '48.5%', backgroundColor: `${Colors[benefit.tint]}14`, borderRadius: Radius.large, padding: Inset.card, gap: Spacing.two }}>
            <Icon name={benefit.icon} size={22} color={Colors[benefit.tint]} />
            <AppText weight="bold" size={15}>
              {t(benefit.label)}
            </AppText>
            <AppText size={12} color={Colors.textSecondary}>
              {t(benefit.text)}
            </AppText>
          </View>
        ))}
      </View>

      <View style={{ borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.large, overflow: 'hidden' }}>
        <View style={{ flexDirection: 'row', padding: Inset.compact, backgroundColor: Colors.tile }}>
          <AppText weight="bold" size={12} color={Colors.textSecondary} style={{ flex: 2 }}>
            {t('plus.feature')}
          </AppText>
          <AppText weight="bold" size={12} color={Colors.textSecondary} style={{ flex: 1, textAlign: 'center' }}>
            {t('plus.free')}
          </AppText>
          <AppText weight="bold" size={12} color={Colors.primary} style={{ flex: 1, textAlign: 'center' }}>
            PLUS
          </AppText>
        </View>
        {COMPARISON.map(([feature, free, plus]) => (
          <View key={feature} accessible accessibilityLabel={t('plus.compareRow', { feature: t(feature), free: cellText(free), plus: cellText(plus) })}
            style={{ flexDirection: 'row', alignItems: 'center', padding: Inset.compact, borderTopWidth: 1, borderTopColor: Colors.border }}>
            <AppText size={13} style={{ flex: 2 }}>
              {t(feature)}
            </AppText>
            <ComparisonCell value={cellValue(free)} />
            <ComparisonCell value={cellValue(plus)} strong />
          </View>
        ))}
      </View>

    </Page>
  );
}
