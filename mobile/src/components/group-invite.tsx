import { router } from 'expo-router';
import { useState } from 'react';
import { Share } from 'react-native';

import { PlusRequiredNote } from '@/components/plus-required';
import { Row } from '@/components/settings';
import { AppText } from '@/components/ui';
import { Colors, Inset } from '@/constants/theme';
import { createInvite, familyErrorText, inviteMessage, isGroupFull, isPlusRequiredError, PLUS_MEMBER_LIMIT, type Household, type HouseholdLimit } from '@/lib/family';

export function GroupInvite({ group, limit, memberCount, disabled, last }: {
  group: Household; limit?: HouseholdLimit; memberCount: number; disabled?: boolean; last?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ text: string; plus: boolean }>();

  if (isGroupFull(limit, memberCount)) {
    return limit && !limit.plus ? (
      <Row icon={{ ios: 'crown.fill', android: 'workspace_premium', web: 'workspace_premium' }}
        label="Gruppe ist voll" subtitle={`Bis ${PLUS_MEMBER_LIMIT} Personen mit Korblo Plus`}
        last={last} onPress={() => router.push('/plus')} />
    ) : null;
  }

  const invite = async () => {
    if (busy) return;
    setBusy(true);
    setError(undefined);
    try {
      const code = await createInvite(group.id);
      await Share.share({ message: inviteMessage(group.name, code) });
    } catch (failure) {
      setError({ text: familyErrorText(failure), plus: isPlusRequiredError(failure) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Row icon={{ ios: 'person.badge.plus', android: 'person_add', web: 'person_add' }}
        label="Mitglied einladen" subtitle="Link per Nachricht teilen" last={last}
        onPress={busy || disabled ? undefined : () => void invite()} />
      {error?.plus ? <PlusRequiredNote text={error.text} /> : error ? (
        <AppText size={13} color={Colors.danger} accessibilityLiveRegion="polite" style={{ padding: Inset.row }}>{error.text}</AppText>
      ) : null}
    </>
  );
}
