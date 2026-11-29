import type { Session, SupabaseClient } from '@supabase/supabase-js';
import { randomUUID } from 'expo-crypto';

export const MAX_PHOTO_BYTES = 3 * 1024 * 1024;
export const PHOTO_SIZE_MESSAGE = 'Das Foto ist zu groß (maximal 3 MB). Bitte wähle einen kleineren Ausschnitt.';
export const REPORT_SUCCESS_MESSAGE = 'Danke! Deine Meldung ist ungeprüft und erscheint als Nutzermeldung';
const NETWORK_MESSAGE = 'Keine Verbindung. Prüfe dein Internet und versuche es erneut.';

type ReportSession = Pick<Session, 'access_token' | 'user'>;
type PhotoMime = 'image/jpeg' | 'image/png' | 'image/webp';
export type PriceReport = {
  gtin: string;
  storeUuid: string;
  price: number;
  isOffer: boolean;
  validUntil?: string;
  productName?: string;
  photo?: { uri: string; mime: PhotoMime; size?: number };
};
export type ReportResult =
  | { status: 'sent'; id: string; isVerified: false; createdAt: string }
  | { status: 'not_available' }
  | { status: 'error'; message: string };

export type ReportDependencies = {
  fetch?: typeof fetch;
  supabase?: Pick<SupabaseClient, 'storage'> | null;
  url?: string;
  anonKey?: string;
  uuid?: () => string;
  now?: () => Date;
};

export function isReportSession(session: ReportSession | null | undefined): session is ReportSession {
  if (!session?.access_token || !session.user.id || !session.user.email || session.user.is_anonymous) return false;
  // UI gate only: the server still validates the JWT. Provider metadata does not
  // tell us whether a Google account subsequently signed in with an email code.
  try {
    const payload = session.access_token.split('.')[1];
    const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
    let bits = 0;
    let value = 0;
    let json = '';
    // Decode the JWT's base64url payload without a native atob dependency.
    for (const character of payload) {
      const digit = alphabet.indexOf(character);
      if (digit < 0) return false;
      value = (value << 6) | digit;
      bits += 6;
      if (bits >= 8) {
        bits -= 8;
        json += String.fromCharCode((value >> bits) & 255);
      }
    }
    const claims = JSON.parse(json) as { amr?: { method?: string }[] };
    return Array.isArray(claims.amr) && claims.amr.some((method) => method?.method === 'otp');
  } catch {
    return false;
  }
}

// Local calendar day, so a late evening report does not get tomorrow's UTC date.
export function reportBody(report: PriceReport, today: Date, photoPath?: string) {
  const observedOn = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  return {
    gtin: report.gtin,
    store_id: report.storeUuid,
    price: report.price,
    is_offer: report.isOffer,
    valid_until: report.isOffer ? report.validUntil : undefined,
    observed_on: observedOn,
    product_name: report.productName?.slice(0, 200),
    photo_path: photoPath,
  };
}

export function reportErrorMessage(status: number, body: { error?: string; field?: string; retry_after_seconds?: number } = {}): string {
  if (status === 401 || body.error === 'login_required') return 'Bitte melde dich mit einem E-Mail-Code erneut an, um den Preis zu melden.';
  if (status === 409 || body.error === 'duplicate') return 'Du hast diesen Preis heute für diese Filiale bereits gemeldet.';
  if (status === 429 || body.error === 'rate_limited') {
    const seconds = body.retry_after_seconds;
    const minutes = typeof seconds === 'number' && Number.isFinite(seconds) ? Math.max(1, Math.ceil(seconds / 60)) : 1;
    return `Du hast gerade viele Meldungen geschickt. Bitte versuche es in ${minutes} ${minutes === 1 ? 'Minute' : 'Minuten'} erneut.`;
  }
  if (body.error === 'unknown_product') return 'Dieses Produkt ist noch nicht im Katalog. Dafür kannst du noch keinen Preis melden.';
  if (body.error === 'invalid_field') return `Bitte prüfe das Feld „${body.field ?? 'unbekannt'}“. Die Eingabe ist ungültig.`;
  return 'Die Meldung konnte gerade nicht gespeichert werden. Bitte versuche es später.';
}

export function reportPhotoPath(userId: string, mime: PhotoMime, uuid: () => string = randomUUID): string {
  const extension = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }[mime];
  return `${userId}/${uuid()}.${extension}`;
}

class ReportError extends Error {}

export async function uploadReportPhoto(
  photo: NonNullable<PriceReport['photo']>,
  session: ReportSession,
  dependencies: ReportDependencies,
): Promise<string> {
  if (!isReportSession(session)) throw new ReportError(reportErrorMessage(401));
  if (photo.size !== undefined && photo.size > MAX_PHOTO_BYTES) throw new ReportError(PHOTO_SIZE_MESSAGE);
  if (!dependencies.supabase) throw new ReportError('Der Foto-Upload ist gerade nicht verfügbar. Bitte versuche es ohne Foto.');
  const response = await (dependencies.fetch ?? fetch)(photo.uri);
  if (!response.ok) throw new ReportError('Das Foto konnte nicht gelesen werden. Bitte wähle es erneut aus.');
  // ArrayBuffer works with Supabase Storage on React Native; no base64 or public URL.
  const bytes = await response.arrayBuffer();
  if (bytes.byteLength > MAX_PHOTO_BYTES) throw new ReportError(PHOTO_SIZE_MESSAGE);
  const path = reportPhotoPath(session.user.id, photo.mime, dependencies.uuid);
  const { error } = await dependencies.supabase.storage.from('price-report-photos').upload(path, bytes, {
    contentType: photo.mime,
    upsert: false,
    headers: { Authorization: `Bearer ${session.access_token}` },
  });
  if (error) {
    const status = Number((error as { statusCode?: string }).statusCode);
    throw new ReportError(status === 401 || status === 403 ? reportErrorMessage(401) : 'Das Foto konnte nicht hochgeladen werden. Bitte versuche es erneut oder entferne das Foto.');
  }
  return path;
}

export async function sendPriceReport(
  report: PriceReport,
  session: ReportSession | null,
  dependencies: ReportDependencies = {},
): Promise<ReportResult> {
  if (!isReportSession(session)) return { status: 'error', message: reportErrorMessage(401) };
  const url = dependencies.url ?? process.env.EXPO_PUBLIC_SUPABASE_URL;
  const anonKey = dependencies.anonKey ?? process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return { status: 'not_available' };
  try {
    const photoPath = report.photo ? await uploadReportPhoto(report.photo, session, dependencies) : undefined;
    const response = await (dependencies.fetch ?? fetch)(`${url}/functions/v1/report-price`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: anonKey, Authorization: `Bearer ${session.access_token}` },
      body: JSON.stringify(reportBody(report, (dependencies.now ?? (() => new Date()))(), photoPath)),
    });
    const body = await response.json().catch(() => ({}));
    if (response.status === 201 && body?.status === 'unverified' && body.is_verified === false && typeof body.id === 'string' && typeof body.created_at === 'string') {
      return { status: 'sent', id: body.id, isVerified: false, createdAt: body.created_at };
    }
    return { status: 'error', message: reportErrorMessage(response.status, body ?? {}) };
  } catch (error) {
    return { status: 'error', message: error instanceof ReportError ? error.message : NETWORK_MESSAGE };
  }
}
