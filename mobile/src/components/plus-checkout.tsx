import { Pressable, useWindowDimensions, View } from 'react-native';

import { AppText } from '@/components/ui';
import { activeColorScheme, Colors, Spacing, TOUCH } from '@/constants/theme';
import { useLanguage } from '@/i18n/language';
import { annualPriceDetails, planKey, type PaywallPlan } from '@/lib/plus-paywall';

export function PlusAction({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) {
  const dark = activeColorScheme() === 'dark';
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityState={{ disabled }}
      style={({ pressed }) => ({
        alignItems: 'center', justifyContent: 'center', minHeight: 52, borderRadius: 28,
        paddingHorizontal: 20, paddingVertical: 12, opacity: disabled ? 0.6 : 1,
        backgroundColor: dark ? (pressed ? '#694B7F' : '#513666') : (pressed ? '#493356' : '#2D1B3D'),
      })}>
      <AppText size={17} weight="bold" color="#FFF3E6" maxFontSizeMultiplier={0} style={{ textAlign: 'center' }}>{label}</AppText>
    </Pressable>
  );
}

export function PlusTextAction({ label, onPress, link, disabled }: { label: string; onPress: () => void; link?: boolean; disabled?: boolean }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole={link ? 'link' : 'button'} accessibilityState={{ disabled }}
      style={({ pressed }) => ({
        alignItems: 'center', justifyContent: 'center', minHeight: TOUCH, paddingHorizontal: 8, opacity: pressed || disabled ? 0.6 : 1,
      })}>
      <AppText size={14} weight="semibold" color={Colors.textSecondary} maxFontSizeMultiplier={0} style={{ textAlign: 'center' }}>{label}</AppText>
    </Pressable>
  );
}

export function PlusCheckout({ plans, selected, disabled, onSelect, onPurchase }: {
  plans: readonly PaywallPlan[]; selected: PaywallPlan; disabled: boolean;
  onSelect: (plan: PaywallPlan) => void; onPurchase: () => void;
}) {
  const { t, language } = useLanguage();
  const { width } = useWindowDimensions();
  const compact = width < 360;
  const { monthlyEquivalent, saving } = annualPriceDetails(plans, language);
  const priceLabel = (plan: PaywallPlan) => t(plan.period === 'year' ? 'purchase.yearPrice' : 'purchase.monthPrice', { price: plan.price });
  const yearly = plans.find(({ period }) => period === 'year');
  const monthly = plans.find(({ period }) => period === 'month');
  const differentTrials = yearly && monthly && yearly.hasTrial !== monthly.hasTrial;
  const fullPrice = priceLabel(selected);
  return (
    <View style={{ gap: Spacing.four }}>
      <View accessibilityRole="radiogroup" accessibilityLabel={t('purchase.plan')} style={{ gap: Spacing.four }}>
        {[yearly, monthly].map((plan) => {
          if (!plan) return null;
          const annual = plan.period === 'year';
          const checked = planKey(selected) === planKey(plan);
          const title = t(annual ? 'purchase.yearly' : 'purchase.monthly');
          const detail = annual ? monthlyEquivalent && t('purchase.monthlyEquivalent', { price: monthlyEquivalent }) : t('purchase.everyMonth');
          const trial = differentTrials && plan.hasTrial ? t('purchase.trialLabel') : undefined;
          const badge = annual && saving ? t('purchase.savePercent', { count: saving }) : undefined;
          const price = priceLabel(plan);
          return (
            <Pressable key={planKey(plan)} onPress={() => onSelect(plan)} disabled={disabled}
              accessibilityRole="radio" aria-checked={checked} accessibilityState={{ disabled }}
              accessibilityLabel={[title, price, detail, trial, badge].filter(Boolean).join(', ')}
              style={({ pressed }) => ({
                flexDirection: 'row', alignItems: 'center', gap: compact ? 8 : 12, minHeight: 70,
                borderRadius: 16, borderWidth: 2, borderColor: checked ? Colors.inverse : Colors.border,
                backgroundColor: pressed ? Colors.tile : Colors.card,
                paddingHorizontal: compact ? 12 : 14, paddingTop: badge ? 17 : 12, paddingBottom: 12,
              })}>
              {badge ? (
                <View style={{ position: 'absolute', top: -11, left: 12, borderRadius: 12, paddingHorizontal: 8, paddingVertical: 2, backgroundColor: Colors.butter }}>
                  <AppText size={12} weight="bold">{badge}</AppText>
                </View>
              ) : null}
              <View style={{ flex: 1, gap: 2 }}>
                <AppText size={16} weight="bold" maxFontSizeMultiplier={0}>{title}</AppText>
                {detail ? <AppText size={13} color={Colors.textSecondary} maxFontSizeMultiplier={0}>{detail}</AppText> : null}
                {trial ? <AppText size={13} weight="semibold" color={Colors.textSecondary} maxFontSizeMultiplier={0}>{trial}</AppText> : null}
              </View>
              <AppText size={compact ? 17 : 19} weight="extrabold" maxFontSizeMultiplier={0}
                style={{ flexShrink: 1, maxWidth: compact ? '60%' : '56%', textAlign: 'right', fontVariant: ['tabular-nums'] }}>
                {t(annual ? 'purchase.yearCompact' : 'purchase.monthCompact', { price: plan.price })}
              </AppText>
            </Pressable>
          );
        })}
      </View>
      <View style={{ gap: 2 }} accessibilityLiveRegion="polite">
        <AppText size={14} weight="semibold" maxFontSizeMultiplier={0} style={{ textAlign: 'center' }}>
          {selected.hasTrial ? t('purchase.trialThen', { price: fullPrice }) : fullPrice}
        </AppText>
        <AppText size={13} color={Colors.textSecondary} maxFontSizeMultiplier={0} style={{ textAlign: 'center' }}>
          {selected.hasTrial ? t('purchase.cancelShort') : `${t('purchase.renewal')} ${t('purchase.cancelShort')}`}
        </AppText>
      </View>
      <PlusAction label={t(selected.hasTrial ? 'purchase.startTrial' : 'purchase.startSubscription')} disabled={disabled} onPress={onPurchase} />
    </View>
  );
}
