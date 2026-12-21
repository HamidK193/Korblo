import { randomUUID } from 'expo-crypto';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';

import { useLanguage } from '@/i18n/language';

import { PlusRequiredNote } from '@/components/plus-required';
import { inputStyle, PrimaryButton } from '@/components/settings';
import { SheetScroll } from '@/components/sheet';
import { SheetHeader } from '@/components/sheet-header';
import { AppText, AppTextInput } from '@/components/ui';
import { Colors, Spacing } from '@/constants/theme';
import { familyErrorText, isPlusRequiredError } from '@/lib/family';
import { useFamily } from '@/state/family-state';

export default function NewGroupBasketScreen() {
  const { t } = useLanguage();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { households, createGroupBasket } = useFamily();
  const group = households.find((item) => item.id === id);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ text: string; plus: boolean }>();
  const saving = useRef(false);
  const attempt = useRef<{ groupId: string; name: string; id: string } | undefined>(undefined);
  const focused = useRef(false);

  useFocusEffect(useCallback(() => {
    focused.current = true;
    return () => { focused.current = false; };
  }, []));

  const save = () => {
    const clean = name.trim();
    if (!group || !clean || saving.current) return;
    if (attempt.current?.groupId !== group.id || attempt.current.name !== clean) {
      attempt.current = { groupId: group.id, name: clean, id: randomUUID() };
    }
    saving.current = true;
    setBusy(true);
    setError(undefined);
    void createGroupBasket(group.id, clean, attempt.current.id)
      .then(() => {
        if (focused.current) router.dismissTo('/warenkorb');
      })
      .catch((failure: unknown) => setError({ text: familyErrorText(failure), plus: isPlusRequiredError(failure) }))
      .finally(() => {
        saving.current = false;
        setBusy(false);
      });
  };

  return (
    <SheetScroll contentContainerStyle={{ padding: Spacing.four, gap: Spacing.three, paddingBottom: Spacing.six }} keyboardShouldPersistTaps="handled">
      <SheetHeader title={t('basket.newShared')} onClose={() => {
        if (!saving.current) router.back();
      }} />
      {group ? (
        <>
          <AppText size={15}>{group.emoji} {group.name}</AppText>
          <AppTextInput
            accessibilityLabel={t('basket.name')}
            placeholder={t('basket.name')}
            placeholderTextColor={Colors.textSecondary}
            value={name}
            onChangeText={setName}
            editable={!busy}
            autoFocus
            maxLength={40}
            style={inputStyle()}
          />
          <PrimaryButton label={busy ? t('basket.creating') : t('basket.create')} disabled={busy || !name.trim()} onPress={save} />
          {error?.plus ? <PlusRequiredNote text={error.text} /> : error ? (
            <AppText accessibilityLiveRegion="polite" color={Colors.danger}>{error.text}</AppText>
          ) : null}
        </>
      ) : <AppText>{t('groups.noMembership')}</AppText>}
    </SheetScroll>
  );
}
