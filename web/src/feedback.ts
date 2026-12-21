// „Korrektur melden / Vorschlag senden“ (API-Vertrag: docs/KORREKTUREN.md).
// Rein bis auf sendFeedback, das den Supabase-Client als Abhängigkeit bekommt (testbar ohne Netz).

import { translator, type MessageKey, type Translate } from "./locales/messages";

export type FeedbackKind = "price" | "offer_ended" | "offer_end_date" | "name" | "package" | "image" | "category" | "other";
// Zusatzfeld je Art: richtiger Preis, Enddatum, Text-Vorschlag oder keins.
export type FeedbackField = "price" | "date" | "text" | null;

export const FEEDBACK_KINDS: { kind: FeedbackKind; label: string; field: FeedbackField; offerOnly?: boolean; fieldLabel?: string; placeholder?: string }[] = [
  { kind: "price", label: "Preis stimmt nicht", field: "price", fieldLabel: "Richtiger Preis in €", placeholder: "z. B. 1,79" },
  { kind: "offer_ended", label: "Angebot ist vorbei", field: null, offerOnly: true },
  { kind: "offer_end_date", label: "Angebot gilt bis …", field: "date", offerOnly: true, fieldLabel: "Angebot gilt bis" },
  { kind: "name", label: "Name oder Marke falsch", field: "text", fieldLabel: "Richtiger Name oder Marke", placeholder: "z. B. Milbona Butter" },
  { kind: "package", label: "Packungsgröße falsch", field: "text", fieldLabel: "Richtige Packungsgröße", placeholder: "z. B. 500 g" },
  { kind: "image", label: "Bild passt nicht", field: null },
  { kind: "category", label: "Falsche Kategorie", field: "text", fieldLabel: "Passende Kategorie", placeholder: "z. B. Milchprodukte" },
  { kind: "other", label: "Vorschlag oder Sonstiges", field: null }
];

export function feedbackKind(kind: FeedbackKind) {
  return FEEDBACK_KINDS.find((entry) => entry.kind === kind)!;
}

export const MAX_PHOTO_BYTES = 3 * 1024 * 1024;
export const PHOTO_TYPES = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" } as const;
export type PhotoMime = keyof typeof PHOTO_TYPES;
export const FEEDBACK_BUCKET = "feedback-photos";

// Worum es geht: das Produkt und, bei „Angebot vorbei?“ an einer Preiszeile, diese Beobachtung.
export type FeedbackContext = {
  productRef: string;
  productName: string;
  articleId?: string;
  gtin?: string;
  observationId?: string;
  retailerName?: string;
  // true, wenn die Meldung an einem Angebotspreis hängt (nur dann gibt es die Angebots-Arten)
  offer?: boolean;
};

// Eingaben wie im Formular (Preis als Text mit Komma, Datum als JJJJ-MM-TT).
export type FeedbackDraft = {
  kind: FeedbackKind;
  message: string;
  suggestedText: string;
  suggestedPrice: string;
  suggestedDate: string;
};

export type FeedbackPhoto = { type: string; size: number };

export function emptyDraft(kind: FeedbackKind): FeedbackDraft {
  return { kind, message: "", suggestedText: "", suggestedPrice: "", suggestedDate: "" };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DAY_MS = 86_400_000;

export function isUuid(value: string | undefined): value is string {
  return Boolean(value && UUID.test(value));
}

// „1,79“, „1.79“ oder „1,79 €“ → 1.79; ungültig oder außerhalb 0–1000 € → null.
export function parsePrice(value: string): number | null {
  const cleaned = value.replace(/€/g, "").trim().replace(",", ".");
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(cleaned)) return null;
  const price = Number(cleaned);
  return price > 0 && price < 1000 ? price : null;
}

// Kalendertag in Ortszeit als JJJJ-MM-TT (abends nicht schon der UTC-Folgetag).
export function localDay(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

// Erlaubter Bereich für das Enddatum wie auf dem Server: 30 Tage zurück bis 120 Tage voraus.
export function dateRange(today: Date) {
  return { min: localDay(new Date(today.getTime() - 30 * DAY_MS)), max: localDay(new Date(today.getTime() + 120 * DAY_MS)) };
}

export type FeedbackProblem = { field: "kind" | "price" | "date" | "text" | "message" | "photo"; message: string };

// Prüfung vor dem Senden; null = alles in Ordnung.
export function validateFeedback(draft: FeedbackDraft, context: FeedbackContext, photo: FeedbackPhoto | null, today = new Date()): FeedbackProblem | null {
  const kind = FEEDBACK_KINDS.find((entry) => entry.kind === draft.kind);
  if (!kind) return { field: "kind", message: "Bitte wähle aus, was nicht stimmt." };
  if (kind.offerOnly && !(context.offer && isUuid(context.observationId))) {
    return { field: "kind", message: "Das geht nur an einem Angebotspreis. Tippe dort auf „Angebot vorbei?“." };
  }
  const price = draft.suggestedPrice.trim();
  if (kind.field === "price" && price && parsePrice(price) === null) {
    return { field: "price", message: "Bitte gib den Preis in Euro an, z. B. 1,79." };
  }
  if (kind.field === "date") {
    const { min, max } = dateRange(today);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(draft.suggestedDate)) return { field: "date", message: "Bitte gib an, bis wann das Angebot gilt." };
    if (draft.suggestedDate < min || draft.suggestedDate > max) {
      return { field: "date", message: "Das Datum darf höchstens 30 Tage zurück und 120 Tage voraus liegen." };
    }
  }
  if (kind.field === "text" && draft.suggestedText.trim().length > 200) return { field: "text", message: "Der Vorschlag darf höchstens 200 Zeichen lang sein." };
  if (draft.message.trim().length > 1000) return { field: "message", message: "Die Nachricht darf höchstens 1000 Zeichen lang sein." };
  if (photo) {
    if (!(photo.type in PHOTO_TYPES)) return { field: "photo", message: "Bitte wähle ein Foto als JPG, PNG oder WebP." };
    if (photo.size > MAX_PHOTO_BYTES) return { field: "photo", message: "Das Foto ist größer als 3 MB. Bitte wähle ein kleineres." };
  }
  const hasDetail = draft.message.trim() || (kind.field === "text" && draft.suggestedText.trim()) || (kind.field === "price" && price) || photo;
  if (!kind.offerOnly && !hasDetail) {
    return { field: "message", message: "Bitte schreib kurz, was nicht stimmt, oder füge ein Foto hinzu." };
  }
  return null;
}

// Parameter für send_product_feedback; leere Felder fehlen ganz.
export function feedbackBody(context: FeedbackContext, draft: FeedbackDraft, photoPath?: string) {
  const kind = feedbackKind(draft.kind);
  const body: Record<string, string | number> = {
    p_kind: draft.kind,
    p_product_ref: context.productRef.slice(0, 200),
    p_product_name: context.productName.trim().slice(0, 200)
  };
  const optional: Record<string, string | number | null | undefined> = {
    p_article_id: isUuid(context.articleId) ? context.articleId : undefined,
    p_observation_id: isUuid(context.observationId) ? context.observationId : undefined,
    p_gtin: context.gtin && /^\d{8,14}$/.test(context.gtin) ? context.gtin : undefined,
    p_retailer_name: context.retailerName?.slice(0, 120),
    p_message: draft.message.trim(),
    p_suggested_text: kind.field === "text" ? draft.suggestedText.trim() : undefined,
    p_suggested_price: kind.field === "price" ? parsePrice(draft.suggestedPrice) : undefined,
    p_suggested_date: kind.field === "date" ? draft.suggestedDate : undefined,
    p_photo_path: photoPath
  };
  for (const [key, value] of Object.entries(optional)) {
    if (value !== undefined && value !== null && value !== "") body[key] = value;
  }
  return body;
}

const FIELD_LABELS: Record<string, MessageKey> = {
  suggested_price: "feedback.field.suggestedPrice",
  suggested_date: "feedback.field.offer_end_date",
  suggested_text: "feedback.field.suggestedText",
  message: "feedback.message",
  photo_path: "feedback.field.photo",
  kind: "feedback.field.kind"
};

export const LOGIN_REQUIRED_MESSAGE = "Bitte melde dich an, um eine Meldung zu senden.";

// Fehler der Datenbank (Meldungstext) bzw. von Storage in freundliche Sätze übersetzen.
type FeedbackError = { message?: string; code?: string; status?: number } | null | undefined;

function feedbackLoginRequired(error: FeedbackError) {
  return error?.message === "login_required" || error?.status === 401 || error?.code === "PGRST301";
}

export function feedbackErrorMessage(error: FeedbackError, t: Translate = translator("de")): string {
  const text = error?.message ?? "";
  if (feedbackLoginRequired(error)) return t("feedback.error.signin");
  if (text === "duplicate") return t("feedback.error.duplicate");
  if (text === "rate_limited") return t("feedback.error.rate");
  if (text === "photo_missing") return t("feedback.error.photo.missing");
  if (text === "invalid_field:message") return t("feedback.error.empty");
  if (text.startsWith("invalid_field:")) {
    const field = text.slice("invalid_field:".length);
    return Object.hasOwn(FIELD_LABELS, field)
      ? t("feedback.error.field", { label: t(FIELD_LABELS[field]) })
      : t("feedback.error.product");
  }
  return t("feedback.error.send");
}

// Pfad im privaten Bucket: <auth.uid()>/<uuid>.<jpg|png|webp>
export function feedbackPhotoPath(userId: string, mime: PhotoMime, uuid: () => string = () => crypto.randomUUID()) {
  return `${userId}/${uuid().toLowerCase()}.${PHOTO_TYPES[mime]}`;
}

// Nur die Teile von supabase-js, die das Senden braucht.
export type FeedbackClient = {
  auth: { getSession(): Promise<{ data: { session: { user: { id: string; is_anonymous?: boolean } } | null } }> };
  storage: { from(bucket: string): { upload(path: string, body: Blob, options: { contentType: string; upsert: boolean }): Promise<{ error: unknown }> } };
  rpc(name: "send_product_feedback", args: Record<string, string | number>): PromiseLike<{ data: unknown; error: { message: string; code?: string } | null }>;
};

export type FeedbackResult =
  | { ok: true; id?: string }
  // photoPath: schon hochgeladenes Foto, beim nächsten Versuch wiederverwenden statt erneut hochladen
  | { ok: false; message: string; loginRequired?: boolean; photoPath?: string };

export async function sendFeedback(
  client: FeedbackClient,
  context: FeedbackContext,
  draft: FeedbackDraft,
  options: { photo?: Blob | null; photoPath?: string; uuid?: () => string; today?: Date; t?: Translate } = {}
): Promise<FeedbackResult> {
  const t = options.t ?? translator("de");
  const photo = options.photo ?? null;
  const problem = validateFeedback(draft, context, photo, options.today);
  if (problem) return { ok: false, message: problem.message };
  try {
    const { data } = await client.auth.getSession();
    const user = data.session?.user;
    if (!user || user.is_anonymous) return { ok: false, message: t("feedback.error.signin"), loginRequired: true };

    let photoPath = options.photoPath;
    if (photo && !photoPath) {
      const path = feedbackPhotoPath(user.id, photo.type as PhotoMime, options.uuid);
      const { error } = await client.storage.from(FEEDBACK_BUCKET).upload(path, photo, { contentType: photo.type, upsert: false });
      if (error) {
        const status = Number((error as { statusCode?: string | number }).statusCode);
        if (status === 401 || status === 403) return { ok: false, message: t("feedback.error.signin"), loginRequired: true };
        return { ok: false, message: t("feedback.error.photo.upload") };
      }
      photoPath = path;
    }

    const { data: rows, error } = await client.rpc("send_product_feedback", feedbackBody(context, draft, photoPath));
    if (error) {
      const message = feedbackErrorMessage(error, t);
      // Nach „photo_missing“ muss das Foto neu hoch, sonst das schon hochgeladene wiederverwenden.
      const keep = error.message === "photo_missing" ? undefined : photoPath;
      return { ok: false, message, loginRequired: feedbackLoginRequired(error) || undefined, photoPath: keep };
    }
    const id = Array.isArray(rows) ? (rows[0] as { id?: string } | undefined)?.id : undefined;
    return { ok: true, id };
  } catch {
    return { ok: false, message: feedbackErrorMessage(null, t) };
  }
}
