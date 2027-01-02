import type { PlusPlan } from '@/lib/plus-store-plans';

export type PaywallPlan = Pick<PlusPlan, 'period' | 'price' | 'hasTrial'> & {
  option: Pick<PlusPlan['option'], 'storeProductId' | 'id'> & {
    pricingPhases?: readonly { price: { amountMicros: number; currencyCode: string } }[];
  };
};

export function planKey(plan: PaywallPlan) {
  return `${plan.option.storeProductId}/${plan.option.id}`;
}

export function selectedPlusPlan<Plan extends PaywallPlan>(plans: readonly Plan[], selectedKey?: string) {
  return plans.find((plan) => planKey(plan) === selectedKey) ?? plans.find(({ period }) => period === 'year') ?? plans[0];
}

function renewalAmount(plan?: PaywallPlan) {
  const price = plan?.option.pricingPhases?.at(-1)?.price;
  if (!price || !Number.isSafeInteger(price.amountMicros) || price.amountMicros <= 0 || !/^[A-Z]{3}$/.test(price.currencyCode)) return;
  return price;
}

export function annualPriceDetails(plans: readonly PaywallPlan[], locale: string) {
  const year = renewalAmount(plans.find(({ period }) => period === 'year'));
  if (!year) return {};
  const month = renewalAmount(plans.find(({ period }) => period === 'month'));
  const twelveMonths = month?.currencyCode === year.currencyCode ? month.amountMicros * 12 : 0;
  const saving = Number.isSafeInteger(twelveMonths) && twelveMonths > year.amountMicros
    ? Math.round((1 - year.amountMicros / twelveMonths) * 100) : 0;
  return {
    monthlyEquivalent: new Intl.NumberFormat(locale, { style: 'currency', currency: year.currencyCode }).format(year.amountMicros / 12_000_000),
    saving: saving > 0 && saving < 100 ? saving : undefined,
  };
}
