import { NotificationPermissionHint } from '@/components/notification-hint';
import { Group, Page, ToggleRow } from '@/components/settings';
import { AppText } from '@/components/ui';
import { Colors } from '@/constants/theme';
import { requestNotificationPermission, useNotificationPermission } from '@/lib/alarm-notifications';
import { useAppState } from '@/state/app-state';
import { usePriceAlerts } from '@/state/price-alerts-state';

import { useLanguage } from '@/i18n/language';

// Nur Schalter mit Wirkung: Preisalarme (Mitteilung aufs Handy), Wochenangebote (Eingang) und Nachtruhe.
// „Preisänderungen im Korb“ und der Wochentag sind entfallen; die Felder bleiben im gespeicherten Zustand.
export default function NotificationSettingsScreen() {
  const { t } = useLanguage();
  const { notifications, updateNotifications, alarms } = useAppState();
  const { alerts } = usePriceAlerts();
  const [permission, setPermission] = useNotificationPermission();
  const hasAlarm = alarms.length > 0 || alerts.some((alert) => !alert.paused);
  const askPermission = () => {
    if (hasAlarm) void requestNotificationPermission().then(setPermission);
  };

  return (
    <Page>
      <AppText size={14} color={Colors.textSecondary}>
        {t('notifications.foreground')}
      </AppText>

      <Group title={t('profile.notifications')}>
        <ToggleRow
          icon={{ ios: 'bell.fill', android: 'notifications', web: 'notifications' }}
          tint={Colors.tintRed}
          label={t('alerts.list')}
          subtitle={t('notifications.targetReached')}
          value={notifications.priceAlerts}
          onValueChange={(value) => {
            updateNotifications({ priceAlerts: value });
            if (value) askPermission();
          }}
        />
        <ToggleRow
          icon={{ ios: 'newspaper.fill', android: 'newspaper', web: 'newspaper' }}
          tint={Colors.tintBlue}
          label={t('notifications.weekly')}
          subtitle={t('notifications.weeklyHelp')}
          value={notifications.weeklyOffers}
          onValueChange={(value) => updateNotifications({ weeklyOffers: value })}
          last
        />
      </Group>

      {notifications.priceAlerts && hasAlarm ? <NotificationPermissionHint permission={permission} onRequest={askPermission} /> : null}

      <Group title={t('notifications.quiet')} footer={t('notifications.quietHelp')}>
        <ToggleRow
          icon={{ ios: 'moon.fill', android: 'bedtime', web: 'bedtime' }}
          tint={Colors.tintViolet}
          label={t('notifications.night')}
          subtitle={t('notifications.hours')}
          value={notifications.quietHours}
          onValueChange={(value) => updateNotifications({ quietHours: value })}
          last
        />
      </Group>
    </Page>
  );
}
