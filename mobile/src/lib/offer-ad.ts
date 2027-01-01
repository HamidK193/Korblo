import { useEffect, useState } from 'react';
import { AppState, Platform } from 'react-native';

import { PLUS_OPEN_PHASE } from '@/constants/app';
import type { PriceDataStatus } from '@/state/app-state';
import { useFamily } from '@/state/family-state';
import { usePlus } from '@/state/plus-state';

export type DirectOfferCampaign = {
  enabled: boolean;
  id: string;
  advertiser: string;
  message: string;
  startsAtUtc: string;
  endsAtUtc: string;
};

// Die Produktionskonfiguration bleibt bis zur freigegebenen Direktbuchung leer.
const CAMPAIGN: DirectOfferCampaign | null = null;
const PREVIEW_ID = 'angebote-vorschau';

export type OfferAd =
  | { kind: 'preview'; id: string }
  | { kind: 'campaign'; id: string; advertiser: string; message: string };

function utcTime(value: string): number {
  const time = Date.parse(value);
  const canonical = Number.isFinite(time) ? new Date(time).toISOString() : '';
  return canonical && (value === canonical || value === canonical.replace('.000Z', 'Z')) ? time : NaN;
}

export function offerCampaignWindow(campaign: DirectOfferCampaign | null) {
  if (!campaign?.enabled || !/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$/.test(campaign.id)
    || !campaign.advertiser.trim() || !campaign.message.trim()) return null;
  const start = utcTime(campaign.startsAtUtc);
  const end = utcTime(campaign.endsAtUtc);
  return start < end ? { start, end, campaign } : null;
}

const scheduled = offerCampaignWindow(CAMPAIGN);
const MAX_TIMEOUT = 2 ** 31 - 1;

export function activeOfferCampaign(schedule: ReturnType<typeof offerCampaignWindow>, now: number): OfferAd | null {
  if (!schedule || !(schedule.start <= now && now < schedule.end)) return null;
  const { id, advertiser, message } = schedule.campaign;
  return { kind: 'campaign', id, advertiser: advertiser.trim(), message: message.trim() };
}

export function useOfferAd(priceData: PriceDataStatus): OfferAd | null {
  const { authReady, session, confirmedGroupsWithoutPlus } = useFamily();
  const { active, confirmedNoPlus } = usePlus();
  const [now, setNow] = useState(Date.now);

  useEffect(() => {
    if (!scheduled || Platform.OS !== 'android') return;
    const updateTime = () => setNow(Date.now());
    const boundary = now < scheduled.start ? scheduled.start : now < scheduled.end ? scheduled.end : undefined;
    const timer = boundary === undefined ? undefined : setTimeout(updateTime, Math.min(MAX_TIMEOUT, Math.max(0, boundary - Date.now())));
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') updateTime();
    });
    return () => {
      if (timer !== undefined) clearTimeout(timer);
      subscription.remove();
    };
  }, [now]);

  if (Platform.OS !== 'android' || PLUS_OPEN_PHASE || !authReady || active || !confirmedNoPlus
    || (session && !confirmedGroupsWithoutPlus) || priceData.kind !== 'live' || priceData.reloading) return null;
  if (__DEV__ && process.env.EXPO_PUBLIC_ENABLE_OFFER_AD_PREVIEW === 'true') return { kind: 'preview', id: PREVIEW_ID };
  return activeOfferCampaign(scheduled, now);
}
