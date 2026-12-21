import { useState } from 'react';

import { Group, Page, Row } from '@/components/settings';
import { AppText, Icon } from '@/components/ui';
import { Colors } from '@/constants/theme';
import type { LanguagePreference } from '@/i18n/catalog';
import { useLanguage } from '@/i18n/language';

export default function LanguageScreen() {
  const { preference, setPreference, t } = useLanguage();
  const [failed, setFailed] = useState(false);
  const options: { value: LanguagePreference; label: string }[] = [
    { value: 'system', label: t('language.system') },
    { value: 'de', label: 'Deutsch' },
    { value: 'en', label: 'English' },
    { value: 'tr', label: 'Türkçe' },
  ];

  return (
    <Page>
      <AppText color={Colors.textSecondary}>{t('language.preview')}</AppText>
      <Group title={t('language.title')} accessibilityRole="radiogroup" footer={t('language.systemHelp')}>
        {options.map(({ value, label }, index) => (
          <Row key={value} label={label} role="radio" state={{ checked: preference === value }}
            right={<Icon name={preference === value
              ? { ios: 'checkmark.circle.fill', android: 'radio_button_checked', web: 'radio_button_checked' }
              : { ios: 'circle', android: 'radio_button_unchecked', web: 'radio_button_unchecked' }}
              color={preference === value ? Colors.primary : Colors.textSecondary} />}
            last={index === options.length - 1} onPress={() => {
              setFailed(false);
              void setPreference(value).catch(() => setFailed(true));
            }} />
        ))}
      </Group>
      {failed ? <AppText accessibilityLiveRegion="polite" color={Colors.danger}>{t('common.error')}</AppText> : null}
    </Page>
  );
}
