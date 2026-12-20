import { useRouter } from 'expo-router';
import { Pressable, View } from 'react-native';

import { GroupInvite } from '@/components/group-invite';
import { Group, Row, SecondaryButton } from '@/components/settings';
import { openShareSheet } from '@/components/shared-basket';
import { SheetScroll } from '@/components/sheet';
import { SheetHeader } from '@/components/sheet-header';
import { AppText, Icon, Kicker } from '@/components/ui';
import { Colors, Inset, Spacing, TOUCH } from '@/constants/theme';
import { listRoute } from '@/lib/cloud-lists';
import { sharedWithText, type Household } from '@/lib/family';
import { useAppState, type ShoppingList } from '@/state/app-state';
import { useFamily } from '@/state/family-state';

const articleCount = (count: number) => `${count} Artikel`;

export default function ListsScreen() {
  const router = useRouter();
  const { lists, activeListId, setActiveList, copyForShopping } = useAppState();
  const { session, households, members, sharedLists, limits, isReadOnly, personalHouseholdId, openSharedList } = useFamily();
  const groups = session ? households : [];

  const groupOf = (list: ShoppingList) => session && listRoute(list, personalHouseholdId) === 'group'
    && (!list.shared?.owner || list.shared.owner === session.user.id) ? list.shared?.householdId : undefined;
  const own = lists.filter((list) => !groupOf(list));
  const groupIds = new Set(groups.map((group) => group.id));
  const otherShared = lists.filter((list) => {
    const groupId = groupOf(list);
    return groupId && !groupIds.has(groupId);
  });

  const row = (list: ShoppingList, detail?: string) => (
    <BasketRow key={list.id} list={list} active={list.id === activeListId} detail={detail}
      onSelect={() => {
        setActiveList(list.id);
        router.dismissTo('/warenkorb');
      }}
      onCopy={() => {
        copyForShopping(list.id);
        router.dismissTo('/warenkorb');
      }} />
  );

  const groupCard = (group: Household) => {
    const groupMembers = members.filter((member) => member.householdId === group.id);
    const names = groupMembers.filter((member) => member.userId !== session?.user.id).map((member) => member.displayName);
    const linked = lists.filter((list) => groupOf(list) === group.id);
    const remoteOnly = sharedLists.filter((shared) => shared.householdId === group.id
      && !linked.some((list) => list.shared?.listId === shared.id));
    const total = linked.length + remoteOnly.length;
    return (
      <Group key={group.id}>
        <Row label={`${group.emoji} ${group.name}`} subtitle={`${groupMembers.length} ${groupMembers.length === 1 ? 'Mitglied' : 'Mitglieder'} · ${total} ${total === 1 ? 'gemeinsamer Korb' : 'gemeinsame Körbe'}`}
          onPress={() => router.push({ pathname: '/familie/[id]', params: { id: group.id } })} />
        {linked.map((list) => row(list,
          [group.name, names.length ? sharedWithText(names) : undefined, isReadOnly(list) ? 'Nur lesen' : undefined].filter(Boolean).join(' · ')))}
        {remoteOnly.map((shared) => (
          <Row key={shared.id} label={`${shared.emoji} ${shared.name}`} subtitle={`Noch nicht auf diesem Gerät · ${group.name}`}
            onPress={() => void openSharedList(shared).then(() => router.dismissTo('/warenkorb'))} />
        ))}
        <GroupInvite group={group} limit={limits[group.id]} memberCount={groupMembers.length} last />
      </Group>
    );
  };

  return (
    <SheetScroll contentContainerStyle={{ padding: Spacing.four, gap: Spacing.three, paddingBottom: Spacing.six }}>
      <SheetHeader title="Körbe verwalten" />
      <Group title="Eigene Körbe" footer={session ? undefined : 'Eigene Körbe bleiben auf diesem Gerät.'}>
        <Row label="Neuer Korb" icon={{ ios: 'plus', android: 'add', web: 'add' }}
          last={!own.length} onPress={() => router.push('/liste-bearbeiten')} />
        {own.map((list) => row(list))}
      </Group>

      <Kicker>GEMEINSAME KÖRBE</Kicker>
      {groups.map(groupCard)}
      {otherShared.length ? <Group>{otherShared.map((list) => row(list, 'Geteilter Korb'))}</Group> : null}
      {!groups.length ? (
        <SecondaryButton label="Gemeinsam einkaufen" onPress={() => openShareSheet(activeListId)} />
      ) : null}
      <SecondaryButton label="Einladungscode eingeben" onPress={() => router.push('/familie/beitreten')} />
    </SheetScroll>
  );
}

function BasketRow({ list, active, detail, onSelect, onCopy }: {
  list: ShoppingList; active: boolean; detail?: string; onSelect: () => void; onCopy: () => void;
}) {
  const router = useRouter();
  const count = list.lines.length;
  return (
    <View style={{ paddingHorizontal: Inset.row, borderTopWidth: 1, borderTopColor: Colors.border,
      backgroundColor: active ? Colors.primarySoft : Colors.card }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.two }}>
        <Pressable onPress={onSelect} accessibilityRole="button" accessibilityState={{ selected: active }}
          style={{ flex: 1, minHeight: TOUCH, flexDirection: 'row', alignItems: 'center', gap: Spacing.two, paddingVertical: Spacing.one }}>
          <AppText size={22} accessibilityElementsHidden importantForAccessibility="no">{list.emoji}</AppText>
          <View style={{ flex: 1 }}>
            <AppText weight="bold" size={16}>{list.name}</AppText>
            <AppText size={12} color={Colors.textSecondary}>{[articleCount(count), detail].filter(Boolean).join(' · ')}</AppText>
          </View>
          {active ? <Icon name={{ ios: 'checkmark', android: 'check', web: 'check' }} size={16} color={Colors.primary} /> : null}
        </Pressable>
        <Pressable onPress={() => router.push({ pathname: '/liste-bearbeiten', params: { id: list.id } })}
          accessibilityRole="button" accessibilityLabel={`${list.name} bearbeiten`}
          style={{ minWidth: TOUCH, minHeight: TOUCH, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name={{ ios: 'pencil', android: 'edit', web: 'edit' }} size={20} color={Colors.textSecondary} />
        </Pressable>
      </View>
      {count > 0 ? (
        <Pressable onPress={onCopy} accessibilityRole="button" accessibilityLabel={`Für Einkauf kopieren, ${list.name}`}
          accessibilityHint="Öffnet eine Kopie mit denselben Artikeln und Mengen"
          style={{ minHeight: TOUCH, alignSelf: 'flex-start', justifyContent: 'center' }}>
          <AppText weight="bold" size={13} color={Colors.primary}>Für Einkauf kopieren</AppText>
        </Pressable>
      ) : null}
    </View>
  );
}
