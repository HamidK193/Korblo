import { router } from 'expo-router';
import { ActivityIndicator, View } from 'react-native';

import { groupKindLabel } from '@/i18n/catalog-labels';
import { useLanguage } from '@/i18n/language';

import { Group, Page, PrimaryButton, Row, SecondaryButton } from '@/components/settings';
import { EmptyState } from '@/components/system-states';
import { AppText } from '@/components/ui';
import { Colors, Spacing } from '@/constants/theme';
import { memberLimitText } from '@/lib/family';
import { useFamily } from '@/state/family-state';

// Familie & Gruppen: eigene Gruppen, neue Gruppe, mit Code beitreten.
export default function FamilyScreen() {
  const { t } = useLanguage();
  const { session, households, members, sharedLists, limits, loading } = useFamily();

  if (!session) {
    return (
      <Page>
        <EmptyState
          icon={{ ios: 'person.3.fill', android: 'group', web: 'group' }}
          title={t('intro.togetherTitle')}
          text={t('groups.intro')}>
          <View style={{ alignSelf: 'stretch', gap: Spacing.two }}>
            <PrimaryButton label={t('account.signIn')} onPress={() => router.push('/konto')} />
          </View>
        </EmptyState>
        <AppText size={12} color={Colors.textSecondary} style={{ textAlign: 'center' }}>
          {t('groups.copyGuest')}
        </AppText>
      </Page>
    );
  }

  return (
    <Page>
      {loading && households.length === 0 ? <ActivityIndicator color={Colors.primary} /> : null}

      {households.length > 0 ? (
        <Group title={t('groups.yours')}>
          {households.map((household, index) => {
            const count = members.filter((member) => member.householdId === household.id).length;
            const listCount = sharedLists.filter((list) => list.householdId === household.id).length;
            const limit = limits[household.id];
            const people = limit ? memberLimitText({ ...limit, members: count }, t) : t(count === 1 ? 'groups.member' : 'groups.members', { count });
            return (
              <Row
                key={household.id}
                label={`${household.emoji} ${household.name}`}
                subtitle={`${groupKindLabel(household.kind, t)} · ${people} · ${t(listCount === 1 ? 'groups.groupBasket' : 'groups.groupBaskets', { count: listCount })}`}
                last={index === households.length - 1}
                onPress={() => router.push({ pathname: '/familie/[id]', params: { id: household.id } })}
              />
            );
          })}
        </Group>
      ) : loading ? null : (
        <EmptyState icon={{ ios: 'person.3.fill', android: 'group', web: 'group' }} title={t('groups.empty')} text={t('groups.emptyHelp')} />
      )}

      <View style={{ gap: Spacing.two }}>
        <PrimaryButton label={t('groups.new')} onPress={() => router.push('/familie/neu')} />
        <SecondaryButton label={t('groups.manualCode')} onPress={() => router.push('/familie/beitreten')} />
      </View>

      <AppText size={13} color={Colors.textSecondary} style={{ textAlign: 'center' }}>
        {t('account.signedIn', { email: session.user.email ?? '' })}
      </AppText>
    </Page>
  );
}
