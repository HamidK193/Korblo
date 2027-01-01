import { Alert, Linking } from 'react-native';

import { CONTACT_EMAIL } from '@/constants/app';
import type { Translate } from '@/i18n/catalog';

export function openSupportMail(t: Translate, subject?: string) {
  const query = subject ? `?subject=${encodeURIComponent(subject)}` : '';
  void Linking.openURL(`mailto:${CONTACT_EMAIL}${query}`)
    .catch(() => Alert.alert(t('help.noMail'), t('help.writeUs', { email: CONTACT_EMAIL })));
}
