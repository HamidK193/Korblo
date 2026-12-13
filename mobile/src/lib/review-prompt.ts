import AsyncStorage from '@react-native-async-storage/async-storage';
import * as StoreReview from 'expo-store-review';

// Bitte um Bewertung (Auftrag A5, docs/MARKETING.md), dieselbe Regel wie auf dem iPhone (`ReviewPrompt` in
// PreisfuchsKit, docs/APP_ABGLEICH.md): nur die Abfrage des Systems (Google Play In-App-Review), kein eigener
// Dialog davor. Frühestens nach dem zweiten abgeschlossenen Einkauf; die letzte Anfrage liegt mindestens
// 122 Tage zurück (ein Drittel Jahr, also höchstens drei in zwölf Monaten). Mit Beispieldaten nie.
// Gefragt wird nur etwa eine Sekunde, nachdem „Einkauf erledigt!“ zugeht und der Korb wieder steht; ist der
// Korb nach fünf Sekunden nicht zu sehen, verfällt die Anfrage (use-review-prompt.ts).
export const REVIEW_STORAGE_KEY = 'korblo-review-v1';
export const MIN_COMPLETED_TRIPS = 2;
export const DAYS_BETWEEN_REQUESTS = 122;
export const REVIEW_DELAY_MS = 1000;
export const REVIEW_PENDING_MS = 5000;

const DAY_MS = 24 * 60 * 60 * 1000;

// Eine Anfrage in der Zukunft (verstellte Uhr) zählt wie eine von eben.
export function shouldAskForReview(completedTrips: number, lastRequest: string | undefined, now: Date): boolean {
  if (completedTrips < MIN_COMPLETED_TRIPS) return false;
  const last = lastRequest ? Date.parse(lastRequest) : Number.NaN;
  if (!Number.isFinite(last)) return true;
  return now.getTime() - last >= DAYS_BETWEEN_REQUESTS * DAY_MS;
}

async function readLastRequest(): Promise<string | undefined> {
  const raw = await AsyncStorage.getItem(REVIEW_STORAGE_KEY);
  if (!raw) return undefined;
  try {
    const value = (JSON.parse(raw) as { lastRequest?: unknown } | null)?.lastRequest;
    return typeof value === 'string' ? value : undefined;
  } catch {
    return undefined;
  }
}

// Fragt, wenn die Regel es erlaubt und das System die Abfrage anbietet. Ohne Abfrage des Systems
// (z. B. ohne Play Store) passiert nichts: kein Sprung in den Store, kein Ersatzdialog.
export async function maybeRequestReview(completedTrips: number, now = new Date()): Promise<boolean> {
  if (!shouldAskForReview(completedTrips, await readLastRequest(), now)) return false;
  if (!(await StoreReview.isAvailableAsync())) return false;
  // Vorher merken: Ob das System den Dialog wirklich zeigt, verrät es nicht.
  await AsyncStorage.setItem(REVIEW_STORAGE_KEY, JSON.stringify({ lastRequest: now.toISOString() }));
  await StoreReview.requestReview();
  return true;
}

// Ablauf zwischen „Einkauf erledigt!“ und dem Korb: Die Seite meldet den Einkauf beim Erscheinen und das
// Zugehen beim Verlassen; der Korb holt die Anfrage danach höchstens einmal ab, innerhalb von fünf Sekunden.
let shoppingDone = false;
let closedAt: number | undefined;

export function markShoppingDone(): void {
  shoppingDone = true;
  closedAt = undefined;
}

export function markShoppingClosed(now = Date.now()): void {
  if (shoppingDone) closedAt = now;
}

export function hasPendingReview(now = Date.now()): boolean {
  return shoppingDone && (closedAt === undefined || now - closedAt <= REVIEW_PENDING_MS);
}

export function takePendingReview(now = Date.now()): boolean {
  if (!shoppingDone || closedAt === undefined) return false;
  const fresh = now - closedAt <= REVIEW_PENDING_MS;
  shoppingDone = false;
  closedAt = undefined;
  return fresh;
}
