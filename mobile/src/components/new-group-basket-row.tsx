import { useRouter } from 'expo-router';

import { useLanguage } from '@/i18n/language';

import { Row } from '@/components/settings';
import type { Household, HouseholdLimit } from '@/lib/family';

export function groupBasketLimit(limit: HouseholdLimit | undefined, visibleCount: number) {
  const count = Math.max(visibleCount, limit?.lists ?? 0);
  const maximum = limit?.listLimit;
  return {
    full: maximum != null && count >= maximum,
    text: maximum != null
      ? `${count} von ${maximum} ${maximum === 1 ? 'Korb' : 'Körben'}${limit?.plus ? '' : ' · weitere Körbe mit Korblo Plus'}`
      : limit?.plus ? `${count} gemeinsame Körbe · unbegrenzt mit Korblo Plus` : undefined,
    fullText: limit?.plus ? 'Korbgrenze erreicht' : 'Weitere Körbe mit Korblo Plus',
  };
}

export function NewGroupBasketRow({ group, limit, count, label, disabled }: {
  group: Household; limit?: HouseholdLimit; count: number; label?: string; disabled?: boolean;
}) {
  const { t } = useLanguage();
  const router = useRouter();
  const { full, fullText } = groupBasketLimit(limit, count);
  return (
    <Row
      icon={{ ios: 'plus', android: 'add', web: 'add' }}
      label={label ?? t('basket.new')}
      subtitle={full ? `${group.name} · ${fullText}` : group.name}
      state={{ disabled: disabled || (full && Boolean(limit?.plus)) }}
      onPress={() => {
        if (full) router.push('/plus');
        else router.push({ pathname: '/gruppenkorb/[id]', params: { id: group.id } });
      }}
    />
  );
}
