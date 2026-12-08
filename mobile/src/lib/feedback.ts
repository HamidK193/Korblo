import type { Session, SupabaseClient } from '@supabase/supabase-js';
import { randomUUID } from 'expo-crypto';

import { MAX_PHOTO_BYTES, PHOTO_SIZE_MESSAGE, reportPhotoPath } from '@/lib/reports';

// Korrektur melden / Vorschlag senden (Vertrag: docs/KORREKTUREN.md).
export const FEEDBACK_BUCKET = 'feedback-photos';
export const FEEDBACK_SUCCESS_MESSAGE = 'Danke! Wir prüfen deine Meldung.';
const NETWORK_MESSAGE = 'Keine Verbindung. Prüfe dein Internet und versuche es erneut.';

export type FeedbackKind = 'price' | 'offer_ended' | 'offer_end_date' | 'name' | 'package' | 'image' | 'category' | 'other';
type PhotoMime = 'image/jpeg' | 'image/png' | 'image/webp';
type FeedbackSession = Pick<Session, 'access_token' | 'user'>;

export const FEEDBACK_KINDS: { kind: FeedbackKind; label: string; offerOnly?: boolean }[] = [
  { kind: 'price', label: 'Preis stimmt nicht' },
  { kind: 'offer_ended', label: 'Angebot ist vorbei', offerOnly: true },
  { kind: 'offer_end_date', label: 'Angebot gilt bis …', offerOnly: true },
  { kind: 'name', label: 'Name oder Marke falsch' },
  { kind: 'package', label: 'Packungsgröße falsch' },
  { kind: 'image', label: 'Bild passt nicht' },
  { kind: 'category', label: 'Falsche Kategorie' },
  { kind: 'other', label: 'Vorschlag oder Sonstiges' },
];

// Zusatzfeld je Art; „text“ mit Platzhalter.
export function suggestionField(kind: FeedbackKind): { type: 'price' | 'date' | 'text'; placeholder: string } | undefined {
  switch (kind) {
    case 'price': return { type: 'price', placeholder: 'Richtiger Preis, z. B. 1,79' };
    case 'offer_end_date': return { type: 'date', placeholder: 'Gültig bis, z. B. 13.12.' };
    case 'name': return { type: 'text', placeholder: 'Richtiger Name, z. B. Kerrygold Original Butter' };
    case 'package': return { type: 'text', placeholder: 'Richtige Größe, z. B. 500 g' };
    case 'category': return { type: 'text', placeholder: 'Passende Kategorie, z. B. Milchprodukte' };
    default: return undefined;
  }
}

export type ProductFeedback = {
  kind: FeedbackKind;
  productRef: string;
  productName: string;
  articleId?: string;
  observationId?: string;
  gtin?: string;
  retailerName?: string;
  message?: string;
  suggestedText?: string;
  suggestedPrice?: number;
  // JJJJ-MM-TT
  suggestedDate?: string;
  photo?: { uri: string; mime: PhotoMime; size?: number };
};

export type FeedbackResult =
  | { status: 'sent'; id: string }
  | { status: 'not_available' }
  | { status: 'error'; message: string };

export type FeedbackDependencies = {
  fetch?: typeof fetch;
  supabase?: Pick<SupabaseClient, 'storage'> | null;
  url?: string;
  anonKey?: string;
  uuid?: () => string;
  now?: () => Date;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Jede angemeldete, nicht anonyme Sitzung darf melden (der Server prüft erneut).
export function isFeedbackSession(session: FeedbackSession | null | undefined): session is FeedbackSession {
  return Boolean(session?.access_token && session.user.id && !session.user.is_anonymous);
}

// „13.12.“ oder „13.12.2026“ → „2026-12-13“; ohne Jahr das laufende Jahr.
export function parseGermanDate(input: string, today = new Date()): string | undefined {
  const match = input.trim().match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})?$/);
  if (!match) return undefined;
  const year = Number(match[3] ?? today.getFullYear());
  const month = Number(match[2]);
  const day = Number(match[1]);
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return undefined;
  return isoDay(date);
}

function isoDay(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function addDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

// Fehlertext für die Eingabe oder undefined, wenn die Meldung gesendet werden kann.
export function feedbackProblem(feedback: ProductFeedback, today = new Date()): string | undefined {
  if (!feedback.productRef.trim() || !feedback.productName.trim()) return 'Produkt fehlt.';
  if ((feedback.message?.length ?? 0) > 1000) return 'Die Nachricht ist zu lang (maximal 1000 Zeichen).';
  if ((feedback.suggestedText?.length ?? 0) > 200) return 'Der Vorschlag ist zu lang (maximal 200 Zeichen).';
  if (feedback.suggestedPrice !== undefined && !(feedback.suggestedPrice > 0 && feedback.suggestedPrice < 1000)) {
    return 'Bitte gib einen Preis zwischen 0,01 und 999,99 € ein.';
  }
  if (feedback.suggestedDate !== undefined) {
    if (feedback.suggestedDate < isoDay(addDays(today, -30)) || feedback.suggestedDate > isoDay(addDays(today, 120))) {
      return 'Das Datum liegt zu weit zurück oder zu weit voraus.';
    }
  }
  if (feedback.kind === 'offer_end_date' && !feedback.suggestedDate) return 'Bitte gib an, bis wann das Angebot gilt.';
  const offerKind = feedback.kind === 'offer_ended' || feedback.kind === 'offer_end_date';
  const hasContent = Boolean(feedback.message?.trim() || feedback.suggestedText?.trim() || feedback.suggestedPrice !== undefined || feedback.photo);
  if (!offerKind && !hasContent) return 'Beschreibe kurz, was nicht stimmt, oder füge ein Foto hinzu.';
  return undefined;
}

// RPC-Argumente; leere Felder bleiben weg, damit der Server seine Standardwerte nimmt.
export function feedbackBody(feedback: ProductFeedback, photoPath?: string): Record<string, string | number> {
  const body: Record<string, string | number | undefined> = {
    p_kind: feedback.kind,
    p_product_ref: feedback.productRef.trim().slice(0, 200),
    p_product_name: feedback.productName.trim().slice(0, 200),
    p_article_id: feedback.articleId && UUID.test(feedback.articleId) ? feedback.articleId : undefined,
    p_observation_id: feedback.observationId && UUID.test(feedback.observationId) ? feedback.observationId : undefined,
    p_gtin: feedback.gtin && /^\d{8,14}$/.test(feedback.gtin) ? feedback.gtin : undefined,
    p_retailer_name: feedback.retailerName?.trim().slice(0, 120) || undefined,
    p_message: feedback.message?.trim() || undefined,
    p_suggested_text: feedback.suggestedText?.trim() || undefined,
    p_suggested_price: feedback.suggestedPrice,
    p_suggested_date: feedback.suggestedDate,
    p_photo_path: photoPath,
  };
  return Object.fromEntries(Object.entries(body).filter(([, value]) => value !== undefined && value !== '')) as Record<string, string | number>;
}

const FIELD_LABELS: Record<string, string> = {
  message: 'Nachricht', suggested_text: 'Vorschlag', suggested_price: 'Preis', suggested_date: 'Datum',
  photo_path: 'Foto', product_name: 'Produkt', product_ref: 'Produkt', kind: 'Art der Meldung',
};

export function feedbackErrorMessage(status: number, message = ''): string {
  if (status === 401 || message === 'login_required') return 'Bitte melde dich an, um eine Korrektur zu senden.';
  if (message === 'rate_limited') return 'Du hast gerade viele Meldungen geschickt. Bitte versuche es später erneut.';
  if (message === 'duplicate') return 'Diese Meldung hast du gerade schon gesendet. Danke!';
  if (message === 'photo_missing') return 'Das Foto ist nicht angekommen. Bitte versuche es erneut oder entferne das Foto.';
  if (message.startsWith('invalid_field:')) {
    const field = message.slice('invalid_field:'.length);
    return `Bitte prüfe das Feld „${FIELD_LABELS[field] ?? field}“.`;
  }
  return 'Die Meldung konnte gerade nicht gespeichert werden. Bitte versuche es später.';
}

class FeedbackError extends Error {}

async function uploadFeedbackPhoto(photo: NonNullable<ProductFeedback['photo']>, session: FeedbackSession, dependencies: FeedbackDependencies) {
  if (photo.size !== undefined && photo.size > MAX_PHOTO_BYTES) throw new FeedbackError(PHOTO_SIZE_MESSAGE);
  if (!dependencies.supabase) throw new FeedbackError('Der Foto-Upload ist gerade nicht verfügbar. Bitte versuche es ohne Foto.');
  const response = await (dependencies.fetch ?? fetch)(photo.uri);
  if (!response.ok) throw new FeedbackError('Das Foto konnte nicht gelesen werden. Bitte wähle es erneut aus.');
  const bytes = await response.arrayBuffer();
  if (bytes.byteLength > MAX_PHOTO_BYTES) throw new FeedbackError(PHOTO_SIZE_MESSAGE);
  const path = reportPhotoPath(session.user.id, photo.mime, dependencies.uuid ?? randomUUID);
  const { error } = await dependencies.supabase.storage.from(FEEDBACK_BUCKET).upload(path, bytes, {
    contentType: photo.mime,
    upsert: false,
    headers: { Authorization: `Bearer ${session.access_token}` },
  });
  if (error) {
    const status = Number((error as { statusCode?: string }).statusCode);
    throw new FeedbackError(status === 401 || status === 403
      ? feedbackErrorMessage(401)
      : 'Das Foto konnte nicht hochgeladen werden. Bitte versuche es erneut oder entferne das Foto.');
  }
  return path;
}

export async function sendProductFeedback(
  feedback: ProductFeedback,
  session: FeedbackSession | null | undefined,
  dependencies: FeedbackDependencies = {},
): Promise<FeedbackResult> {
  if (!isFeedbackSession(session)) return { status: 'error', message: feedbackErrorMessage(401) };
  const problem = feedbackProblem(feedback, (dependencies.now ?? (() => new Date()))());
  if (problem) return { status: 'error', message: problem };
  const url = dependencies.url ?? process.env.EXPO_PUBLIC_SUPABASE_URL;
  const anonKey = dependencies.anonKey ?? process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return { status: 'not_available' };
  try {
    const photoPath = feedback.photo ? await uploadFeedbackPhoto(feedback.photo, session, dependencies) : undefined;
    const response = await (dependencies.fetch ?? fetch)(`${url}/rest/v1/rpc/send_product_feedback`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: anonKey, Authorization: `Bearer ${session.access_token}` },
      body: JSON.stringify(feedbackBody(feedback, photoPath)),
    });
    const body = await response.json().catch(() => undefined);
    const row = Array.isArray(body) ? body[0] : body;
    if (response.ok && typeof row?.id === 'string') return { status: 'sent', id: row.id };
    return { status: 'error', message: feedbackErrorMessage(response.status, typeof body?.message === 'string' ? body.message : '') };
  } catch (error) {
    return { status: 'error', message: error instanceof FeedbackError ? error.message : NETWORK_MESSAGE };
  }
}
