import type { Session, SupabaseClient } from '@supabase/supabase-js';
import { randomUUID } from 'expo-crypto';

import { normalizeRetailerName, type Branch, type StoreId } from '@/data/stores';
import { isFeedbackSession } from '@/lib/feedback';
import { MAX_PHOTO_BYTES, PHOTO_SIZE_MESSAGE, reportPhotoPath } from '@/lib/reports';

// Kassenbon scannen (Vertrag: docs/KASSENBON.md). Texterkennung auf dem Gerät, der Server erkennt
// Positionen (receipt_preview) und speichert den Bon als „offen“ (submit_receipt).
export const RECEIPT_BUCKET = 'receipt-photos';
export const RECEIPT_SUCCESS_MESSAGE = 'Danke! Wir prüfen deinen Bon. Die Preise erscheinen nach der Prüfung.';
export const RECEIPT_MAX_AGE_DAYS = 30;
export const RECEIPT_MAX_ITEMS = 100;
const NETWORK_MESSAGE = 'Keine Verbindung. Prüfe dein Internet und versuche es erneut.';
const GENERIC_MESSAGE = 'Der Bon konnte gerade nicht gesendet werden. Bitte versuche es später.';

type ReceiptSession = Pick<Session, 'access_token' | 'user'>;
type PhotoMime = 'image/jpeg' | 'image/png' | 'image/webp';
export type ReceiptPhoto = { uri: string; mime: PhotoMime; size?: number };

export type ReceiptCandidate = {
  article_id: string;
  name: string;
  brand_name?: string | null;
  package_size?: string | null;
  score: number;
  source: 'alias' | 'match' | string;
};

export type ReceiptPreviewItem = {
  position: number;
  line_text: string;
  name: string;
  quantity: number;
  unit_price: number;
  total?: number;
  discount?: number | null;
  discount_text?: string | null;
  is_weighed?: boolean;
  candidates: ReceiptCandidate[];
};

export type ReceiptPreview = {
  retailer_id: string | null;
  retailer_hint: string | null;
  purchased_on: string | null;
  items: ReceiptPreviewItem[];
  skipped: { line_text: string; reason: string }[];
};

export type ReceiptDependencies = {
  fetch?: typeof fetch;
  supabase?: Pick<SupabaseClient, 'storage'> | null;
  url?: string;
  anonKey?: string;
  uuid?: () => string;
};

// Netto: eine Kette mit zwei Firmen (docs/KETTEN.md). In der Auswahl eine Kachel „Netto“, der Bon behält aber
// immer die genaue Firma (docs/KASSENBON.md, „Netto: welche Firma?“).
export const NETTO_CHAIN = 'netto';
export const NETTO_MEMBERS = [
  { retailerId: 'netto_md', name: 'Netto Marken-Discount' },
  { retailerId: 'netto_dansk', name: 'Netto mit Hund (Stavenhagen)' },
] as const;
export type NettoMemberId = (typeof NETTO_MEMBERS)[number]['retailerId'];
export const NETTO_QUESTION = 'Welcher Netto?';
export const NETTO_QUESTION_HINT = 'Netto Marken-Discount und Netto mit Hund (Stavenhagen) sind zwei Firmen mit eigenen Preisen. Bitte wähle, wo du eingekauft hast.';
export const NETTO_MEMBER_PROBLEM = 'Bitte wähle aus, welcher Netto es war.';

export function isNettoMember(retailerId: string | null | undefined): retailerId is NettoMemberId {
  return NETTO_MEMBERS.some((member) => member.retailerId === retailerId);
}

// Kette der App → retailers.id in Supabase; „netto“ = Firma über die Netto-Frage.
export const RECEIPT_RETAILER_IDS: Record<StoreId, string> = {
  lidl: 'lidl', aldi: 'aldi_sued', aldi_nord: 'aldi_nord', rewe: 'rewe', edeka: 'edeka',
  kaufland: 'kaufland', penny: 'penny', netto: NETTO_CHAIN, norma: 'norma', combi: 'combi',
};

// Kachel zu einer retailers.id; beide Netto-Firmen gehören zur Kachel „Netto“.
export function chainForRetailerId(retailerId: string | null | undefined): StoreId | undefined {
  const id = isNettoMember(retailerId) ? NETTO_CHAIN : retailerId;
  return (Object.keys(RECEIPT_RETAILER_IDS) as StoreId[]).find((chain) => RECEIPT_RETAILER_IDS[chain] === id);
}

// Hinweise auf die Netto-Firma, als ganze Wörter in der Vergleichsschreibweise (normalizeRetailerName).
// strong: zeigt auch, dass es ein Netto-Bon ist; sonst zählt der Hinweis nur, wenn Netto gewählt ist.
// Gleiche Liste im Web (web/src/receipts.ts) und iPhone (ReceiptNetto.swift); Fälle: data/fixtures/receipt-netto-cases.json.
const NETTO_CLUES: readonly { member: NettoMemberId; words: string; strong?: true }[] = [
  { member: 'netto_md', words: 'netto marken', strong: true },
  { member: 'netto_md', words: 'netto md', strong: true },
  { member: 'netto_md', words: 'marken discount', strong: true },
  { member: 'netto_md', words: 'maxhuette' },
  { member: 'netto_md', words: 'maxhutte' },
  { member: 'netto_md', words: 'netto online' },
  { member: 'netto_dansk', words: 'netto aps', strong: true },
  { member: 'netto_dansk', words: 'netto stavenhagen', strong: true },
  { member: 'netto_dansk', words: 'aps co kg' },
  { member: 'netto_dansk', words: 'netto de' },
  { member: 'netto_dansk', words: 'salling group' },
];
// Zeile nur mit „Netto“ (Logo), auch „Netto Filiale …“, „Netto Markt“, „Netto Supermarkt“; keine Steuerzeile.
const NETTO_LINE = /^netto(?: (?:filiale|markt|supermarkt)(?: |$)|$)/;

export type NettoDetection = { netto: boolean; members: NettoMemberId[] };

// Netto-Bon und Firmen-Hinweise in den erkannten Zeilen (ohne Server).
export function detectNetto(lines: readonly string[]): NettoDetection {
  let netto = false;
  const found = new Set<NettoMemberId>();
  for (const line of lines) {
    const text = normalizeRetailerName(line);
    if (!text) continue;
    if (NETTO_LINE.test(text)) netto = true;
    const padded = ` ${text} `;
    for (const clue of NETTO_CLUES) {
      if (!padded.includes(` ${clue.words} `)) continue;
      found.add(clue.member);
      if (clue.strong) netto = true;
    }
  }
  return { netto, members: NETTO_MEMBERS.map((member) => member.retailerId).filter((id) => found.has(id)) };
}

// Firma für einen Netto-Bon: Hinweise auf dem Bon und die Erkennung des Servers (retailer_hint). Genau eine → die,
// keine oder beide → null (nicht raten, fragen).
export function receiptNettoMember(preview: Pick<ReceiptPreview, 'retailer_hint'>, lines: readonly string[]): NettoMemberId | null {
  const found = new Set(detectNetto(lines).members);
  if (isNettoMember(preview.retailer_hint)) found.add(preview.retailer_hint);
  return found.size === 1 ? [...found][0] : null;
}

// Auswahl nach der Vorschau: choice = Kachel (retailers.id oder „netto“), member = Netto-Firma.
export function initialReceiptChoice(
  preview: Pick<ReceiptPreview, 'retailer_id' | 'retailer_hint'>,
  lines: readonly string[],
): { choice: string | null; member: NettoMemberId | null } {
  const recognized = isNettoMember(preview.retailer_hint)
    || (!preview.retailer_id && !preview.retailer_hint && detectNetto(lines).netto);
  if (recognized) return { choice: NETTO_CHAIN, member: receiptNettoMember(preview, lines) };
  return { choice: preview.retailer_id, member: null };
}

// retailer_id für den Bon. Bei Netto entscheidet eine gewählte Filiale (ihr Händler), sonst die Netto-Frage;
// ohne Firma bleibt es „netto“ und das Senden ist gesperrt (NETTO_MEMBER_PROBLEM).
export function receiptRetailerId(choice: string | null | undefined, member: NettoMemberId | null, storeRetailerId?: string | null): string | null {
  if (choice !== NETTO_CHAIN) return choice ?? null;
  if (isNettoMember(storeRetailerId)) return storeRetailerId;
  return member ?? NETTO_CHAIN;
}

// Nächste Netto-Filiale je Firma (nur mit UUID aus der Tabelle stores, sonst geht keine store_id).
export function nearestNettoBranches(branches: readonly Branch[]): (Branch & { uuid: string; member: NettoMemberId })[] {
  const nearest: (Branch & { uuid: string; member: NettoMemberId })[] = [];
  for (const { retailerId } of NETTO_MEMBERS) {
    const own = branches
      .filter((branch): branch is Branch & { uuid: string; member: NettoMemberId } =>
        branch.chainId === NETTO_CHAIN && Boolean(branch.uuid) && branch.member === retailerId)
      .sort((a, b) => a.distanceKm - b.distanceKm)[0];
    if (own) nearest.push(own);
  }
  return nearest;
}

// Anzeigename für Ketten ohne eigene Kachel in der App (erkannt, aber nicht in der Auswahl).
const RETAILER_NAMES: Record<string, string> = {
  globus: 'Globus', marktkauf: 'Marktkauf', nahkauf: 'nahkauf',
  tegut: 'tegut', famila: 'famila', hit: 'HIT', dm: 'dm', rossmann: 'Rossmann', aldi: 'Aldi',
};

export function retailerName(retailerId: string): string {
  return RETAILER_NAMES[retailerId] ?? retailerId;
}

export const isReceiptSession = isFeedbackSession;

// Vorschlag vorauswählen, wenn er sicher genug ist (bestätigte Zuordnung oder Ähnlichkeit ab 0,6).
export function preselectedCandidate(item: Pick<ReceiptPreviewItem, 'candidates'>): ReceiptCandidate | undefined {
  const best = item.candidates[0];
  return best && (best.source === 'alias' || best.score >= 0.6) ? best : undefined;
}

export function candidateLabel(candidate: Pick<ReceiptCandidate, 'name' | 'brand_name' | 'package_size'>): string {
  const brand = candidate.brand_name?.trim();
  const name = brand && !candidate.name.toLowerCase().includes(brand.toLowerCase()) ? `${brand} ${candidate.name}` : candidate.name;
  return candidate.package_size ? `${name} · ${candidate.package_size}` : name;
}

function isoDay(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

// „09.12.2026“ oder „09.12.26“ → „2026-12-09“.
export function parseReceiptDate(input: string): string | undefined {
  const match = input.trim().match(/^(\d{1,2})\.(\d{1,2})\.(\d{2}|\d{4})$/);
  if (!match) return undefined;
  const year = match[3].length === 2 ? 2000 + Number(match[3]) : Number(match[3]);
  const month = Number(match[2]);
  const day = Number(match[1]);
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return undefined;
  return isoDay(date);
}

// „2026-12-09“ → „09.12.2026“.
export function formatReceiptDate(iso: string): string {
  const [year, month, day] = iso.split('-');
  return `${day}.${month}.${year}`;
}

export function todayIso(today = new Date()): string {
  return isoDay(today);
}

// Fehlertext für das Kaufdatum oder undefined.
export function purchaseDateProblem(iso: string | undefined, today = new Date()): string | undefined {
  if (!iso) return 'Bitte gib das Kaufdatum ein, z. B. 09.12.2026.';
  if (iso > isoDay(today)) return 'Das Kaufdatum darf nicht in der Zukunft liegen.';
  const oldest = isoDay(new Date(today.getFullYear(), today.getMonth(), today.getDate() - RECEIPT_MAX_AGE_DAYS));
  if (iso < oldest) return 'Der Bon ist älter als 30 Tage. Solche Bons können wir leider nicht mehr annehmen.';
  return undefined;
}

const ITEM_FIELDS: Record<string, string> = {
  unit_price: 'Preis', quantity: 'Menge', discount: 'Rabatt', article_id: 'Artikel', name: 'Name',
};

// Fehlercodes des Servers (Meldungstext der PostgREST-Antwort) → freundlicher Text.
export function receiptErrorMessage(status: number, message = ''): string {
  if (status === 401 || message === 'login_required') return 'Bitte melde dich an, um einen Kassenbon zu senden.';
  if (message === 'rate_limited') return 'Du hast heute schon viele Bons geschickt. Bitte versuche es morgen erneut.';
  if (message === 'duplicate') return 'Diesen Bon hast du schon gesendet. Danke!';
  if (message === 'photo_required') return 'Bitte füge ein Foto vom Bon hinzu.';
  if (message === 'photo_missing') return 'Das Foto ist nicht angekommen. Bitte versuche es erneut.';
  if (message === 'invalid_field:lines') return 'Auf dem Foto wurde kein lesbarer Bontext gefunden. Bitte versuche ein schärferes Foto.';
  if (message === 'invalid_field:purchased_on') return 'Das Kaufdatum muss in den letzten 30 Tagen liegen und darf nicht in der Zukunft sein.';
  if (message === 'invalid_field:retailer_id' || message === 'invalid_field:store_id') return 'Bitte wähle den Markt aus.';
  if (message === 'invalid_field:items') return 'Bitte behalte mindestens eine Position (höchstens 100).';
  const item = message.match(/^invalid_field:items\.(\d+)(?:\.(\w+))?$/);
  if (item) {
    const label = item[2] ? ITEM_FIELDS[item[2]] : undefined;
    return `Bitte prüfe Position ${item[1]}${label ? ` (${label})` : ''}.`;
  }
  return GENERIC_MESSAGE;
}

export type ReceiptDraftItem = {
  item: ReceiptPreviewItem;
  articleId?: string;
};

export type ReceiptDraft = {
  retailerId: string;
  storeId?: string | null;
  purchasedOn: string;
  photoPath: string;
  items: ReceiptDraftItem[];
};

function money(value: number): number {
  return Math.round(value * 100) / 100;
}

// p_receipt für submit_receipt. Name = Bon-Text aus der Vorschau (daraus lernt der Server die Zuordnung).
export function receiptSubmitBody(draft: ReceiptDraft) {
  return {
    retailer_id: draft.retailerId,
    store_id: draft.storeId ?? null,
    purchased_on: draft.purchasedOn,
    photo_path: draft.photoPath,
    items: draft.items.slice(0, RECEIPT_MAX_ITEMS).map(({ item, articleId }) => ({
      line_text: item.line_text.slice(0, 200),
      name: item.name.slice(0, 200),
      quantity: item.quantity,
      unit_price: money(item.unit_price),
      ...(item.discount && item.discount > 0 ? { discount: money(item.discount) } : {}),
      ...(item.discount_text ? { discount_text: item.discount_text.slice(0, 200) } : {}),
      is_weighed: Boolean(item.is_weighed),
      article_id: articleId ?? null,
    })),
  };
}

type Endpoint = { url: string; anonKey: string };

function endpoint(dependencies: ReceiptDependencies): Endpoint | undefined {
  const url = dependencies.url ?? process.env.EXPO_PUBLIC_SUPABASE_URL;
  const anonKey = dependencies.anonKey ?? process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
  return url && anonKey ? { url, anonKey } : undefined;
}

async function rpc(name: string, body: unknown, session: ReceiptSession, target: Endpoint, dependencies: ReceiptDependencies) {
  const response = await (dependencies.fetch ?? fetch)(`${target.url}/rest/v1/rpc/${name}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: target.anonKey, Authorization: `Bearer ${session.access_token}` },
    body: JSON.stringify(body),
  });
  const data = await response.json().catch(() => undefined);
  return { ok: response.ok, status: response.status, data };
}

function errorText(status: number, data: unknown): string {
  const message = typeof (data as { message?: unknown })?.message === 'string' ? (data as { message: string }).message : '';
  return receiptErrorMessage(status, message);
}

export type PreviewResult =
  | { status: 'ok'; preview: ReceiptPreview }
  | { status: 'not_available' }
  | { status: 'error'; message: string };

function normalizePreview(data: unknown): ReceiptPreview | undefined {
  const raw = data as Partial<ReceiptPreview> | undefined;
  if (!raw || !Array.isArray(raw.items)) return undefined;
  return {
    retailer_id: typeof raw.retailer_id === 'string' ? raw.retailer_id : null,
    retailer_hint: typeof raw.retailer_hint === 'string' ? raw.retailer_hint : null,
    purchased_on: typeof raw.purchased_on === 'string' ? raw.purchased_on : null,
    items: raw.items
      .filter((item) => typeof item?.name === 'string' && typeof item.unit_price === 'number' && typeof item.quantity === 'number')
      .map((item) => ({ ...item, line_text: item.line_text ?? item.name, candidates: Array.isArray(item.candidates) ? item.candidates : [] })),
    skipped: Array.isArray(raw.skipped) ? raw.skipped : [],
  };
}

// Erst hier verlässt der erkannte Bon-Text das Gerät (nach dem Antippen von „Bon prüfen“).
export async function previewReceipt(
  lines: readonly string[],
  retailerId: string | null,
  session: ReceiptSession | null | undefined,
  dependencies: ReceiptDependencies = {},
): Promise<PreviewResult> {
  if (!isReceiptSession(session)) return { status: 'error', message: receiptErrorMessage(401) };
  const target = endpoint(dependencies);
  if (!target) return { status: 'not_available' };
  const cleaned = lines.map((line) => line.slice(0, 200)).slice(0, 200);
  if (!cleaned.some((line) => line.trim())) return { status: 'error', message: receiptErrorMessage(400, 'invalid_field:lines') };
  try {
    const { ok, status, data } = await rpc('receipt_preview', { p_lines: cleaned, p_retailer_id: retailerId }, session, target, dependencies);
    const preview = ok ? normalizePreview(data) : undefined;
    return preview ? { status: 'ok', preview } : { status: 'error', message: errorText(status, data) };
  } catch {
    return { status: 'error', message: NETWORK_MESSAGE };
  }
}

class ReceiptError extends Error {}

export async function uploadReceiptPhoto(photo: ReceiptPhoto, session: ReceiptSession, dependencies: ReceiptDependencies): Promise<string> {
  if (photo.size !== undefined && photo.size > MAX_PHOTO_BYTES) throw new ReceiptError(PHOTO_SIZE_MESSAGE);
  if (!dependencies.supabase) throw new ReceiptError('Der Foto-Upload ist gerade nicht verfügbar. Bitte versuche es später.');
  const response = await (dependencies.fetch ?? fetch)(photo.uri);
  if (!response.ok) throw new ReceiptError('Das Foto konnte nicht gelesen werden. Bitte wähle es erneut aus.');
  const bytes = await response.arrayBuffer();
  if (bytes.byteLength > MAX_PHOTO_BYTES) throw new ReceiptError(PHOTO_SIZE_MESSAGE);
  const path = reportPhotoPath(session.user.id, photo.mime, dependencies.uuid ?? randomUUID);
  const { error } = await dependencies.supabase.storage.from(RECEIPT_BUCKET).upload(path, bytes, {
    contentType: photo.mime,
    upsert: false,
    headers: { Authorization: `Bearer ${session.access_token}` },
  });
  if (error) {
    const status = Number((error as { statusCode?: string }).statusCode);
    throw new ReceiptError(status === 401 || status === 403 ? receiptErrorMessage(401) : 'Das Foto konnte nicht hochgeladen werden. Bitte versuche es erneut.');
  }
  return path;
}

export type SubmitResult =
  | { status: 'sent'; id: string }
  | { status: 'not_available' }
  // photoPath: schon hochgeladenes Foto, beim nächsten Versuch wiederverwenden (fehlt bei photo_missing).
  | { status: 'error'; message: string; photoPath?: string };

// Lädt das Foto hoch (falls noch nicht geschehen) und reicht den Bon ein.
export async function submitReceipt(
  draft: Omit<ReceiptDraft, 'photoPath'> & { photo: ReceiptPhoto; photoPath?: string },
  session: ReceiptSession | null | undefined,
  dependencies: ReceiptDependencies = {},
): Promise<SubmitResult> {
  if (!isReceiptSession(session)) return { status: 'error', message: receiptErrorMessage(401) };
  const target = endpoint(dependencies);
  if (!target) return { status: 'not_available' };
  let photoPath = draft.photoPath;
  try {
    photoPath ??= await uploadReceiptPhoto(draft.photo, session, dependencies);
    const { ok, status, data } = await rpc('submit_receipt', { p_receipt: receiptSubmitBody({ ...draft, photoPath }) }, session, target, dependencies);
    if (ok && typeof data === 'string') return { status: 'sent', id: data };
    const message = typeof (data as { message?: unknown })?.message === 'string' ? (data as { message: string }).message : '';
    return { status: 'error', message: errorText(status, data), photoPath: message === 'photo_missing' ? undefined : photoPath };
  } catch (error) {
    return { status: 'error', message: error instanceof ReceiptError ? error.message : NETWORK_MESSAGE, photoPath };
  }
}
