import { Pressable } from 'react-native';

import { AppText, Icon, type IconName } from '@/components/ui';
import { Colors, Inset, Radius, TOUCH } from '@/constants/theme';

type Props = {
  label: string;
  onPress: () => void;
  // Gewählt: Butter-Fläche mit Aubergine-Schrift (nie Inverse), sonst Karte mit Rand.
  selected?: boolean;
  // Chip eines gesetzten Filters: „×“ am Ende, Tippen entfernt den Filter („Bio entfernen“).
  removable?: boolean;
  // Zahl in Tomate hinter dem Namen: „Filter (2)“.
  count?: number;
  // Pfeil nach unten für eine Auswahl, die erst beim Tippen aufklappt („Alle Märkte ▾“).
  caret?: boolean;
  icon?: IconName;
  accessibilityLabel?: string;
};

const CLOSE: IconName = { ios: 'xmark', android: 'close', web: 'close' };
const CARET: IconName = { ios: 'chevron.down', android: 'keyboard_arrow_down', web: 'keyboard_arrow_down' };

// Der eine Chip-Stil der Listen-Seiten (Suche, Angebote, Kategorie, Markt). Tippfläche mindestens 48 dp.
export function FilterChip({ label, onPress, selected = false, removable, count, caret, icon, accessibilityLabel }: Props) {
  const active = selected || removable;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={removable ? undefined : { selected }}
      accessibilityLabel={accessibilityLabel ?? (removable ? `${label} entfernen` : undefined)}
      style={({ pressed }) => ({
        minHeight: TOUCH,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: Inset.chipH,
        borderRadius: Radius.pill,
        borderWidth: 1,
        borderColor: active ? Colors.butter : Colors.border,
        backgroundColor: active ? Colors.butter : pressed ? Colors.tile : Colors.card,
        opacity: pressed && active ? 0.85 : 1,
      })}>
      {icon ? <Icon name={icon} size={16} /> : null}
      <AppText weight="bold" size={13} numberOfLines={1} style={{ flexShrink: 1 }}>
        {label}
        {count ? <AppText weight="extrabold" size={13} color={Colors.priceText}>{` (${count})`}</AppText> : null}
      </AppText>
      {caret ? <Icon name={CARET} size={16} /> : null}
      {removable ? <Icon name={CLOSE} size={14} /> : null}
    </Pressable>
  );
}
