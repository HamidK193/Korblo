import { Image } from 'expo-image';
import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import { Pressable, Text, View, type TextProps, type ViewStyle } from 'react-native';

import { Colors, DisplayFonts, FontWeights, Radius, Spacing, Inset, TOUCH } from '@/constants/theme';
import { getChain, type StoreId } from '@/data/stores';
import type { PriceObservation, Product } from '@/data/products';
import { useDisplayFontReady } from '@/lib/fonts';
import { isStale } from '@/lib/prices';
import { observedDateLabel, observedDateText } from '@/lib/observed-date';
import { formatEuro, type PriceLevel, unitPriceLabel } from '@/lib/pricing';

type Weight = keyof typeof FontWeights;

export function AppText({
  weight = 'regular',
  size = 15,
  color = Colors.text,
  style,
  ...props
}: TextProps & { weight?: Weight; size?: number; color?: string }) {
  return <Text {...props} style={[{ fontWeight: FontWeights[weight], fontSize: size, color }, style]} />;
}

// Überschriften und Preise in Fredoka. Solange die Schrift lädt, kräftige Systemschrift.
// Ziffern gleich breit, damit Preise untereinander ruhig stehen.
export function DisplayText({
  weight = 'semibold',
  size = 21,
  color = Colors.text,
  style,
  ...props
}: TextProps & { weight?: keyof typeof DisplayFonts; size?: number; color?: string }) {
  const ready = useDisplayFontReady();
  const font = ready
    ? { fontFamily: DisplayFonts[weight] }
    : { fontWeight: weight === 'bold' ? FontWeights.extrabold : FontWeights.bold };
  return <Text {...props} style={[font, { fontSize: size, color, fontVariant: ['tabular-nums'] }, style]} />;
}

export type IconName = SymbolViewProps['name'];

// SF Symbol auf iOS, Material Symbol auf Android.
export function Icon({ name, size = 18, color = Colors.text }: { name: IconName; size?: number; color?: string }) {
  return <SymbolView name={name} tintColor={color} size={size} />;
}

export function BrandMark({ size }: { size: number }) {
  return (
    <Image
      source={require('../../assets/images/brand-mark.png')}
      accessible={false}
      style={{ width: size, height: size }}
      contentFit="contain"
    />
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

// Buchstabe der Kette im Kreis, wie im Konzept „Markt“.
export function LetterAvatar({ storeId, highlight }: { storeId: StoreId; highlight?: boolean }) {
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        width: 40,
        height: 40,
        borderRadius: 20,
        backgroundColor: highlight ? Colors.greenSoft : Colors.butterSoft,
        alignItems: 'center',
        justifyContent: 'center',
      }}>
      <AppText weight="extrabold" size={15} color={highlight ? Colors.green : Colors.text}>
        {getChain(storeId).name.charAt(0)}
      </AppText>
    </View>
  );
}

// Zwei oder mehr gleichwertige Ansichten: Butter-Schiene, gewählte Option weiß.
export function Segmented<T extends string>({ options, value, onChange, label }: {
  options: { value: T; label: string }[]; value: T; onChange: (value: T) => void; label: string;
}) {
  return (
    <View
      accessibilityRole="tablist"
      accessibilityLabel={label}
      style={{ flexDirection: 'row', padding: Inset.segment, borderRadius: Radius.pill, backgroundColor: Colors.butterSoft }}>
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            onPress={() => onChange(option.value)}
            style={{
              flex: 1,
              minHeight: 40,
              paddingHorizontal: Spacing.two,
              paddingVertical: Spacing.two,
              borderRadius: Radius.pill,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: selected ? Colors.card : 'transparent',
              boxShadow: selected ? '0 1px 3px rgba(45, 27, 61, 0.12)' : undefined,
            }}>
            <AppText weight={selected ? 'extrabold' : 'bold'} size={14} color={selected ? Colors.text : Colors.textSecondary} style={{ textAlign: 'center' }}>
              {option.label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

// Haendler-Logo (Wikimedia Commons, gemeinfrei, Marke des jeweiligen Haendlers).
export function StoreBadge({ storeId, size = 'small' }: { storeId: StoreId; size?: 'small' | 'large' }) {
  const store = getChain(storeId);
  // Alle Logos im gleichen Quadrat, damit breite Logos wie Rewe nicht hervorstechen.
  const height = size === 'large' ? 44 : 22;
  return (
    <Image
      source={store.logo}
      accessibilityLabel={store.name}
      style={{ height, width: height, borderRadius: height / 5 }}
      contentFit="contain"
    />
  );
}

export function SectionHeader({ title, meta, action, onAction }: { title: string; meta?: string; action?: string; onAction?: () => void }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.two }}>
      <View style={{ flexShrink: 1 }}>
        <DisplayText size={21} accessibilityRole="header">
          {title}
        </DisplayText>
        {meta ? (
          <AppText size={12} color={Colors.textSecondary}>
            {meta}
          </AppText>
        ) : null}
      </View>
      {action ? (
        <Pressable
          onPress={onAction}
          disabled={!onAction}
          accessibilityRole="button"
          hitSlop={{ top: 13, bottom: 13, left: 12, right: 12 }}>
          <AppText weight="extrabold" size={14} style={{ textDecorationLine: 'underline' }}>
            {action}
          </AppText>
        </Pressable>
      ) : null}
    </View>
  );
}

// Datum der Beobachtung als Text zum Vorlesen: „Demo-Preis, Beobachtet am 03.12.2026“.
// Die Quelle steht nicht am Preis, sondern nur unter „Datenquellen“ (Betreiberentscheidung 08.12.2026).
export function observationText(observation: Pick<PriceObservation, 'observedAt' | 'demo'>): string {
  return [observation.demo ? 'Demo-Preis' : undefined, observedDateLabel(observation.observedAt, isOld(observation))]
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
  const stale = isOld(observation);
  return (
    <AppText
      size={size}
      weight={stale ? 'semibold' : 'regular'}
      color={stale ? Colors.warningText : Colors.textSecondary}
      accessibilityLabel={observedDateLabel(observation.observedAt, stale)}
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
      backgroundColor: checked ? Colors.green : 'transparent',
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
    orange: { bg: Colors.primary, fg: '#FFFFFF' },
    gray: { bg: Colors.tile, fg: Colors.textSecondary },
    red: { bg: '#FBE4E1', fg: Colors.danger },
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
export function PriceRanking({ product, showAd, prices = product.prices, distanceKm }: {
  product: Product;
  showAd: boolean;
  prices?: PriceObservation[];
  distanceKm?: (storeId: StoreId) => number | undefined;
}) {
  const rows = [...prices].sort((a, b) => {
    const byPrice = a.price - b.price;
    return byPrice || getChain(a.storeId).name.localeCompare(getChain(b.storeId).name, 'de');
  });
  const cheapest = rows[0]?.price ?? 0;

  return (
    <View style={{ gap: Spacing.three }}>
      <View
        accessibilityLabel="Preisvergleich"
        accessibilityRole="list"
        style={{ borderRadius: Radius.large, backgroundColor: Colors.card, paddingHorizontal: Inset.row, paddingVertical: Spacing.one }}>
        {rows.length ? rows.map((observation, index) => {
          const store = getChain(observation.storeId);
          const first = index === 0;
          const difference = observation.price - cheapest;
          const distance = distanceKm?.(observation.storeId);
          const meta = [
            observation.offerName,
            distance !== undefined && Number.isFinite(distance) ? `${distance.toLocaleString('de-DE', { maximumFractionDigits: 1 })} km` : undefined,
            observation.demo ? 'Demo' : undefined,
          ].filter(Boolean).join(' · ');
          return (
            <View
              key={`${observation.storeId}-${observation.observedAt}-${observation.price}`}
              accessible
              accessibilityRole="text"
              accessibilityLabel={`Preis bei ${store.name}`}
              accessibilityValue={{ text: `${formatEuro(observation.price)}, ${unitPriceLabel(product, observation.price)}, ${observationText(observation)}${first ? ', günstigster' : ''}` }}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: Spacing.three,
                paddingVertical: 11,
                borderTopWidth: first ? 0 : 1,
                borderTopColor: Colors.divider,
              }}>
              <LetterAvatar storeId={observation.storeId} highlight={first} />
              <View style={{ flex: 1, gap: 2 }}>
                <AppText weight="extrabold" size={15} numberOfLines={1}>{store.name}</AppText>
                {meta ? <AppText size={12} color={Colors.textSecondary}>{meta}</AppText> : null}
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <DisplayText size={20} color={first ? Colors.green : Colors.text}>
                  {formatEuro(observation.price)}
                </DisplayText>
                <AppText weight={first ? 'extrabold' : 'regular'} size={11} color={first ? Colors.green : Colors.textSecondary}>
                  {first ? 'günstigster' : `+${formatEuro(difference)}`}
                </AppText>
                <ObservedDate observation={observation} />
              </View>
            </View>
          );
        }) : (
          <AppText size={13} color={Colors.textSecondary} style={{ padding: Inset.card }}>
            Noch keine Preisbeobachtungen vorhanden.
          </AppText>
        )}
      </View>
      {showAd ? (
        <View
          accessibilityLabel="Anzeige"
          style={{ borderRadius: Radius.medium, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.tile, padding: Inset.row }}>
          <AppText size={11} weight="bold" color={Colors.textSecondary}>Anzeige</AppText>
        </View>
      ) : null}
    </View>
  );
}
