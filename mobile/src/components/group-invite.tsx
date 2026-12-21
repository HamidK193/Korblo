import { router } from 'expo-router';
import { useState } from 'react';
import { Share } from 'react-native';

import { PlusRequiredNote } from '@/components/plus-required';
import { Row } from '@/components/settings';
import { AppText } from '@/components/ui';
import { Colors, Inset } from '@/constants/theme';
import { useLanguage } from '@/i18n/language';
import { createInvite, familyErrorText, inviteMessage, isGroupFull, isPlusRequiredError, PLUS_MEMBER_LIMIT, type Household, type HouseholdLimit } from '@/lib/family';

export function GroupInvite({ group, limit, memberCount, disabled, last }: {
  group: Household; limit?: HouseholdLimit; memberCount: number; disabled?: boolean; last?: boolean;
}) {
  const { t } = useLanguage();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ text: string; plus: boolean }>();

  if (isGroupFull(limit, memberCount)) {
    return limit && !limit.plus ? (
      <Row icon={{ ios: 'crown.fill', android: 'workspace_premium', web: 'workspace_premium' }}
        label={t('groups.full')} subtitle={t('groups.plusPeople', { count: PLUS_MEMBER_LIMIT })}
        last={last} onPress={() => router.push('/plus')} />
    ) : null;
  }

  const invite = async () => {
    if (busy) return;
    setBusy(true);
    setError(undefined);
    try {
      const code = await createInvite(group.id);
      await Share.share({ message: inviteMessage(group.name, code, t) });
    } catch (failure) {
      setError({ text: familyErrorText(failure), plus: isPlusRequiredError(failure) });
    }
    setBusy(false);
  };

  return (
    <>
      <Row icon={{ ios: 'person.badge.plus', android: 'person_add', web: 'person_add' }}
        label={t('groups.invite')} subtitle={t('groups.inviteHint')} last={last}
        onPress={busy || disabled ? undefined : () => void invite()} />
      {error?.plus ? <PlusRequiredNote text={error.text} /> : error ? (
        <AppText size={13} color={Colors.danger} accessibilityLiveRegion="polite" style={{ padding: Inset.row }}>{error.text}</AppText>
      ) : null}
    </>
  );
}
