import { View } from 'react-native';

import { openAppSettings, SecondaryButton } from '@/components/settings';
import { AppText } from '@/components/ui';
import { Colors, Inset, Radius, Spacing } from '@/constants/theme';
import type { NotificationPermission } from '@/lib/alarm-notifications';

// Hinweis, wenn Preisalarme als Mitteilung kommen sollen, das Handy sie aber nicht erlaubt.
// undetermined: noch nie gefragt, ein Tippen fragt (auf Wunsch, nie beim Start); denied: nur noch über
// die Einstellungen des Handys. Die Treffer stehen in jedem Fall in der App unter „Mitteilungen“.
export function NotificationPermissionHint({ permission, onRequest }: { permission: NotificationPermission | undefined; onRequest: () => void }) {
  if (permission !== 'undetermined' && permission !== 'denied') return null;
  const denied = permission === 'denied';
  return (
    <View style={{ backgroundColor: denied ? Colors.warningSoft : Colors.tile, borderRadius: Radius.large, padding: Inset.card, gap: Spacing.two }}>
      <AppText size={13} color={denied ? Colors.warningText : Colors.textSecondary}>
        {denied
          ? 'Mitteilungen sind für Korblo ausgeschaltet. Erreichte Wunschpreise siehst du weiter in der App unter Mitteilungen.'
          : 'Damit erreichte Wunschpreise auch als Mitteilung auf dein Handy kommen, erlaube Korblo Mitteilungen.'}
      </AppText>
      {denied ? (
        <SecondaryButton label="Einstellungen öffnen" onPress={openAppSettings} />
      ) : (
        <SecondaryButton label="Mitteilungen erlauben" onPress={onRequest} />
      )}
    </View>
  );
}
