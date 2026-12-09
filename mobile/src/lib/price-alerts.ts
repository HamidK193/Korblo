import { formatReferenceAmount } from '@/lib/basics';
import { formatEuro } from '@/lib/pricing';
import { supabase } from '@/lib/supabase';

// Preisalarme im Konto (Vertrag: docs/PREISALARME.md, Migration 20261209230000_price_alerts.sql).
// item_id wie in Listen: Katalogartikel → article_id, Basics → Typ-ID (z. B. butter_250).
// Katalogartikel vergleichen den Packungspreis, Basics den Preis je Bezugsmenge („je 250 g“).

export const FREE_PRICE_ALERTS = 3;

export type PriceAlert = {
  id: string;
  itemId: string;
  itemName: string;
  // Wunschpreis; ohne: „günstiger als baselinePrice“ (heutiger Bestpreis beim Anlegen).
  maxPrice?: number;
  baselinePrice?: number;
  createdAt: string;
  bestPrice?: number;
  bestRetailer?: string;
  bestObservedAt?: string;
  matchPrice?: number;
  matchRetailer?: string;
  matchObservedAt?: string;
  matchedAt?: string;
  unread: boolean;
  // Ohne Plus werden nur die 3 ältesten geprüft.
  paused: boolean;
};

const UUID = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;
const TYPE_ID = /^[a-z][a-z0-9]*(?:_[a-z0-9]+)+$/;

// Nur Katalogartikel und Basics-Typen haben Preise auf dem Server (Demo- und GTIN-Artikel nicht).
export function isAlertItemId(id: string | undefined): id is string {
  return Boolean(id) && (UUID.test(id!) || (TYPE_ID.test(id!) && !id!.startsWith('gtin_')));
}

export function isBasicAlertItem(id: string): boolean {
  return !UUID.test(id);
}

// PostgREST liefert numeric je nach Einstellung als Zahl oder Text.
function toNumber(value: unknown): number | undefined {
  if (value === null || value === undefined || value === '') return undefined;
  const number = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(number) ? number : undefined;
}

function toText(value: unknown): string | undefined {
  return typeof value === 'string' && value ? value : undefined;
}

export function parsePriceAlerts(data: unknown): PriceAlert[] {
  if (!Array.isArray(data)) return [];
  return data.flatMap((row: Record<string, unknown>) => {
    const id = toText(row?.id);
    const itemId = toText(row?.item_id);
    if (!id || !itemId) return [];
    return [{
      id,
      itemId,
      itemName: toText(row.item_name) ?? itemId,
      maxPrice: toNumber(row.max_price),
      baselinePrice: toNumber(row.baseline_price),
      createdAt: toText(row.created_at) ?? '',
      bestPrice: toNumber(row.best_price),
      bestRetailer: toText(row.best_retailer),
      bestObservedAt: toText(row.best_observed_at),
      matchPrice: toNumber(row.match_price),
      matchRetailer: toText(row.match_retailer),
      matchObservedAt: toText(row.match_observed_at),
      matchedAt: toText(row.matched_at),
      unread: row.unread === true,
      paused: row.paused === true,
    }];
  });
}

// Wunschpreis aus dem Eingabefeld: „1,49“, „1.49“, „1,5 €“, „,99“. Ungültig oder außerhalb von
// 0 < Preis < 10.000 (Grenze der Datenbank): undefined.
export function parsePriceInput(text: string): number | undefined {
  const cleaned = text.replace(/€|eur/gi, '').replace(/\s/g, '');
  if (!/^(\d{1,4})?([.,]\d{1,2})?$/.test(cleaned) || !/\d/.test(cleaned)) return undefined;
  const value = Number(cleaned.replace(',', '.'));
  return value > 0 && value < 10000 ? Math.round(value * 100) / 100 : undefined;
}

// 1.5 → „1,50“ (vorbelegtes Eingabefeld).
export function priceInputText(value: number): string {
  return value.toFixed(2).replace('.', ',');
}

// Bezugsmenge eines Basics-Typs als Zusatz am Preis: „ je 250 g“; Katalogartikel: leer.
export function referenceSuffix(reference?: { amount: number; unit: string }): string {
  return reference && reference.amount > 0 ? ` je ${formatReferenceAmount(reference.amount, reference.unit)}` : '';
}

// „Wunschpreis 1,49 €“ bzw. „günstiger als 1,59 € je 250 g“.
export function alertGoalText(alert: Pick<PriceAlert, 'maxPrice' | 'baselinePrice'>, suffix = ''): string {
  if (alert.maxPrice !== undefined) return `Wunschpreis ${formatEuro(alert.maxPrice)}${suffix}`;
  if (alert.baselinePrice !== undefined) return `günstiger als ${formatEuro(alert.baselinePrice)}${suffix}`;
  return 'Wunschpreis fehlt';
}

// Heutiger Bestpreis vor dem Anlegen, wie ihn der Server rechnet (ganz Deutschland, ohne App-Preise):
// Basics über den Preis je Bezugsmenge, Katalogartikel über den Packungspreis. Demo-Preise zählen nicht.
// Nach dem Anlegen gilt baseline_price vom Server.
export type PriceEstimate = { price: number; observedAt: string };

export function todayBestEstimate(
  itemId: string,
  prices: readonly { price: number; observedAt: string; demo?: boolean }[],
  offers: readonly { comparablePrice: number; observedAt: string; requiresApp: boolean }[] = [],
): PriceEstimate | undefined {
  const candidates = isBasicAlertItem(itemId)
    ? offers.filter((offer) => !offer.requiresApp).map((offer) => ({ price: offer.comparablePrice, observedAt: offer.observedAt }))
    : prices.filter((price) => !price.demo).map((price) => ({ price: price.price, observedAt: price.observedAt }));
  return candidates.reduce<PriceEstimate | undefined>((best, next) => (!best || next.price < best.price ? next : best), undefined);
}

export type AlertErrorKind = 'plus_required' | 'no_price' | 'duplicate' | 'not_authenticated' | 'network' | 'unknown';

export const ALERT_ERROR_TEXT: Record<AlertErrorKind, string> = {
  plus_required: 'Kostenlos sind 3 Preisalarme. Mit Korblo Plus unbegrenzt.',
  no_price: 'Für diesen Artikel gibt es noch keinen Preis. Gib einen Wunschpreis an.',
  duplicate: 'Für diesen Artikel hast du schon einen Alarm.',
  not_authenticated: 'Bitte melde dich an, um Preisalarme zu nutzen.',
  network: 'Keine Verbindung. Versuch es gleich noch einmal.',
  unknown: 'Das hat nicht geklappt. Versuch es gleich noch einmal.',
};

export function alertErrorKind(error: unknown): AlertErrorKind {
  const raw = error as { message?: unknown; code?: unknown; details?: unknown } | null | undefined;
  const message = `${error instanceof Error ? error.message : String(raw?.message ?? error ?? '')} ${String(raw?.details ?? '')}`;
  if (message.includes('plus_required')) return 'plus_required';
  if (message.includes('no_price')) return 'no_price';
  if (raw?.code === '23505' || /duplicate key|unique constraint/i.test(message)) return 'duplicate';
  if (/not authenticated|JWT|not configured/i.test(message)) return 'not_authenticated';
  if (/Network request failed|Failed to fetch|fetch failed|network|timed? ?out|AbortError/i.test(message)) return 'network';
  return 'unknown';
}

export function alertErrorText(error: unknown): string {
  return ALERT_ERROR_TEXT[alertErrorKind(error)];
}

// „Gelesen“: seen_at muss nach matched_at liegen. Geht die Uhr des Handys nach, gilt der späteste
// Treffer (plus 1 s), damit der Alarm trotzdem gelesen ist.
export function seenTimestamp(alerts: readonly Pick<PriceAlert, 'matchedAt'>[], now = new Date()): string {
  const latest = Math.max(now.getTime(), ...alerts.map((alert) => (alert.matchedAt ? Date.parse(alert.matchedAt) + 1000 : 0)));
  return new Date(latest).toISOString();
}

// Treffer der Konto-Alarme als Einträge der Inbox („Mitteilungen“), wie die lokalen Treffer.
// Neue ID je Treffer (Preis und Beobachtung); gelesen, sobald der Server ihn als gesehen kennt.
export type AlertInboxItem = { id: string; kind: 'alarm'; title: string; text: string; productId: string; date: string; read: boolean; alertId: string };

export function serverInboxItems(alerts: readonly PriceAlert[]): AlertInboxItem[] {
  return alerts.flatMap((alert) => {
    if (alert.paused || alert.matchPrice === undefined || !alert.matchObservedAt) return [];
    const date = alert.matchObservedAt.slice(0, 10);
    return [{
      id: `konto-alarm:${alert.id}:${alert.matchPrice}:${date}`,
      kind: 'alarm' as const,
      title: `Preisalarm: ${alert.itemName}`,
      text: `${formatEuro(alert.matchPrice)}${alert.matchRetailer ? ` bei ${alert.matchRetailer}` : ''} beobachtet (${alertGoalText(alert)}).`,
      productId: alert.itemId,
      date,
      read: !alert.unread,
      alertId: alert.id,
    }];
  });
}

// Einmal nach der Anmeldung: lokale Alarme (nur dieses Gerät) ins Konto übernehmen. Der lokale
// Wunschpreis wird max_price; Märkte und der Mitteilungs-Schalter gibt es im Konto nicht (ganz
// Deutschland). Gibt die übernommenen bzw. schon vorhandenen Artikel zurück (lokal löschen).
// Bei 'plus_required' hört es auf (der Rest bleibt lokal), andere Fehler überspringen den Alarm.
export async function uploadLocalAlarms(
  local: readonly { productId: string; targetPrice: number }[],
  server: readonly Pick<PriceAlert, 'itemId'>[],
  nameOf: (productId: string) => string,
  create: typeof createPriceAlert = createPriceAlert,
): Promise<string[]> {
  const done: string[] = [];
  for (const alarm of local) {
    if (!isAlertItemId(alarm.productId)) continue;
    if (server.some((alert) => alert.itemId === alarm.productId)) {
      done.push(alarm.productId);
      continue;
    }
    const target = alarm.targetPrice > 0 && alarm.targetPrice < 10000 ? Math.round(alarm.targetPrice * 100) / 100 : undefined;
    try {
      await create(alarm.productId, nameOf(alarm.productId), target);
      done.push(alarm.productId);
    } catch (error) {
      const kind = alertErrorKind(error);
      if (kind === 'duplicate') done.push(alarm.productId);
      if (kind === 'plus_required' || kind === 'not_authenticated' || kind === 'network') break;
    }
  }
  return done;
}

function client() {
  if (!supabase) throw new Error('not configured');
  return supabase;
}

export async function loadPriceAlerts(): Promise<PriceAlert[]> {
  const { data, error } = await client().rpc('my_price_alerts');
  if (error) throw error;
  return parsePriceAlerts(data);
}

// Nur item_id, item_name und max_price dürfen gesetzt werden; den Rest setzt der Server.
export async function createPriceAlert(itemId: string, itemName: string, maxPrice?: number): Promise<void> {
  const row: { item_id: string; item_name: string; max_price?: number } = {
    item_id: itemId,
    item_name: (itemName.trim() || itemId).slice(0, 120),
  };
  if (maxPrice !== undefined) row.max_price = maxPrice;
  const { error } = await client().from('price_alerts').insert(row);
  if (error) throw error;
}

// null: „unter heutigem Bestpreis“ (geht nur, wenn es beim Anlegen einen Preis gab).
export async function updatePriceAlert(id: string, maxPrice: number | null): Promise<void> {
  const { error } = await client().from('price_alerts').update({ max_price: maxPrice }).eq('id', id);
  if (error) throw error;
}

export async function deletePriceAlert(id: string): Promise<void> {
  const { error } = await client().from('price_alerts').delete().eq('id', id);
  if (error) throw error;
}

export async function markPriceAlertsSeen(alerts: readonly PriceAlert[]): Promise<void> {
  if (!alerts.length) return;
  const { error } = await client()
    .from('price_alerts')
    .update({ seen_at: seenTimestamp(alerts) })
    .in('id', alerts.map((alert) => alert.id));
  if (error) throw error;
}
