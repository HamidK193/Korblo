import { Image } from 'expo-image';
import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import type { ComponentRef, ReactNode, Ref } from 'react';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, TextInput, useWindowDimensions, View, type TextInputProps, type TextProps, type ViewStyle } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { MARK_COLORS, MARK_K, MARK_RING, MARK_TILE_RADIUS, MARK_VIEWBOX } from '@/constants/brand-paths';
import { Colors, DisplayFonts, FontWeights, Radius, Spacing, Inset, TOUCH, Typography } from '@/constants/theme';
import { CHAIN_BADGES } from '@/data/chain-badges';
import { getChain, type StoreId } from '@/data/stores';
import { useAndroidInsets } from '@/lib/android-insets';
import { useChainLogo } from '@/lib/chain-logos';
import type { PriceObservation, Product } from '@/data/products';
import { translate, type Translate } from '@/i18n/catalog';
import { useLanguage } from '@/i18n/language';
import { useDisplayFontReady } from '@/lib/fonts';
import { isStale } from '@/lib/prices';
import { observedDateLabel, observedDateText } from '@/lib/observed-date';
import { formatEuro, formatKm, type PriceLevel, unitPriceLabel } from '@/lib/pricing';

type Weight = keyof typeof FontWeights;

// Größere Systemschrift (Android „Schriftgröße“, iOS „Dynamic Type“) wirkt, aber begrenzt: Fließtext
// höchstens 1,25-fach, große Überschriften und Preise 1,1-fach. Sonst brechen Knöpfe, Kacheln und
// Kopfzeilen um oder werden abgeschnitten. Mehr Vergrößerung bietet die Bildschirmlupe des Geräts.
export const MAX_TEXT_SCALE = 1.25;
export const MAX_HEADING_SCALE = 1.1;
export const maxScaleFor = (size: number) => (size >= 22 ? MAX_HEADING_SCALE : MAX_TEXT_SCALE);

export function AppText({
  weight = 'regular',
  size = 15,
  color = Colors.text,
  style,
  maxFontSizeMultiplier,
  ...props
}: TextProps & { weight?: Weight; size?: number; color?: string }) {
  return (
    <Text {...props} maxFontSizeMultiplier={maxFontSizeMultiplier ?? maxScaleFor(size)}
      style={[{ fontWeight: FontWeights[weight], fontSize: size, color }, style]} />
  );
}

// Eingabefeld mit derselben Grenze für die Systemschrift wie AppText.
export function AppTextInput({ maxFontSizeMultiplier, ...props }: TextInputProps & { ref?: Ref<ComponentRef<typeof TextInput>> }) {
  return <TextInput {...props} maxFontSizeMultiplier={maxFontSizeMultiplier ?? MAX_TEXT_SCALE} />;
}

// Überschriften und Preise in Fredoka. Solange die Schrift lädt, kräftige Systemschrift.
// Ziffern gleich breit, damit Preise untereinander ruhig stehen.
export function DisplayText({
  weight = 'semibold',
  size = 21,
  color = Colors.text,
  style,
  maxFontSizeMultiplier,
  ...props
}: TextProps & { weight?: keyof typeof DisplayFonts; size?: number; color?: string }) {
  const ready = useDisplayFontReady();
  const { language } = useLanguage();
  // Die gebündelten Fredoka-Dateien decken das türkische Alphabet nicht vollständig ab.
  const font = ready && language !== 'tr'
    ? { fontFamily: DisplayFonts[weight] }
    : { fontWeight: weight === 'bold' ? FontWeights.extrabold : FontWeights.bold };
  return (
    <Text {...props} maxFontSizeMultiplier={maxFontSizeMultiplier ?? maxScaleFor(size)}
      style={[font, { fontSize: size, color, fontVariant: ['tabular-nums'] }, style]} />
  );
}

export function ContentTitle({ kind = 'sectionTitle', style, ...props }: TextProps & {
  kind?: 'screenTitle' | 'sectionTitle' | 'sheetTitle';
}) {
  const { size, lineHeight } = Typography[kind];
  return <DisplayText accessibilityRole="header" {...props} size={size} style={[{ lineHeight }, style]} />;
}

export function SupportingText({ color = Colors.textSecondary, style, ...props }: TextProps & { color?: string; weight?: Weight }) {
  const { size, lineHeight } = Typography.supporting;
  return <AppText size={size} color={color} maxFontSizeMultiplier={0} {...props} style={[{ lineHeight }, style]} />;
}

export type IconName = SymbolViewProps['name'];

// SF Symbol auf iOS, Material Symbol auf Android.
// Auf Android zeichnet expo-symbols das Symbol als Schriftzeichen (Text, fontSize = size) in einem
// festen Kasten size × size. Mit größerer Systemschrift wuchs das Zeichen über den Kasten hinaus und
// wurde rechts und unten abgeschnitten. Darum hier die Systemschrift-Vergrößerung herausrechnen:
// Symbole bleiben immer genau `size` groß und ganz sichtbar.
export function Icon({ name, size = 18, color = Colors.text }: { name: IconName; size?: number; color?: string }) {
  const { fontScale } = useWindowDimensions();
  if (Platform.OS === 'ios' || !fontScale || fontScale === 1) {
    return <SymbolView name={name} tintColor={color} size={size} />;
  }
  return <SymbolView name={name} tintColor={color} size={size / fontScale} style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }} />;
}

// Korblo-Zeichen „k mit Ring“ auf Aubergine, als Vektor (kein Bild in der App, scharf in jeder Größe).
export function BrandMark({ size }: { size: number }) {
  return (
    <Svg width={size} height={size} viewBox={`0 0 ${MARK_VIEWBOX} ${MARK_VIEWBOX}`} accessible={false}>
      <Rect width={MARK_VIEWBOX} height={MARK_VIEWBOX} rx={MARK_TILE_RADIUS} fill={MARK_COLORS.tile} />
      <Path d={MARK_K} fill={MARK_COLORS.letter} />
      <Circle cx={MARK_RING.cx} cy={MARK_RING.cy} r={MARK_RING.r} fill="none" stroke={MARK_COLORS.ring} strokeWidth={MARK_RING.strokeWidth} />
    </Svg>
  );
}

export function IconBadge({ name, size }: { name: IconName; size: number }) {
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: Colors.primarySoft,
        alignItems: 'center',
        justifyContent: 'center',
      }}>
      <Icon name={name} size={size * 0.46} color={Colors.primary} />
    </View>
  );
}

// Runder weißer Knopf mit Symbol (Zurück, Merken, Teilen), 44 pt Tippfläche.
export function RoundButton({ icon, label, onPress, color = Colors.text, selected }: {
  icon: IconName; label: string; onPress: () => void; color?: string; selected?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={selected === undefined ? undefined : { selected }}
      onPress={onPress}
      style={({ pressed }) => ({
        width: TOUCH,
        height: TOUCH,
        borderRadius: TOUCH / 2,
        backgroundColor: pressed ? Colors.butterSoft : Colors.card,
        alignItems: 'center',
        justifyContent: 'center',
      })}>
      <Icon name={icon} size={20} color={color} />
    </Pressable>
  );
}

// Zwei oder mehr gleichwertige Ansichten: Butter-Schiene, gewählte Option weiß.
const COMPACT_SEGMENT = 36;
// `compact`: kleiner und links bündig, tritt optisch zurück (Korb, UX v3); die Tippfläche bleibt 48 dp hoch.
export function Segmented<T extends string>({ options, value, onChange, label, compact, fitLabels }: {
  options: { value: T; label: string }[]; value: T; onChange: (value: T) => void; label: string; compact?: boolean;
  // Ungleich lange Einzelwörter (z. B. „Automatisch“ und „Hell“) teilen sich die Breite nach Inhalt.
  fitLabels?: boolean;
}) {
  const slop = compact ? (TOUCH - COMPACT_SEGMENT) / 2 : 0;
  return (
    <View
      accessibilityRole="tablist"
      accessibilityLabel={label}
      style={{ flexDirection: 'row', padding: Inset.segment, borderRadius: Radius.pill, backgroundColor: Colors.butterSoft,
        alignSelf: compact ? 'flex-start' : undefined }}>
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            onPress={() => onChange(option.value)}
            hitSlop={slop ? { top: slop, bottom: slop } : undefined}
            style={{
              flex: compact || fitLabels ? undefined : 1,
              flexGrow: fitLabels ? 1 : undefined,
              flexShrink: fitLabels ? 1 : undefined,
              minHeight: compact ? COMPACT_SEGMENT : TOUCH,
              paddingHorizontal: compact ? Spacing.three : Spacing.two,
              paddingVertical: compact ? Spacing.one : Spacing.two,
              borderRadius: Radius.pill,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: selected ? Colors.card : 'transparent',
              boxShadow: selected ? '0 1px 3px rgba(45, 27, 61, 0.12)' : undefined,
            }}>
            <SupportingText weight={selected ? 'extrabold' : 'bold'} color={selected ? Colors.text : Colors.textSecondary}
              numberOfLines={fitLabels ? 1 : undefined} adjustsFontSizeToFit={fitLabels}
              maxFontSizeMultiplier={MAX_TEXT_SCALE} style={{ textAlign: 'center' }}>
              {option.label}
            </SupportingText>
          </Pressable>
        );
      })}
    </View>
  );
}

// Händler-Logo aus der Datenbank (lib/chain-logos.ts). Ohne Logo, ohne Netz oder wenn das Bild nicht
// lädt: Kürzel in Kettenfarbe (data/chain-badges.ts). Alle im gleichen Quadrat, damit breite Logos wie
// Rewe nicht hervorstechen. Vorgelesen wird immer der Name der Kette.
export function StoreBadge({ storeId, size = 'small' }: { storeId: StoreId; size?: 'small' | 'large' }) {
  const name = getChain(storeId).name;
  const url = useChainLogo(storeId);
  // Adresse, deren Bild nicht geladen werden konnte: dann das Kürzel.
  const [failedUrl, setFailedUrl] = useState<string>();
  const height = size === 'large' ? 44 : 22;
  const box = { height, width: height, borderRadius: height / 5 };
  if (url && url !== failedUrl) {
    return (
      <Image
        source={{ uri: url }}
        cachePolicy="memory-disk"
        recyclingKey={storeId}
        transition={0}
        onError={() => setFailedUrl(url)}
        accessibilityLabel={name}
        style={box}
        contentFit="contain"
      />
    );
  }
  const badge = CHAIN_BADGES[storeId];
  const large = size === 'large';
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={name}
      style={[
        box,
        { backgroundColor: badge.bg, alignItems: 'center', justifyContent: 'center', paddingHorizontal: large ? 3 : 1 },
        // Weiße Kacheln (ALDI Nord, Kaufland) brauchen einen feinen Rand auf weißen Karten.
        badge.bg === '#FFFFFF' ? { borderWidth: StyleSheet.hairlineWidth, borderColor: Colors.border } : null,
      ]}>
      <Text
        allowFontScaling={false}
        numberOfLines={1}
        adjustsFontSizeToFit={large}
        minimumFontScale={0.6}
        style={{ color: badge.fg, fontSize: large ? 11 : 9, fontWeight: FontWeights.extrabold, textAlign: 'center' }}>
        {large ? badge.label : badge.short}
      </Text>
    </View>
  );
}

export function SectionHeader({ title, meta, action, onAction }: { title: string; meta?: string; action?: string; onAction?: () => void }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.two }}>
      <View style={{ flexShrink: 1 }}>
        <ContentTitle>{title}</ContentTitle>
        {meta ? (
          <SupportingText>{meta}</SupportingText>
        ) : null}
      </View>
      {action ? (
        <Pressable
          onPress={onAction}
          disabled={!onAction}
          accessibilityRole="button"
          style={({ pressed }) => ({ minHeight: TOUCH, justifyContent: 'center', opacity: pressed ? 0.7 : 1 })}>
          <SupportingText weight="bold" color={Colors.text} style={{ textDecorationLine: 'underline' }}>
            {action}
          </SupportingText>
        </Pressable>
      ) : null}
    </View>
  );
}

// Datum der Beobachtung als Text zum Vorlesen: „Demo-Preis, Beobachtet am 03.12.2026“.
// Die Quelle steht nicht am Preis, sondern nur unter „Datenquellen“ (Betreiberentscheidung 08.12.2026).
export function observationText(
  observation: Pick<PriceObservation, 'observedAt' | 'demo'>,
  t: Translate = (key, values) => translate('de', key, values),
): string {
  return [observation.demo ? t('price.demo') : undefined, observedDateLabel(observation.observedAt, isOld(observation), t)]
    .filter(Boolean)
    .join(', ');
}

// Echte Beobachtung älter als 30 Tage; Demo-Preise sind ohnehin als Demo markiert.
export function isOld(observation: Pick<PriceObservation, 'observedAt' | 'demo'>): boolean {
  return !observation.demo && isStale(observation.observedAt);
}

// Datum am Preis, nur „03.12.26“: klein und gedämpft, unten rechts auf Karten und rechts in Zeilen.
// Alte Beobachtungen in warmer Warnfarbe; Vorlesen: „Beobachtet am 03.12.2026[, möglicherweise veraltet]“.
export function ObservedDate({ observation, size = 11, style }: {
  observation: Pick<PriceObservation, 'observedAt' | 'demo'>;
  size?: number;
  style?: TextProps['style'];
}) {
  const { t } = useLanguage();
  const stale = isOld(observation);
  return (
    <AppText
      size={size}
      weight={stale ? 'semibold' : 'regular'}
      color={stale ? Colors.warningText : Colors.textSecondary}
      accessibilityLabel={observedDateLabel(observation.observedAt, stale, t)}
      numberOfLines={1}
      style={[{ fontVariant: ['tabular-nums'], flexShrink: 0 }, style]}>
      {observedDateText(observation.observedAt)}
    </AppText>
  );
}

// Kleine Zwischenüberschrift in Versalien wie „PREISE BEI …“ im Konzept.
export function Kicker({ children, style }: { children: string; style?: TextProps['style'] }) {
  return (
    <AppText weight="extrabold" size={12} color={Colors.textSecondary} accessibilityRole="header"
      style={[{ letterSpacing: 1, textTransform: 'uppercase' }, style]}>
      {children}
    </AppText>
  );
}

// Runder Abhaken-Kreis der Liste (24 pt); die Tippfläche liefert der umgebende Knopf.
export function CheckCircle({ checked }: { checked: boolean }) {
  return (
    <View style={{
      width: 24,
      height: 24,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: checked ? 0 : 2,
      borderColor: Colors.checkRing,
      backgroundColor: checked ? Colors.greenFill : 'transparent',
    }}>
      {checked ? <Icon name={{ ios: 'checkmark', android: 'check', web: 'check' }} size={13} color="#FFFFFF" /> : null}
    </View>
  );
}

// Kleine graue Markierung, z. B. „Demo“.
export function MetaTag({ label }: { label: string }) {
  return (
    <View style={{ backgroundColor: Colors.tile, borderRadius: Radius.pill, paddingHorizontal: 6, paddingVertical: 1 }}>
      <AppText weight="bold" size={10} color={Colors.textSecondary}>
        {label}
      </AppText>
    </View>
  );
}

// Fußzeile am Preis: links Kette und „Demo“, rechts nur das Datum (unten rechts auf Karten).
export function ObservationLine({ observation, chain }: { observation: PriceObservation; chain?: boolean }) {
  return (
    <View
      accessible
      accessibilityLabel={[chain ? getChain(observation.storeId).name : undefined, observationText(observation)].filter(Boolean).join(', ')}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
      <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 4 }}>
        {chain ? (
          <AppText size={11} color={Colors.textSecondary} numberOfLines={1} style={{ flexShrink: 1 }}>
            {getChain(observation.storeId).name}
          </AppText>
        ) : null}
        {observation.demo ? <MetaTag label="Demo" /> : null}
      </View>
      <ObservedDate observation={observation} />
    </View>
  );
}

// Zusammengefasste Zeilen (Summen je Markt): ein Eintrag je Datum, ohne Ort einzelner Artikel.
export function uniqueObservationDates(observations: PriceObservation[]): PriceObservation[] {
  return [...new Map(observations.map((observation) => [`${observation.observedAt}|${observation.demo}`, observation])).values()];
}

export function Pill({ label, tone }: { label: string; tone: 'green' | 'orange' | 'gray' | 'red' | 'butter' }) {
  const palette = {
    green: { bg: Colors.greenSoft, fg: Colors.greenText },
    orange: { bg: Colors.action, fg: '#FFFFFF' },
    gray: { bg: Colors.tile, fg: Colors.textSecondary },
    red: { bg: Colors.dangerSoft, fg: Colors.danger },
    butter: { bg: Colors.butter, fg: Colors.priceText },
  }[tone];
  return (
    <View style={{ backgroundColor: palette.bg, borderRadius: Radius.pill, paddingHorizontal: Inset.pillH, paddingVertical: Inset.pillV, alignSelf: 'flex-start' }}>
      <AppText weight="bold" size={11} color={palette.fg}>
        {label}
      </AppText>
    </View>
  );
}

export function OfferPrice({ observation, label, size, regularSize = 11, prefix, alignEnd, accessory }: {
  observation: PriceObservation;
  label: string;
  size: number;
  regularSize?: number;
  prefix?: string;
  alignEnd?: boolean;
  accessory?: ReactNode;
}) {
  const regular = observation.regularPrice && observation.regularPrice > observation.price ? formatEuro(observation.regularPrice) : undefined;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: alignEnd ? 'flex-end' : 'flex-start', gap: 6 }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', flexShrink: 1, alignItems: 'baseline', gap: 6 }}>
        {prefix ? <AppText weight="extrabold" size={15}>{prefix}</AppText> : null}
        <DisplayText size={size} color={Colors.priceText}>{formatEuro(observation.price)}</DisplayText>
        {regular ? (
          <AppText size={regularSize} color={Colors.textSecondary} style={{ textDecorationLine: 'line-through' }}>{regular}</AppText>
        ) : null}
      </View>
      <View style={{ borderRadius: Radius.small, backgroundColor: Colors.action, paddingHorizontal: Inset.pillH, paddingVertical: Inset.pillV }}>
        <AppText size={14} weight="extrabold" color="#FFFFFF" style={{ fontVariant: ['tabular-nums'] }}>
          {label}
        </AppText>
      </View>
      {accessory ? <View style={{ marginStart: 'auto' }}>{accessory}</View> : null}
    </View>
  );
}

export function PriceLevelPill({ level, percent }: { level: PriceLevel; percent: number }) {
  if (level === 'günstig') {
    return <Pill tone="green" label={`Gerade günstig · ${percent} % unter Ø`} />;
  }
  if (level === 'teuer') {
    return <Pill tone="red" label={`Gerade teuer · +${percent} % über Ø`} />;
  }
  return <Pill tone="gray" label="Normaler Preis" />;
}

export function DemoNotice({ style }: { style?: ViewStyle }) {
  return (
    <View
      style={[
        {
          flexDirection: 'row',
          gap: Spacing.two,
          backgroundColor: Colors.tile,
          borderRadius: Radius.medium,
          padding: Inset.row,
        },
        style,
      ]}>
      <Icon name={{ ios: 'info.circle', android: 'info', web: 'info' }} size={16} color={Colors.textSecondary} />
      <AppText size={12} color={Colors.textSecondary} style={{ flex: 1 }}>
        Demo-Daten zum Testen des Designs. Preise sind Beobachtungen, keine garantierten Marktpreise –
        im Markt kann der Preis abweichen.
      </AppText>
    </View>
  );
}

export function Card({ children, style }: { children: React.ReactNode; style?: ViewStyle }) {
  return (
    <View
      style={[
        {
          backgroundColor: Colors.card,
          borderRadius: Radius.large,
          padding: Inset.card,
          borderWidth: 1,
          borderColor: Colors.border,
        },
        style,
      ]}>
      {children}
    </View>
  );
}

// Preise je Markt, günstigster zuerst und grün, sonst die Differenz zum günstigsten.
// Mit `prices` nur diese Beobachtungen (z. B. Märkte in der Nähe), sonst alle des Produkts.
// Die Rangliste ist nie käuflich: hier gibt es keinen Platz für Anzeigen (dafür AdSlot, außerhalb).
export function PriceRanking({ product, prices, distanceKm }: {
  product: Product;
  prices?: PriceObservation[];
  distanceKm?: (storeId: StoreId) => number | undefined;
}) {
  const { t } = useLanguage();
  // Kein Standardwert aus `product` in der Parameterliste: den kann der React Compiler nicht optimieren.
  const rows = [...(prices ?? product.prices)].sort((a, b) => {
    const byPrice = a.price - b.price;
    return byPrice || getChain(a.storeId).name.localeCompare(getChain(b.storeId).name, 'de');
  });
  const cheapest = rows[0]?.price ?? 0;

  return (
    <View
      accessibilityLabel={t('product.compare')}
      accessibilityRole="list"
      style={{ borderRadius: Radius.large, backgroundColor: Colors.card, paddingHorizontal: Inset.row, paddingVertical: Spacing.one }}>
      {rows.length ? rows.map((observation, index) => {
        const store = getChain(observation.storeId);
        const first = index === 0;
        const difference = observation.price - cheapest;
        const distance = distanceKm?.(observation.storeId);
        const meta = [
          observation.offerName,
          distance !== undefined && Number.isFinite(distance) ? formatKm(distance) : undefined,
          observation.demo ? 'Demo' : undefined,
        ].filter(Boolean).join(' · ');
        return (
          <View
            key={`${observation.storeId}-${observation.observedAt}-${observation.price}`}
            accessible
            accessibilityRole="text"
            accessibilityLabel={t('product.storePrice', { store: store.name })}
            accessibilityValue={{ text: `${formatEuro(observation.price)}, ${unitPriceLabel(product, observation.price)}, ${observationText(observation, t)}${first ? `, ${t('product.cheapest')}` : ''}` }}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: Spacing.three,
              paddingVertical: 11,
              borderTopWidth: first ? 0 : 1,
              borderTopColor: Colors.divider,
            }}>
            <StoreBadge storeId={observation.storeId} size="large" />
            <View style={{ flex: 1, gap: 2 }}>
              <AppText weight="extrabold" size={15}>{store.name}</AppText>
              {meta ? <SupportingText>{meta}</SupportingText> : null}
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <DisplayText size={20} color={first ? Colors.green : Colors.text}>
                {formatEuro(observation.price)}
              </DisplayText>
              <SupportingText weight={first || difference < 0.005 ? 'bold' : 'regular'} color={first || difference < 0.005 ? Colors.green : undefined}
                maxFontSizeMultiplier={MAX_TEXT_SCALE} style={{ textAlign: 'right' }}>
                {first ? t('product.cheapest') : difference < 0.005 ? t('product.samePrice') : `+${formatEuro(difference)}`}
              </SupportingText>
              <ObservedDate observation={observation} />
            </View>
          </View>
        );
      }) : (
        <SupportingText style={{ padding: Inset.card }}>
          {t('price.noneObserved')}
        </SupportingText>
      )}
    </View>
  );
}

// Platz für eine Anzeige, immer sichtbar als „Anzeige“ gekennzeichnet und immer außerhalb der
// Preisliste (docs/MONETARISIERUNG.md: Rangliste nie käuflich, Anzeigen nie in der Preisliste).
// Derzeit zeigt die App keine Anzeigen (ADS_ENABLED in constants/app.ts).
export function AdSlot({ children }: { children?: React.ReactNode }) {
  return (
    <View
      accessibilityLabel="Anzeige"
      style={{ borderRadius: Radius.medium, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.tile, padding: Inset.row, gap: Spacing.one }}>
      <AppText size={11} weight="bold" color={Colors.textSecondary}>Anzeige</AppText>
      {children}
    </View>
  );
}

// Feste Fläche hinter der Android-Statusleiste (randlos), damit beim Scrollen nichts unter die Uhr
// läuft. Die Tab-Leiste legt sie schon über alle Tabs ((tabs)/_layout.tsx); als Baustein für Seiten,
// die sie selbst brauchen. Auf iOS und im Web zeichnet sie nichts.
export function StatusBarCover() {
  const top = useAndroidInsets().top;
  if (!top) return null;
  return (
    <View
      pointerEvents="none"
      style={{ position: 'absolute', top: 0, left: 0, right: 0, height: top, backgroundColor: Colors.chrome, zIndex: 10, elevation: 10 }}
    />
  );
}
