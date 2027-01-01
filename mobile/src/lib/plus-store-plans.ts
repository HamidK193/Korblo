import type { SubscriptionOption } from 'react-native-purchases';

export type PlusPlan = {
  option: SubscriptionOption;
  period: 'month' | 'year';
  price: string;
  hasTrial: boolean;
};

const STORE_PLANS = {
  month: { id: 'monat', billingPeriod: 'P1M' },
  year: { id: 'jahr', billingPeriod: 'P1Y' },
} as const;
// RevenueCat RECURRENCE_MODE values. Keep the native SDK unloaded in previews.
const INFINITE_RECURRING = 1;
const NON_RECURRING = 3;

export function storePlans(options: readonly SubscriptionOption[]): PlusPlan[] {
  return (['month', 'year'] as const).flatMap((period): PlusPlan[] => {
    const basePlan = STORE_PLANS[period];
    const valid = options.flatMap((option): PlusPlan[] => {
      const renewal = option.pricingPhases.at(-1);
      if (option.storeProductId !== `plus:${basePlan.id}` || option.isPrepaid || option.installmentsInfo
        || renewal?.recurrenceMode !== INFINITE_RECURRING || renewal.billingPeriod?.iso8601 !== basePlan.billingPeriod
        || !renewal.price.formatted.trim() || !Number.isFinite(renewal.price.amountMicros)
        || renewal.price.amountMicros <= 0) return [];

      const hasTrial = !option.isBasePlan;
      if (hasTrial) {
        const [trial] = option.pricingPhases;
        // Play muss test14 als Neukundenangebot prüfen. Eine zusätzliche Preisstufe wäre ein anderes Angebot.
        if (option.id !== `${basePlan.id}:test14` || option.tags.some((tag) => tag === 'rc-ignore-offer' || tag === 'rc-customer-center')
          || option.pricingPhases.length !== 2 || (trial.offerPaymentMode !== 'FREE_TRIAL' && trial.recurrenceMode !== NON_RECURRING)
          || trial.price.amountMicros !== 0 || (trial.billingCycleCount ?? 1) !== 1
          || !['P14D', 'P2W'].includes(trial.billingPeriod?.iso8601 ?? '')) return [];
      } else if (option.pricingPhases.length !== 1) {
        return [];
      }
      return [{ option, period, price: renewal.price.formatted, hasTrial }];
    });
    const plan = valid.find(({ hasTrial }) => hasTrial) ?? valid[0];
    return plan ? [plan] : [];
  });
}
