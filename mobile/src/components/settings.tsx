import { Linking, Pressable, ScrollView, Switch, View, type AccessibilityRole, type AccessibilityState, type ViewStyle } from 'react-native';

import { AppText, Icon, Kicker, SupportingText, type IconName } from '@/components/ui';
import { Colors, Inset, Radius, Spacing, TOUCH } from '@/constants/theme';
import { useLanguage } from '@/i18n/language';
import { RADIUS_OPTIONS } from '@/lib/search-filters';

const ICON_SIZE = 36;

// Scrollbare Unterseite unter dem grossen iOS-Titel.
export function Page({ children, contentStyle, keyboardShouldPersistTaps }: {
  children: React.ReactNode;
  contentStyle?: ViewStyle;
  keyboardShouldPersistTaps?: 'handled';
}) {
  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps={keyboardShouldPersistTaps}
      style={{ backgroundColor: Colors.background }}
      contentContainerStyle={[{ padding: Spacing.four, gap: Spacing.five, paddingBottom: Spacing.six }, contentStyle]}>
      {children}
    </ScrollView>
  );
}

// Gruppe wie in den iOS-Einstellungen: kleine Ueberschrift, Rahmen, optionaler Fusstext.
export function Group({ title, footer, children, accessibilityRole }: {
  title?: string; footer?: string; children: React.ReactNode; accessibilityRole?: AccessibilityRole;
}) {
  const { language } = useLanguage();
  return (
    <View style={{ gap: Spacing.two }}>
      {title ? (
        <Kicker style={{ paddingHorizontal: Spacing.one }}>
          {title.toLocaleUpperCase(language)}
        </Kicker>
      ) : null}
      <View accessibilityRole={accessibilityRole} style={{ borderRadius: Radius.large, borderWidth: 1, borderColor: Colors.border, overflow: 'hidden', backgroundColor: Colors.card }}>
        {children}
      </View>
      {footer ? (
        <SupportingText style={{ paddingHorizontal: Spacing.one }}>
          {footer}
        </SupportingText>
      ) : null}
    </View>
  );
}

type RowProps = {
  label: string;
  subtitle?: string;
  icon?: IconName;
  tint?: string;
  // Statt des Symbols ein eigenes Zeichen vorn, z. B. das Markt-Logo (StoreBadge).
  leading?: React.ReactNode;
  detail?: string;
  badge?: string;
  danger?: boolean;
  last?: boolean;
  onPress?: () => void;
  right?: React.ReactNode;
  // TalkBack/VoiceOver: eigene Rolle (z. B. „switch“) mit Zustand; die Zeile liest dann nur den Titel vor.
  role?: AccessibilityRole;
  state?: AccessibilityState;
  // Eingebettete Bedienelemente unter dem Titel (z. B. Hell/Dunkel bei „Darstellung“).
  children?: React.ReactNode;
};

export function Row({ label, subtitle, icon, tint = Colors.primary, leading, detail, badge, danger, last, onPress, right, role, state, children }: RowProps) {
  const line = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.three }}>
      {icon ? (
        <View style={{ width: ICON_SIZE, height: ICON_SIZE, borderRadius: Radius.medium, backgroundColor: `${tint}1A`, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name={icon} color={tint} size={18} />
        </View>
      ) : null}
      {leading}
      {/* Titel höchstens zwei Zeilen; er bekommt den Platz zuerst, damit kein Wort mitten drin bricht. */}
      <View style={{ flex: 1, flexShrink: 1, gap: 2 }}>
        <AppText weight="semibold" size={15} color={danger ? Colors.danger : Colors.text} numberOfLines={2} style={{ flexShrink: 1 }}>
          {label}
        </AppText>
        {subtitle ? (
          <SupportingText>
            {subtitle}
          </SupportingText>
        ) : null}
      </View>
      {detail ? (
        <SupportingText style={{ maxWidth: '40%', flexShrink: 1, textAlign: 'right' }}>
          {detail}
        </SupportingText>
      ) : null}
      {badge ? (
        <View style={{ backgroundColor: Colors.primarySoft, borderRadius: Radius.pill, paddingHorizontal: Inset.pillH, paddingVertical: Inset.pillV }}>
          <AppText weight="bold" size={11} color={Colors.primaryDark}>
            {badge}
          </AppText>
        </View>
      ) : null}
      {right}
      {onPress && !right ? <Icon name={{ ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }} color={Colors.chevron} size={13} /> : null}
    </View>
  );
  // Eingerueckte Trennlinie wie in den iOS-Einstellungen
  const divider = last ? null : (
    <View
      style={{
        position: 'absolute',
        left: icon ? Inset.card + ICON_SIZE + Spacing.three : Inset.card,
        right: 0,
        bottom: 0,
        height: 1,
        backgroundColor: Colors.border,
      }}
    />
  );
  const frame = { paddingHorizontal: Inset.card, paddingVertical: Inset.compact, minHeight: 56, justifyContent: 'center', gap: Spacing.three } as const;

  // Zeile mit eigenen Bedienelementen und ohne eigene Aktion: kein Knopf drumherum, damit TalkBack
  // die Elemente darin einzeln erreicht.
  if (!onPress) {
    return (
      <View style={[frame, { backgroundColor: Colors.card }]}>
        {line}
        {children}
        {divider}
      </View>
    );
  }

  return (
    <Pressable
      onPress={onPress}
      disabled={!!state?.disabled}
      accessibilityRole={role ?? 'button'}
      accessibilityState={state}
      accessibilityLabel={role ? label : undefined}
      accessibilityHint={role ? subtitle : undefined}
      style={({ pressed }) => [frame, { backgroundColor: pressed ? Colors.tile : Colors.card }]}>
      {line}
      {children}
      {divider}
    </Pressable>
  );
}

// Die ganze Zeile ist der Schalter: Tippen schaltet um, TalkBack sagt „Titel, Schalter, an/aus“.
// Weißer Knopf auf Tomate (an) bzw. Rahmenfarbe (aus), hell wie dunkel gut zu erkennen.
export function ToggleRow({ value, onValueChange, disabled, ...props }: Omit<RowProps, 'right' | 'onPress' | 'role' | 'state' | 'children'> & { value: boolean; onValueChange: (value: boolean) => void; disabled?: boolean }) {
  return (
    <Row
      {...props}
      role="switch"
      state={{ checked: value, disabled: !!disabled }}
      onPress={() => onValueChange(!value)}
      right={
        <Switch
          value={value}
          onValueChange={onValueChange}
          disabled={disabled}
          thumbColor="#FFFFFF"
          trackColor={{ false: Colors.border, true: Colors.action }}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        />
      }
    />
  );
}

// App-Einstellungen des Handys öffnen (Freigaben für Standort, Kamera, Mitteilungen).
export function openAppSettings() {
  Linking.openSettings().catch(() => undefined);
}

// Farben eines gefüllten Aktionsknopfs. Deaktiviert ruhig und lesbar statt weiß auf Beige,
// damit er hell wie dunkel nicht wie ein aktiver Knopf aussieht.
export function actionButtonColors(disabled?: boolean, pressed?: boolean) {
  return disabled
    ? { backgroundColor: Colors.tile, borderColor: Colors.border, text: Colors.textSecondary }
    : { backgroundColor: pressed ? Colors.actionPressed : Colors.action, borderColor: 'transparent', text: '#FFFFFF' };
}

export function PrimaryButton({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) {
  const idle = actionButtonColors(disabled);
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      style={({ pressed }) => {
        const colors = actionButtonColors(disabled, pressed);
        return {
          backgroundColor: colors.backgroundColor,
          borderColor: colors.borderColor,
          borderWidth: 1,
          borderRadius: Radius.pill,
          minHeight: TOUCH,
          justifyContent: 'center',
          paddingVertical: Inset.buttonV - 1,
          paddingHorizontal: Inset.buttonH,
          alignItems: 'center',
        };
      }}>
      <SupportingText weight="bold" color={idle.text} style={{ textAlign: 'center' }}>
        {label}
      </SupportingText>
    </Pressable>
  );
}

export function SecondaryButton({ label, onPress, style }: { label: string; onPress: () => void; style?: ViewStyle }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [
        {
          borderRadius: Radius.pill,
          borderWidth: 1,
          borderColor: Colors.border,
          minHeight: TOUCH,
          justifyContent: 'center',
          paddingVertical: Inset.compact,
          paddingHorizontal: Inset.chipH,
          alignItems: 'center',
          backgroundColor: pressed ? Colors.tile : Colors.card,
        },
        style,
      ]}>
      <SupportingText weight="bold" color={Colors.text} style={{ textAlign: 'center' }}>
        {label}
      </SupportingText>
    </Pressable>
  );
}

// Suchradius als Auswahl (radio), Stufen 2/5/10/15/25 km wie im Web und auf dem iPhone (lib/search-filters.ts).
// Die Chips teilen sich die Breite und brechen bei großer Schrift
// um, statt aus dem Bild zu laufen; jede Tippfläche ist mindestens TOUCH hoch.
export function RadiusPicker({ value, onChange, disabled }: { value: number; onChange: (value: number) => void; disabled?: boolean }) {
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel="Suchradius" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
      {RADIUS_OPTIONS.map((option) => {
        const selected = option === value;
        return (
          <Pressable
            key={option}
            onPress={() => onChange(option)}
            disabled={disabled}
            accessibilityRole="radio"
            accessibilityLabel={`${option} Kilometer`}
            accessibilityState={{ checked: selected, disabled: !!disabled }}
            style={{
              flexGrow: 1,
              minWidth: 52,
              minHeight: TOUCH,
              paddingHorizontal: 6,
              alignItems: 'center',
              justifyContent: 'center',
              borderRadius: Radius.pill,
              borderWidth: 1,
              borderColor: selected ? Colors.inverse : Colors.border,
              backgroundColor: selected ? Colors.inverse : Colors.card,
            }}>
            <AppText weight="bold" size={13} color={selected ? Colors.onInverse : Colors.text} numberOfLines={1}>
              {option} km
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

// Einheitliches Eingabefeld fuer Formulare.
// Funktion statt fester Werte, damit Hell/Dunkel beim Neuaufbau greift.
export const inputStyle = () => ({
  borderWidth: 1,
  borderColor: Colors.border,
  borderRadius: Radius.medium,
  padding: Inset.compact,
  fontSize: 17,
  color: Colors.text,
  backgroundColor: Colors.card,
}) as const;
