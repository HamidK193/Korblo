import { View } from 'react-native';

import { useLanguage } from '@/i18n/language';

import { PlusRequiredNote } from '@/components/plus-required';
import { AppText, Icon, ObservedDate, Pill } from '@/components/ui';
import { Colors, Inset, Radius, Spacing } from '@/constants/theme';
import { alertGoalText, alertPriceAtStore, type PriceAlert } from '@/lib/price-alerts';

// Stand eines gespeicherten Alarms: Treffer, pausiert oder wartet. `compact` (Liste): bei „pausiert“
// ohne eigenen Plus-Knopf, den zeigt die Liste einmal darunter.
export function AlertStatus({ alert, suffix, compact }: { alert: PriceAlert; suffix: string; compact?: boolean }) {
  const { t } = useLanguage();
  if (alert.paused) {
    return (
      <View style={{ gap: Spacing.two }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.two }}>
          <Pill tone="gray" label={t('alerts.paused')} />
          <AppText size={12} color={Colors.textSecondary} style={{ flex: 1 }}>{alertGoalText(alert, suffix, t)}</AppText>
        </View>
        {compact ? null : <PlusRequiredNote text={t('alerts.pausedHelp')} />}
      </View>
    );
  }
  if (alert.matchPrice !== undefined) {
    const match = t('alerts.match', { price: alertPriceAtStore(t, alert.matchPrice, suffix, alert.matchRetailer) });
    return (
      <View
        accessible
        accessibilityLabel={match}
        style={{ backgroundColor: Colors.greenSoft, borderRadius: Radius.large, padding: Inset.card, gap: 4 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.two }}>
          <Icon name={{ ios: 'bell.badge.fill', android: 'notifications_active', web: 'notifications_active' }} size={18} color={Colors.greenText} />
          <AppText weight="extrabold" size={15} color={Colors.greenText} style={{ flex: 1 }}>
            {match}
          </AppText>
          {alert.matchObservedAt ? <ObservedDate observation={{ observedAt: alert.matchObservedAt, demo: false }} /> : null}
        </View>
        <AppText size={12} color={Colors.greenText}>{alertGoalText(alert, suffix, t)}</AppText>
      </View>
    );
  }
  return (
    <AppText size={13} color={Colors.textSecondary}>
      {t('alerts.waiting', { goal: alertGoalText(alert, suffix, t) })}
    </AppText>
  );
}
