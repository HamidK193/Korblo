import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { Page, SecondaryButton } from '@/components/settings';
import { EmptyState } from '@/components/system-states';
import { AppText, Icon } from '@/components/ui';
import { Colors, Inset, Radius, Spacing, TOUCH } from '@/constants/theme';
import type { InboxItem } from '@/lib/inbox';
import { observedDateText } from '@/lib/observed-date';
import { useAlertsInbox } from '@/state/price-alerts-state';

function open(item: InboxItem) {
  if (item.kind === 'alarm' && item.productId) {
    router.push({ pathname: '/produkt/[id]', params: { id: item.productId } });
  } else {
    router.push('/angebote');
  }
}

// Benachrichtigungen: ausgeloeste Preisalarme und Wochenangebote, gelesen/ungelesen.
export default function InboxScreen() {
  // Lokale Treffer und Angebote (app-state) plus Treffer der Preisalarme im Konto.
  const { inbox, unreadCount, markRead: markInboxRead, dismiss: dismissInboxItem } = useAlertsInbox();

  return (
    <Page contentStyle={{ gap: Spacing.three }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <AppText size={13} color={Colors.textSecondary}>
          {unreadCount > 0 ? `${unreadCount} ungelesen` : 'Alles gelesen'}
        </AppText>
        {unreadCount > 0 ? (
          <Pressable onPress={() => markInboxRead(inbox.map((item) => item.id))} accessibilityRole="button" style={{ minHeight: TOUCH, justifyContent: 'center' }}>
            <AppText weight="bold" size={13} color={Colors.primary}>
              Alle als gelesen markieren
            </AppText>
          </Pressable>
        ) : null}
      </View>

      {inbox.length === 0 ? (
        <EmptyState
          title="Keine Mitteilungen"
          text="Hier erscheinen erreichte Wunschpreise deiner Preisalarme und neue Angebote in deinen Märkten.">
          <SecondaryButton label="Mitteilungen einstellen" onPress={() => router.push('/einstellungen/mitteilungen')} />
        </EmptyState>
      ) : null}

      {inbox.map((item) => {
        const openItem = () => {
          markInboxRead([item.id]);
          open(item);
        };
        return (
          // Eintrag und „Entfernen“ nebeneinander: Entfernen geht ohne langes Drücken, auch mit TalkBack.
          <View
            key={item.id}
            style={{
              flexDirection: 'row',
              alignItems: 'flex-start',
              borderRadius: Radius.large,
              borderWidth: 1,
              borderColor: item.read ? Colors.border : Colors.primarySoft,
              backgroundColor: item.read ? Colors.card : Colors.unread,
              overflow: 'hidden',
            }}>
            <Pressable
              onPress={openItem}
              onLongPress={() => dismissInboxItem(item.id)}
              accessibilityRole="button"
              accessibilityLabel={[item.read ? undefined : 'Ungelesen', item.title, item.text, `Stand ${observedDateText(item.date)}`].filter(Boolean).join(', ')}
              accessibilityActions={[{ name: 'activate' }, { name: 'delete', label: 'Entfernen' }]}
              onAccessibilityAction={(event) => {
                if (event.nativeEvent.actionName === 'delete') dismissInboxItem(item.id);
                else openItem();
              }}
              style={({ pressed }) => ({
                flex: 1,
                flexDirection: 'row',
                gap: Spacing.three,
                padding: Inset.row,
                paddingRight: 0,
                backgroundColor: pressed ? Colors.tile : 'transparent',
              })}>
              <View
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: Radius.medium,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: item.kind === 'alarm' ? Colors.greenSoft : Colors.primarySoft,
                }}>
                <Icon
                  name={
                    item.kind === 'alarm'
                      ? { ios: 'bell.badge.fill', android: 'notifications_active', web: 'notifications_active' }
                      : { ios: 'tag.fill', android: 'sell', web: 'sell' }
                  }
                  size={17}
                  color={item.kind === 'alarm' ? Colors.green : Colors.primary}
                />
              </View>
              <View style={{ flex: 1, gap: 3 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.two }}>
                  <AppText weight={item.read ? 'semibold' : 'extrabold'} size={15} style={{ flex: 1 }} numberOfLines={2}>
                    {item.title}
                  </AppText>
                  {item.read ? null : <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: Colors.primary }} />}
                </View>
                <AppText size={13} color={Colors.textSecondary}>
                  {item.text}
                </AppText>
                <AppText size={11} color={Colors.textSecondary}>
                  Stand: {observedDateText(item.date)}
                </AppText>
              </View>
            </Pressable>
            <Pressable
              onPress={() => dismissInboxItem(item.id)}
              accessibilityRole="button"
              accessibilityLabel={`${item.title} entfernen`}
              style={({ pressed }) => ({
                minWidth: TOUCH,
                minHeight: TOUCH,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: pressed ? Colors.tile : 'transparent',
              })}>
              <Icon name={{ ios: 'xmark', android: 'close', web: 'close' }} size={16} color={Colors.textSecondary} />
            </Pressable>
          </View>
        );
      })}

      {inbox.length > 0 ? (
        <AppText size={11} color={Colors.textSecondary}>
          Mit dem × entfernst du einen Eintrag. Preisalarme kommen auch als Mitteilung aufs Handy, wenn du sie unter
          Mitteilungen einstellen erlaubst.
        </AppText>
      ) : null}
    </Page>
  );
}
