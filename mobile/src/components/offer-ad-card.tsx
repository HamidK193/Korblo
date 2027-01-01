import { View } from 'react-native';

import { SecondaryButton } from '@/components/settings';
import { AppText, Card, SupportingText } from '@/components/ui';
import { Colors, Spacing } from '@/constants/theme';
import { useLanguage } from '@/i18n/language';
import type { OfferAd } from '@/lib/offer-ad';
import { openSupportMail } from '@/lib/support';

export function OfferAdCard({ ad }: { ad: OfferAd }) {
  const { t } = useLanguage();
  const preview = ad.kind === 'preview';

  return (
    <Card style={{ gap: Spacing.three }}>
      <View style={{ gap: Spacing.one }}>
        <AppText size={13} weight="bold" color={Colors.textSecondary}>
          {t(preview ? 'offers.ad.previewLabel' : 'offers.ad.label')}
        </AppText>
        <AppText size={17} weight="bold" accessibilityRole="header">
          {preview ? t('offers.ad.exampleAdvertiser') : ad.advertiser}
        </AppText>
        <AppText>{preview ? t('offers.ad.exampleMessage') : ad.message}</AppText>
      </View>
      <SupportingText>{t(preview ? 'offers.ad.exampleReason' : 'offers.ad.reason')}</SupportingText>
      <SecondaryButton label={t('offers.ad.report')}
        onPress={() => openSupportMail(t, t('offers.ad.reportSubject', { id: ad.id }))} />
    </Card>
  );
}
