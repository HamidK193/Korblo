import { NotificationPermissionHint } from '@/components/notification-hint';
import { Group, Page, ToggleRow } from '@/components/settings';
import { AppText } from '@/components/ui';
import { Colors } from '@/constants/theme';
import { requestNotificationPermission, useNotificationPermission } from '@/lib/alarm-notifications';
import { useAppState } from '@/state/app-state';
import { usePriceAlerts } from '@/state/price-alerts-state';

// Nur Schalter mit Wirkung: Preisalarme (Mitteilung aufs Handy), Wochenangebote (Eingang) und Nachtruhe.
// „Preisänderungen im Korb“ und der Wochentag sind entfallen; die Felder bleiben im gespeicherten Zustand.
export default function NotificationSettingsScreen() {
  const { notifications, updateNotifications, alarms } = useAppState();
  const { signedIn, alerts } = usePriceAlerts();
  const [permission, setPermission] = useNotificationPermission();
  const hasAlarm = signedIn ? alerts.some((alert) => !alert.paused) : alarms.length > 0;
  const askPermission = () => {
    if (hasAlarm) void requestNotificationPermission().then(setPermission);
  };

  return (
    <Page>
      <AppText size={14} color={Colors.textSecondary}>
        Korblo prüft Preisalarme beim Öffnen der App, nicht im Hintergrund.
      </AppText>

      <Group title="Mitteilungen">
        <ToggleRow
          icon={{ ios: 'bell.fill', android: 'notifications', web: 'notifications' }}
          tint={Colors.tintRed}
          label="Preisalarme"
          subtitle="Wenn ein Wunschpreis erreicht ist"
          value={notifications.priceAlerts}
          onValueChange={(value) => {
            updateNotifications({ priceAlerts: value });
            if (value) askPermission();
          }}
        />
        <ToggleRow
          icon={{ ios: 'newspaper.fill', android: 'newspaper', web: 'newspaper' }}
          tint={Colors.tintBlue}
          label="Neue Wochenangebote"
          subtitle="Neue Angebote deiner Märkte im Eingang"
          value={notifications.weeklyOffers}
          onValueChange={(value) => updateNotifications({ weeklyOffers: value })}
          last
        />
      </Group>

      {notifications.priceAlerts && hasAlarm ? <NotificationPermissionHint permission={permission} onRequest={askPermission} /> : null}

      <Group title="Ruhezeiten" footer="Zwischen 22:00 und 07:00 Uhr bleibt dein Handy still.">
        <ToggleRow
          icon={{ ios: 'moon.fill', android: 'bedtime', web: 'bedtime' }}
          tint={Colors.tintViolet}
          label="Nachtruhe"
          subtitle="22:00 – 07:00 Uhr"
          value={notifications.quietHours}
          onValueChange={(value) => updateNotifications({ quietHours: value })}
          last
        />
      </Group>
    </Page>
  );
}
