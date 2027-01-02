import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Platform, Pressable, ScrollView, useWindowDimensions, View, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useLanguage } from '@/i18n/language';

import { PlusPurchase } from '@/components/plus-purchase';
import { PlusPaywallPreview } from '@/components/plus-paywall-preview';
import { Group, Row } from '@/components/settings';
import { AppText, DisplayText, Icon, type IconName } from '@/components/ui';
import { ADS_ENABLED, PLUS_OPEN_PHASE } from '@/constants/app';
import { activeColorScheme, Colors, Inset, Radius, TOUCH } from '@/constants/theme';
import type { TextKey } from '@/i18n/catalog';
import { usePlayLicenseTestAccess } from '@/lib/play-license-test-access';
import { plusUntilText } from '@/lib/plus';
import { useFamily } from '@/state/family-state';
import { usePlus } from '@/state/plus-state';

// „Werbefrei“ nur, solange es überhaupt Anzeigen gibt (ADS_ENABLED); sonst wäre es ein leeres Versprechen.
const BENEFITS: { label: TextKey; icon: IconName }[] = [
  { label: 'plus.family', icon: { ios: 'person.3.fill', android: 'groups', web: 'groups' } },
  { label: 'plus.liveSharing', icon: { ios: 'basket', android: 'shopping_basket', web: 'shopping_basket' } },
  { label: 'plus.unlimitedAlarms', icon: { ios: 'bell.fill', android: 'notifications', web: 'notifications' } },
  ...(ADS_ENABLED ? [{ label: 'plus.adFree', icon: { ios: 'nosign', android: 'block', web: 'block' } } as const] : []),
];

// Grenzen nach docs/MONETARISIERUNG.md (Betreiberentscheidung 08.12.2026).
type CellValue = '✓' | '–' | '1' | '2' | '3' | TextKey;
const COMPARISON: [TextKey, CellValue, CellValue][] = [
  ['plus.basket', '✓', '✓'],
  ['plus.sendCopy', '✓', '✓'],
  ['plus.people', '2', 'plus.upToSix'],
  ['plus.groups', '1', 'plus.upToThree'],
  ['plus.shared', '1', 'plus.unlimited'],
  ['alerts.list', '3', 'plus.unlimited'],
  ['plus.split', '2', '3'],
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

function PlusHighlights() {
  const { t } = useLanguage();
  return (
    <View style={{ borderRadius: 16, backgroundColor: Colors.card, borderWidth: 1, borderColor: Colors.border, paddingHorizontal: 14 }}>
      {BENEFITS.map(({ label, icon }, index) => (
        <View key={label} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11, borderTopWidth: index ? 1 : 0, borderColor: Colors.border }}>
          <Icon name={icon} size={20} color={Colors.textSecondary} />
          <AppText weight="semibold" size={15} maxFontSizeMultiplier={0} style={{ flex: 1 }}>{t(label)}</AppText>
        </View>
      ))}
    </View>
  );
}

function PlusComparison() {
  const { t } = useLanguage();
  const [expanded, setExpanded] = useState(false);
  const cellValue = (value: CellValue) => value === '✓' || value === '–' || value === '1' || value === '2' || value === '3' ? value : t(value);
  const cellText = (value: CellValue) => value === '✓' ? t('plus.included') : value === '–' ? t('plus.excluded') : cellValue(value);
  return (
    <View style={{ borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.large, overflow: 'hidden', backgroundColor: Colors.card }}>
      <Pressable onPress={() => setExpanded(!expanded)} accessibilityRole="button" aria-expanded={expanded}
        style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12, minHeight: TOUCH, padding: Inset.row }}>
        <AppText weight="bold" size={15} maxFontSizeMultiplier={0} style={{ flex: 1 }}>{t('plus.compareAll')}</AppText>
        <Icon name={expanded ? { ios: 'chevron.up', android: 'expand_less', web: 'expand_less' } : { ios: 'chevron.down', android: 'expand_more', web: 'expand_more' }} size={20} color={Colors.textSecondary} />
      </Pressable>
      {expanded ? <View>
        <View style={{ flexDirection: 'row', padding: Inset.compact, backgroundColor: Colors.tile }}>
          <AppText weight="bold" size={12} color={Colors.textSecondary} style={{ flex: 2 }}>
            {t('plus.feature')}
          </AppText>
          <AppText weight="bold" size={12} color={Colors.textSecondary} style={{ flex: 1, textAlign: 'center' }}>
            {t('plus.free')}
          </AppText>
          <AppText weight="bold" size={12} color={Colors.primary} style={{ flex: 1, textAlign: 'center' }}>
            Plus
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
      </View> : null}
    </View>
  );
}

export default function PlusScreen() {
  const router = useRouter();
  const { paywallPreview } = useLocalSearchParams<{ paywallPreview?: string }>();
  const { t } = useLanguage();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const plus = usePlus();
  const { session } = useFamily();
  const playLicenseTestAccess = usePlayLicenseTestAccess(session);
  const preview = __DEV__ && !session && (paywallPreview === 'trial' || paywallPreview === 'plans');
  const until = plusUntilText(plus.until);
  const duration = until ? t('plus.expires', { date: until }) : t(plus.source === 'testphase' ? 'plus.untilFurtherNotice' : 'plus.indefinite');
  const freeAccess = plus.source === 'freigabe' || plus.source === 'testphase';
  const dark = activeColorScheme() === 'dark';
  const heroHeight = Math.round(Math.min(350, Math.max(168, height * (height < 700 ? 0.32 : 0.35))));
  const artWidth = Math.min(width * 0.60, 310, (heroHeight - insets.top - 8) * 1.2);
  const side = width < 360 ? 16 : width < 420 ? 20 : 24;
  const gold = dark ? '#644329' : '#FFBE51';
  const middle = dark ? '#392834' : '#FFE49B';
  const gradient = `linear-gradient(to bottom, ${gold} 0%, ${middle} 54%, ${Colors.background} 100%)`;
  const gradientStyle = (Platform.OS === 'web' ? { backgroundImage: gradient } : { experimental_backgroundImage: gradient }) as ViewStyle;
  const close = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/profil');
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: Colors.background }} contentInsetAdjustmentBehavior="never"
      contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}>
      <View style={[{
        height: heroHeight, alignItems: 'center', justifyContent: 'center', paddingTop: insets.top, backgroundColor: Colors.background,
      }, gradientStyle]}>
        <Image source={require('../../assets/images/plus-basket.png')} contentFit="contain" accessible={false}
          style={{ width: artWidth, aspectRatio: 960 / 800 }} />
        <Pressable onPress={close} accessibilityRole="button" accessibilityLabel={t('common.close')}
          style={({ pressed }) => ({
            position: 'absolute', top: insets.top + 6, right: side + insets.right,
            width: TOUCH, height: TOUCH, borderRadius: TOUCH / 2, alignItems: 'center', justifyContent: 'center',
            backgroundColor: pressed ? '#FFE49B' : '#FFF3D7',
          })}>
          <Icon name={{ ios: 'xmark', android: 'close', web: 'close' }} size={21} color="#2D1B3D" />
        </Pressable>
      </View>
      <View style={{ width: '100%', maxWidth: 560, alignSelf: 'center', paddingHorizontal: side, gap: 24 }}>
        <View style={{ gap: 8 }}>
          <DisplayText weight="bold" size={width < 360 ? 30 : 32} maxFontSizeMultiplier={0} accessibilityRole="header">
            {t('plus.paywallTitle')}
          </DisplayText>
          <AppText size={16} color={Colors.textSecondary} maxFontSizeMultiplier={0}>{t('plus.paywallIntro')}</AppText>
        </View>
        {plus.active ? (
          <View style={{ backgroundColor: Colors.primarySoft, borderRadius: 16, padding: Inset.card, gap: 4 }}>
            <AppText weight="bold" size={15} color={Colors.primaryDark} maxFontSizeMultiplier={0}>
              {plus.source === 'testphase' ? t('plus.openPhaseAll') : t('plus.accountActive')}
            </AppText>
            <AppText size={14} color={Colors.primaryDark} maxFontSizeMultiplier={0}>
              {plus.source === 'freigabe' && until ? t('plus.freeAccessEnds', { date: until })
                : freeAccess ? t('plus.freeAccess', { duration }) : duration}
            </AppText>
          </View>
        ) : null}
        {preview ? <PlusPaywallPreview onLater={close} trial={paywallPreview === 'trial'} /> : (
          <PlusPurchase userId={session?.user.id} onLater={close} overview={<PlusHighlights />} openPhase={PLUS_OPEN_PHASE} />
        )}
        {playLicenseTestAccess === 'allowed' ? (
          <Group>
            <Row label="Play-Kaufprüfung" subtitle="Monats- und Jahresabo mit Google-Testzahlung prüfen"
              onPress={() => router.push('/plus-kaufpruefung')} last />
          </Group>
        ) : null}
        <PlusComparison />
      </View>
    </ScrollView>
  );
}
