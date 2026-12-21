import { useRouter } from 'expo-router';
import { Pressable, View } from 'react-native';

import { useLanguage } from '@/i18n/language';

import { GroupInvite } from '@/components/group-invite';
import { groupBasketLimit, NewGroupBasketRow } from '@/components/new-group-basket-row';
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

export default function ListsScreen() {
  const { t } = useLanguage();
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
    <BasketRow key={list.id} basket={list} active={list.id === activeListId}
      detail={[t(list.lines.length === 1 ? 'common.item' : 'common.items', { count: list.lines.length }), detail].filter(Boolean).join(' · ')}
      onEdit={() => router.push({ pathname: '/liste-bearbeiten', params: { id: list.id } })}
      onSelect={() => {
        setActiveList(list.id);
        router.dismissTo('/warenkorb');
      }}
      onCopy={list.lines.length > 0 ? () => {
        copyForShopping(list.id);
        router.dismissTo('/warenkorb');
      } : undefined} />
  );

  const groupCard = (group: Household) => {
    const groupMembers = members.filter((member) => member.householdId === group.id);
    const names = groupMembers.filter((member) => member.userId !== session?.user.id).map((member) => member.displayName);
    const linked = lists.filter((list) => groupOf(list) === group.id);
    const remoteOnly = sharedLists.filter((shared) => shared.householdId === group.id
      && !linked.some((list) => list.shared?.listId === shared.id));
    const total = linked.length + remoteOnly.length;
    return (
      <Group key={group.id} footer={groupBasketLimit(limits[group.id], total).text}>
        <Row icon={{ ios: 'person.2', android: 'group', web: 'group' }}
          label={`${group.emoji} ${group.name}`} subtitle={`${t(groupMembers.length === 1 ? 'groups.member' : 'groups.members', { count: groupMembers.length })} · ${t(total === 1 ? 'basket.sharedOne' : 'basket.sharedMany', { count: total })}`}
          onPress={() => router.push({ pathname: '/familie/[id]', params: { id: group.id } })} />
        {linked.map((list) => row(list,
          [group.name, names.length ? sharedWithText(names, group, t) : undefined, isReadOnly(list) ? 'Nur lesen' : undefined].filter(Boolean).join(' · ')))}
        {remoteOnly.map((shared) => (
          <BasketRow key={shared.id} basket={shared} detail={`${t('basket.remote')} · ${group.name}`}
            onSelect={() => void openSharedList(shared).then(() => router.dismissTo('/warenkorb'))} />
        ))}
        <NewGroupBasketRow group={group} limit={limits[group.id]} count={total} />
        <GroupInvite group={group} limit={limits[group.id]} memberCount={groupMembers.length} last />
      </Group>
    );
  };

  return (
    <SheetScroll contentContainerStyle={{ padding: Spacing.four, gap: Spacing.three, paddingBottom: Spacing.six }}>
      <SheetHeader title={t('profile.baskets')} />
      <Group title={t('basket.own')} footer={session ? undefined : t('basket.local')}>
        <Row label={t('basket.new')} icon={{ ios: 'plus', android: 'add', web: 'add' }}
          last={!own.length} onPress={() => router.push('/liste-bearbeiten')} />
        {own.map((list) => row(list))}
      </Group>

      <Kicker>{t('basket.shared').toUpperCase()}</Kicker>
      {groups.map(groupCard)}
      {otherShared.length ? <Group>{otherShared.map((list) => row(list, 'Geteilter Korb'))}</Group> : null}
      {!groups.length ? (
        <SecondaryButton label={t('intro.togetherTitle')} onPress={() => openShareSheet(activeListId)} />
      ) : null}
      <SecondaryButton label={t('groups.manualCode')} onPress={() => router.push('/familie/beitreten')} />
    </SheetScroll>
  );
}

function BasketRow({ basket, active = false, detail, onSelect, onEdit, onCopy }: {
  basket: Pick<ShoppingList, 'name' | 'emoji'>;
  active?: boolean;
  detail: string;
  onSelect: () => void;
  onEdit?: () => void;
  onCopy?: () => void;
}) {
  const { t } = useLanguage();
  return (
    <View style={{ paddingHorizontal: Inset.row, borderTopWidth: 1, borderTopColor: Colors.border,
      backgroundColor: active ? Colors.primarySoft : Colors.card }}>
      <Pressable onPress={onSelect} accessibilityRole="button" accessibilityState={{ selected: active }}
        accessibilityHint={t('basket.openHint')}
        style={{ minHeight: TOUCH, flexDirection: 'row', alignItems: 'center', gap: Spacing.two, paddingVertical: Spacing.two }}>
        <AppText size={22} accessibilityElementsHidden importantForAccessibility="no">{basket.emoji}</AppText>
        <View style={{ flex: 1 }}>
          <AppText weight="bold" size={16}>{basket.name}</AppText>
          <AppText size={12} color={Colors.textSecondary}>{detail}</AppText>
        </View>
        {active ? <Icon name={{ ios: 'checkmark', android: 'check', web: 'check' }} size={16} color={Colors.primary} /> : null}
        <Icon name={{ ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }} size={16} color={Colors.chevron} />
      </Pressable>
      {onEdit || onCopy ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two }}>
          {onEdit ? (
            <Pressable onPress={onEdit} accessibilityRole="button" accessibilityLabel={t('basket.edit', { name: basket.name })}
              style={{ minWidth: TOUCH, minHeight: TOUCH, alignItems: 'flex-start', justifyContent: 'center' }}>
              <Icon name={{ ios: 'pencil', android: 'edit', web: 'edit' }} size={20} color={Colors.textSecondary} />
            </Pressable>
          ) : null}
          {onCopy ? (
            <Pressable onPress={onCopy} accessibilityRole="button" accessibilityLabel={t('basket.copyShopping', { name: basket.name })}
              accessibilityHint={t('basket.copyHint')}
              style={{ minHeight: TOUCH, alignSelf: 'flex-start', justifyContent: 'center' }}>
              <AppText weight="bold" size={13} color={Colors.primary}>{t('basket.copy')}</AppText>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}
