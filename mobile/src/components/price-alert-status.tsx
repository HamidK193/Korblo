import { View } from 'react-native';

import { PlusRequiredNote } from '@/components/plus-required';
import { AppText, Icon, ObservedDate, Pill } from '@/components/ui';
import { Colors, Inset, Radius, Spacing } from '@/constants/theme';
import { alertGoalText, type PriceAlert } from '@/lib/price-alerts';
import { formatEuro } from '@/lib/pricing';

export const PAUSED_TEXT = 'Ohne Plus prüft Korblo nur deine 3 ältesten Preisalarme. Mit Korblo Plus sind alle wieder aktiv.';

// Stand eines gespeicherten Alarms: Treffer, pausiert oder wartet. `compact` (Liste): bei „pausiert“
// ohne eigenen Plus-Knopf, den zeigt die Liste einmal darunter.
export function AlertStatus({ alert, suffix, compact }: { alert: PriceAlert; suffix: string; compact?: boolean }) {
  if (alert.paused) {
    return (
      <View style={{ gap: Spacing.two }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.two }}>
          <Pill tone="gray" label="pausiert" />
          <AppText size={12} color={Colors.textSecondary} style={{ flex: 1 }}>{alertGoalText(alert, suffix)}</AppText>
        </View>
        {compact ? null : <PlusRequiredNote text={PAUSED_TEXT} />}
      </View>
    );
  }
  if (alert.matchPrice !== undefined) {
    return (
      <View
        accessible
        accessibilityLabel={`Treffer: ${formatEuro(alert.matchPrice)}${suffix}${alert.matchRetailer ? ` bei ${alert.matchRetailer}` : ''}`}
        style={{ backgroundColor: Colors.greenSoft, borderRadius: Radius.large, padding: Inset.card, gap: 4 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.two }}>
          <Icon name={{ ios: 'bell.badge.fill', android: 'notifications_active', web: 'notifications_active' }} size={18} color={Colors.greenText} />
          <AppText weight="extrabold" size={15} color={Colors.greenText} style={{ flex: 1 }}>
            Treffer: {formatEuro(alert.matchPrice)}{suffix}{alert.matchRetailer ? ` bei ${alert.matchRetailer}` : ''}
          </AppText>
          {alert.matchObservedAt ? <ObservedDate observation={{ observedAt: alert.matchObservedAt, demo: false }} /> : null}
        </View>
        <AppText size={12} color={Colors.greenText}>{alertGoalText(alert, suffix)}</AppText>
      </View>
    );
  }
  return (
    <AppText size={13} color={Colors.textSecondary}>
      {alertGoalText(alert, suffix)} · noch kein Treffer
    </AppText>
  );
}
