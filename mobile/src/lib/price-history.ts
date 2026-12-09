import { useEffect, useState } from 'react';

import { supabase } from '@/lib/supabase';

// Echter Preisverlauf (wie in der iPhone-App): je Tag der günstigste veröffentlichte Preis eines Artikels.
// Die Ansicht current_price_observations enthält nur den neuesten Preis je Markt, deshalb
// kommt der Verlauf aus price_observations (RLS liefert nur veröffentlichte Preise).

export const HISTORY_DAYS = 56; // 8 Wochen

export type HistoryRow = {
  price: number | string;
  observed_at: string;
  offer_type?: string | null;
  requires_app?: boolean | null;
  is_personalized?: boolean | null;
};

export type DailyMinimum = { day: string; price: number };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Kalendertag in Deutschland (YYYY-MM-DD).
function berlinDay(iso: string) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(iso));
}

export function dailyMinima(rows: HistoryRow[], now = new Date()): DailyMinimum[] {
  const start = new Date(now.getTime() - HISTORY_DAYS * 24 * 60 * 60 * 1000);
  const byDay = new Map<string, number>();
  for (const row of rows) {
    const price = Number(row.price);
    const at = new Date(row.observed_at);
    if (!Number.isFinite(price) || price <= 0 || Number.isNaN(at.getTime())) continue;
    if (at < start || at > now) continue;
    // App- und persönliche Rabatte gehören nicht in den allgemeinen Verlauf.
    if (row.requires_app || row.is_personalized || row.offer_type === 'app_discount') continue;
    const day = berlinDay(row.observed_at);
    const current = byDay.get(day);
    if (current === undefined || price < current) byDay.set(day, price);
  }
  return [...byDay].map(([day, price]) => ({ day, price })).sort((left, right) => left.day.localeCompare(right.day));
}

export async function loadPriceHistory(articleId: string, now = new Date()): Promise<DailyMinimum[]> {
  const client = supabase;
  if (!client || !UUID.test(articleId)) return [];
  const start = new Date(now.getTime() - HISTORY_DAYS * 24 * 60 * 60 * 1000).toISOString();
  const { data, error } = await client
    .from('price_observations')
    .select('price,observed_at,offer_type,requires_app,is_personalized')
    .eq('article_id', articleId)
    .eq('country_code', 'DE')
    .eq('price_basis', 'pack')
    .gte('observed_at', start)
    .lte('observed_at', now.toISOString())
    .order('observed_at', { ascending: false })
    .limit(1000)
    .returns<HistoryRow[]>();
  if (error) throw new Error(error.message);
  return dailyMinima(data ?? [], now);
}

export type HistoryState = { status: 'idle' | 'loading' | 'error' } | { status: 'ready'; days: DailyMinimum[] };

// Lädt den Verlauf erst, wenn er gebraucht wird (z. B. beim Aufklappen).
export function usePriceHistory(articleId: string | undefined, enabled: boolean): HistoryState {
  const [result, setResult] = useState<{ id: string; state: HistoryState } | null>(null);
  useEffect(() => {
    if (!enabled || !articleId) return;
    let cancelled = false;
    loadPriceHistory(articleId)
      .then((days) => {
        if (!cancelled) setResult({ id: articleId, state: { status: 'ready', days } });
      })
      .catch(() => {
        if (!cancelled) setResult({ id: articleId, state: { status: 'error' } });
      });
    return () => {
      cancelled = true;
    };
  }, [articleId, enabled]);
  if (!enabled || !articleId) return { status: 'idle' };
  return result?.id === articleId ? result.state : { status: 'loading' };
}
