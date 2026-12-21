import { View } from 'react-native';

import { openAppSettings, SecondaryButton } from '@/components/settings';
import { AppText } from '@/components/ui';
import { Colors, Inset, Radius, Spacing } from '@/constants/theme';
import { useLanguage } from '@/i18n/language';
import type { NotificationPermission } from '@/lib/alarm-notifications';

// Hinweis, wenn Preisalarme als Mitteilung kommen sollen, das Handy sie aber nicht erlaubt.
// undetermined: noch nie gefragt, ein Tippen fragt (auf Wunsch, nie beim Start); denied: nur noch über
// die Einstellungen des Handys. Die Treffer stehen in jedem Fall in der App unter „Mitteilungen“.
export function NotificationPermissionHint({ permission, onRequest }: { permission: NotificationPermission | undefined; onRequest: () => void }) {
  const { t } = useLanguage();
  if (permission !== 'undetermined' && permission !== 'denied') return null;
  const denied = permission === 'denied';
  return (
    <View style={{ backgroundColor: denied ? Colors.warningSoft : Colors.tile, borderRadius: Radius.large, padding: Inset.card, gap: Spacing.two }}>
      <AppText size={13} color={denied ? Colors.warningText : Colors.textSecondary}>
        {t(denied ? 'notifications.permissionOff' : 'notifications.permissionIntro')}
      </AppText>
      {denied ? (
        <SecondaryButton label={t('location.settings')} onPress={openAppSettings} />
      ) : (
        <SecondaryButton label={t('notifications.allow')} onPress={onRequest} />
      )}
    </View>
  );
}
