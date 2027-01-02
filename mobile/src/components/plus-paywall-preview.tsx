import { useState } from 'react';
import { View } from 'react-native';

import { PlusCheckout, PlusTextAction } from '@/components/plus-checkout';
import { PlusPolicyLinks } from '@/components/plus-purchase';
import { AppText } from '@/components/ui';
import { Colors, Spacing } from '@/constants/theme';
import { useLanguage } from '@/i18n/language';
import { planKey, selectedPlusPlan, type PaywallPlan } from '@/lib/plus-paywall';

export function PlusPaywallPreview({ onLater, trial }: { onLater: () => void; trial: boolean }) {
  const { t, language } = useLanguage();
  const [selectedKey, setSelectedKey] = useState<string>();
  const [touchedStore, setTouchedStore] = useState(false);
  const money = new Intl.NumberFormat(language, { style: 'currency', currency: 'EUR' });
  const option = (period: PaywallPlan['period'], amountMicros: number): PaywallPlan => ({
    period, hasTrial: trial, price: money.format(amountMicros / 1_000_000),
    option: { id: period, storeProductId: `preview:${period}`, pricingPhases: [{ price: { amountMicros, currencyCode: 'EUR' } }] },
  });
  const plans = [option('month', 990_000), option('year', 9_990_000)];
  const selected = selectedPlusPlan(plans, selectedKey);
  return (
    <View style={{ gap: Spacing.two }}>
      <AppText size={13} weight="bold" color={Colors.warningText} style={{ marginBottom: Spacing.five }}>{t('purchase.preview')}</AppText>
      <PlusCheckout plans={plans} selected={selected} disabled={false}
        onSelect={(plan) => setSelectedKey(planKey(plan))} onPurchase={() => setTouchedStore(true)} />
      <PlusTextAction label={t('purchase.later')} onPress={onLater} />
      {touchedStore ? <AppText accessibilityLiveRegion="polite">{t('purchase.previewOnly')}</AppText> : null}
      <PlusTextAction label={t('purchase.restore')} onPress={() => setTouchedStore(true)} />
      <PlusPolicyLinks manage={() => setTouchedStore(true)} />
    </View>
  );
}
