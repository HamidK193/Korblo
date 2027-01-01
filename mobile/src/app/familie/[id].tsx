import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { Alert, View } from 'react-native';

import { groupKindLabel } from '@/i18n/catalog-labels';
import { useLanguage } from '@/i18n/language';

import { GroupInvite } from '@/components/group-invite';
import { groupBasketLimit, NewGroupBasketRow } from '@/components/new-group-basket-row';
import { PlusRequiredNote } from '@/components/plus-required';
import { Group, Page, Row, SecondaryButton } from '@/components/settings';
import { AppText } from '@/components/ui';
import { Colors, Spacing } from '@/constants/theme';
import { listRoute } from '@/lib/cloud-lists';
import {
  familyErrorText,
  isGroupFull,
  isPlusRequiredError,
  isReadOnlyList,
  memberLimitText,
  PLUS_MEMBER_LIMIT,
  READ_ONLY_LIST_TEXT,
} from '@/lib/family';
import { useAppState } from '@/state/app-state';
import { useFamily } from '@/state/family-state';

// Gruppe: Mitglieder, Einladen, gemeinsame Listen, Verlassen.
export default function GroupScreen() {
  const { t } = useLanguage();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { households, members, sharedLists, limits, session, personalHouseholdId, leaveGroup, shareListWithGroup, openSharedList } = useFamily();
  const { lists } = useAppState();
  const [busy, setBusy] = useState(false);
  const running = useRef(false);
  const [error, setError] = useState<{ text: string; plus: boolean } | undefined>();
  // Auswahl „Welchen Korb teilen?“ auf der Seite statt im Dialog: Android-Dialoge zeigen höchstens drei
  // Knöpfe, bei mehr Körben fehlte dort „Abbrechen“.
  const [picking, setPicking] = useState(false);
  const household = households.find((item) => item.id === id);

  if (!household) {
    return (
      <Page>
        <AppText>{t('groups.noMembership')}</AppText>
      </Page>
    );
  }

  const groupMembers = members.filter((member) => member.householdId === household.id);
  // Grenzen vom Server (fehlen sie, gilt die Plus-Grenze von 6 wie bisher).
  const limit = limits[household.id];
  const full = isGroupFull(limit, groupMembers.length);
  const groupLists = sharedLists.filter((list) => list.householdId === household.id);
  const { full: listsFull, text: listLimitText, fullText } = groupBasketLimit(limit, groupLists.length);
  // Eigene Listen (auf dem Gerät oder im Konto) lassen sich teilen; Gruppenlisten nicht noch einmal.
  const unsharedLists = lists.filter((list) => listRoute(list, personalHouseholdId) !== 'group');

  const run = async (action: () => Promise<void>) => {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setError(undefined);
    try {
      await action();
    } catch (failure) {
      setError({ text: familyErrorText(failure), plus: isPlusRequiredError(failure) });
    } finally {
      running.current = false;
      setBusy(false);
    }
  };

  const shareList = (list: (typeof unsharedLists)[number]) => {
    setPicking(false);
    void run(() => shareListWithGroup(list, household.id));
  };

  const leave = () =>
    Alert.alert(`„${household.name}“ verlassen?`, 'Geteilte Körbe bleiben als eigene Körbe erhalten.', [
      { text: 'Abbrechen', style: 'cancel' },
      {
        text: 'Verlassen',
        style: 'destructive',
        onPress: () =>
          run(async () => {
            await leaveGroup(household.id);
            router.back();
          }),
      },
    ]);

  return (
    <Page>
      <Stack.Screen options={{ title: `${household.emoji} ${household.name}` }} />
      <AppText size={14} color={Colors.textSecondary}>
        {groupKindLabel(household.kind, t)} · {limit ? memberLimitText({ ...limit, members: groupMembers.length }, t) : `bis zu ${PLUS_MEMBER_LIMIT} Personen`}
      </AppText>

      <Group title={t('basket.shared')} footer={listLimitText}>
        {groupLists.map((list) => {
          const local = lists.find((item) => item.shared?.listId === list.id);
          const readOnly = isReadOnlyList(limit, list.id);
          return (
            <Row
              key={list.id}
              label={`${list.emoji} ${list.name}`}
              subtitle={[local ? `${local.lines.length} Artikel` : t('basket.remote'), readOnly ? READ_ONLY_LIST_TEXT : undefined].filter(Boolean).join(' · ')}
              onPress={() =>
                run(async () => {
                  await openSharedList(list);
                  router.dismissTo('/warenkorb');
                })
              }
            />
          );
        })}
        <NewGroupBasketRow group={household} limit={limit} count={groupLists.length} label={t('basket.newShared')} disabled={busy} />
        <Row
          icon={{ ios: 'plus', android: 'add', web: 'add' }}
          label="Eigenen Korb teilen"
          subtitle={unsharedLists.length === 0
            ? 'Alle Körbe sind schon geteilt'
            : listsFull
              ? fullText
              : undefined}
          last
          onPress={busy || unsharedLists.length === 0 ? undefined : () => setPicking(!picking)}
        />
      </Group>

      {picking ? (
        <Group title="Welchen Korb teilen?" footer="Alle in der Gruppe sehen und bearbeiten ihn danach live.">
          {unsharedLists.map((list) => (
            <Row key={list.id} label={`${list.emoji} ${list.name}`} subtitle={`${list.lines.length} Artikel`}
              onPress={busy ? undefined : () => shareList(list)} />
          ))}
          <Row label="Abbrechen" last onPress={() => setPicking(false)} />
        </Group>
      ) : null}

      {error?.plus ? (
        <PlusRequiredNote text={error.text} />
      ) : error ? (
        <AppText size={13} color={Colors.danger}>
          {error.text}
        </AppText>
      ) : null}

      <Group title={`Mitglieder (${groupMembers.length})`}>
        {groupMembers.map((member, index) => (
          <Row
            key={member.userId}
            label={member.userId === session?.user.id ? `${member.displayName} (du)` : member.displayName}
            badge={member.role === 'admin' ? 'Admin' : undefined}
            last={index === groupMembers.length - 1 && full && Boolean(limit?.plus || !limit)}
          />
        ))}
        <GroupInvite group={household} limit={limit} memberCount={groupMembers.length} disabled={busy} last />
      </Group>

      <View style={{ gap: Spacing.two }}>
        <SecondaryButton label="Gruppe verlassen" onPress={leave} />
      </View>
    </Page>
  );
}
