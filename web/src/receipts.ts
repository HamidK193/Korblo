// „Kassenbon scannen“ (Server-Vertrag: docs/KASSENBON.md). Rein bis auf die Sende-Funktionen,
// die den Supabase-Client als Abhängigkeit bekommen (testbar ohne Netz).
import { normalizeRetailerName, type ChainId } from "./chains";
import { localDay } from "./feedback";
import { translator, type Translate } from "./locales/messages";

const defaultText = translator("de");

export const RECEIPT_BUCKET = "receipt-photos";
export const MAX_RECEIPT_PHOTO_BYTES = 3 * 1024 * 1024;
export const RECEIPT_LOGIN_MESSAGE = defaultText("receipt.error.login");
// Vorschlag ab diesem Wert vorauswählen (siehe Vertrag), darunter nur anbieten.
export const PRESELECT_SCORE = 0.6;
const MAX_AGE_DAYS = 30;

export type ReceiptCandidate = {
  article_id: string;
  name: string;
  brand_name: string | null;
  package_size: string | null;
  score: number;
  source: "alias" | "match" | string;
};

export type ReceiptPreviewItem = {
  position: number;
  line_text: string;
  name: string;
  quantity: number;
  unit_price: number;
  total?: number | null;
  discount?: number | null;
  discount_text?: string | null;
  is_weighed: boolean;
  candidates: ReceiptCandidate[];
};

export type ReceiptPreview = {
  retailer_id: string | null;
  retailer_hint: string | null;
  purchased_on: string | null;
  items: ReceiptPreviewItem[];
  skipped: { line_text: string; reason: string }[];
};

// Netto: eine Kette mit zwei Firmen (docs/KETTEN.md). In der Auswahl ein Eintrag „Netto“, der Bon behält aber
// immer die genaue Firma (docs/KASSENBON.md, „Netto: welche Firma?“).
export const NETTO_CHAIN = "netto";
export const NETTO_MEMBERS = [
  { retailerId: "netto_md", name: "Netto Marken-Discount" },
  { retailerId: "netto_dansk", name: "Netto mit Hund (Stavenhagen)" }
] as const;
export type NettoMemberId = (typeof NETTO_MEMBERS)[number]["retailerId"];
export const NETTO_MEMBER_PROBLEM = defaultText("receipt.error.netto");

export function isNettoMember(retailerId: string | null | undefined): retailerId is NettoMemberId {
  return NETTO_MEMBERS.some((member) => member.retailerId === retailerId);
}

// Ketten für die Auswahl: Kette der App (Logo) → retailers.id auf dem Server; „netto“ = Firma über die Netto-Frage.
export const RECEIPT_CHAINS: { retailerId: string; name: string; chainId?: ChainId }[] = [
  { retailerId: "lidl", name: "Lidl", chainId: "lidl" },
  { retailerId: "aldi_sued", name: "Aldi Süd", chainId: "aldi" },
  { retailerId: "aldi_nord", name: "Aldi Nord", chainId: "aldi_nord" },
  { retailerId: "rewe", name: "Rewe", chainId: "rewe" },
  { retailerId: "edeka", name: "Edeka", chainId: "edeka" },
  { retailerId: "kaufland", name: "Kaufland", chainId: "kaufland" },
  { retailerId: "penny", name: "Penny", chainId: "penny" },
  { retailerId: NETTO_CHAIN, name: "Netto", chainId: "netto" },
  { retailerId: "norma", name: "Norma", chainId: "norma" },
  { retailerId: "combi", name: "Combi", chainId: "combi" },
  { retailerId: "globus", name: "Globus" },
  { retailerId: "marktkauf", name: "Marktkauf" },
  { retailerId: "nahkauf", name: "nahkauf" },
  { retailerId: "tegut", name: "tegut" },
  { retailerId: "famila", name: "famila" },
  { retailerId: "hit", name: "HIT" }
];

// Eintrag der Auswahl zu einer retailers.id; beide Netto-Firmen gehören zum Eintrag „Netto“.
export function receiptChain(retailerId: string | null | undefined) {
  const id = isNettoMember(retailerId) ? NETTO_CHAIN : retailerId;
  return RECEIPT_CHAINS.find((chain) => chain.retailerId === id);
}

// Hinweise auf die Netto-Firma, als ganze Wörter in der Vergleichsschreibweise (normalizeRetailerName).
// strong: zeigt auch, dass es ein Netto-Bon ist; sonst zählt der Hinweis nur, wenn Netto gewählt ist.
// Gleiche Liste in Android (lib/receipts.ts) und iPhone (ReceiptNetto.swift); Fälle: data/fixtures/receipt-netto-cases.json.
const NETTO_CLUES: readonly { member: NettoMemberId; words: string; strong?: true }[] = [
  { member: "netto_md", words: "netto marken", strong: true },
  { member: "netto_md", words: "netto md", strong: true },
  { member: "netto_md", words: "marken discount", strong: true },
  { member: "netto_md", words: "maxhuette" },
  { member: "netto_md", words: "maxhutte" },
  { member: "netto_md", words: "netto online" },
  { member: "netto_dansk", words: "netto aps", strong: true },
  { member: "netto_dansk", words: "netto stavenhagen", strong: true },
  { member: "netto_dansk", words: "aps co kg" },
  { member: "netto_dansk", words: "netto de" },
  { member: "netto_dansk", words: "salling group" }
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
export function receiptNettoMember(preview: Pick<ReceiptPreview, "retailer_hint">, lines: readonly string[]): NettoMemberId | null {
  const found = new Set(detectNetto(lines).members);
  if (isNettoMember(preview.retailer_hint)) found.add(preview.retailer_hint);
  return found.size === 1 ? [...found][0] : null;
}

// Auswahl nach der ersten Vorschau: choice = Eintrag der Auswahl (retailers.id oder „netto“), member = Netto-Firma.
export function initialReceiptChoice(
  preview: Pick<ReceiptPreview, "retailer_id" | "retailer_hint">,
  lines: readonly string[]
): { choice: string | null; member: NettoMemberId | null } {
  const recognized = isNettoMember(preview.retailer_hint)
    || (!preview.retailer_id && !preview.retailer_hint && detectNetto(lines).netto);
  if (recognized) return { choice: NETTO_CHAIN, member: receiptNettoMember(preview, lines) };
  return { choice: preview.retailer_id && receiptChain(preview.retailer_id) ? preview.retailer_id : null, member: null };
}

// retailer_id für den Bon. Bei Netto entscheidet eine gewählte Filiale (ihr Händler), sonst die Netto-Frage;
// ohne Firma bleibt es „netto“ und receiptDraftProblem sperrt das Senden.
export function receiptRetailerId(choice: string | null, member: NettoMemberId | null, storeRetailerId?: string | null): string | null {
  if (choice !== NETTO_CHAIN) return choice;
  if (isNettoMember(storeRetailerId)) return storeRetailerId;
  return member ?? NETTO_CHAIN;
}

// Erkannte Kette, die es bei Korblo (noch) nicht gibt, z. B. dm oder Rossmann.
const HINT_NAMES: Record<string, string> = { dm: "dm", rossmann: "Rossmann", aldi: "Aldi" };
export function unknownChainHint(preview: Pick<ReceiptPreview, "retailer_id" | "retailer_hint">, t: Translate = defaultText): string | null {
  if (preview.retailer_id || !preview.retailer_hint || receiptChain(preview.retailer_hint)) return null;
  if (preview.retailer_hint === "aldi") return t("receipt.store.aldi");
  const name = HINT_NAMES[preview.retailer_hint] ?? preview.retailer_hint;
  return t("receipt.store.unsupported", { name });
}

// Bester Vorschlag, wenn er sicher genug ist (bestätigte Zuordnung oder Ähnlichkeit ≥ 0,6).
export function preselectedCandidate(candidates: readonly ReceiptCandidate[]): ReceiptCandidate | null {
  const best = candidates[0];
  if (!best) return null;
  return best.source === "alias" || best.score >= PRESELECT_SCORE ? best : null;
}

const DAY_MS = 86_400_000;

// Erlaubtes Kaufdatum: heute bis 30 Tage zurück (Ortszeit; der Server rechnet mit deutscher Zeit).
export function purchaseDateRange(today = new Date()) {
  return { min: localDay(new Date(today.getTime() - MAX_AGE_DAYS * DAY_MS)), max: localDay(today) };
}

export function purchaseDateProblem(value: string, today = new Date(), t: Translate = defaultText): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return t("receipt.error.date.required");
  const { min, max } = purchaseDateRange(today);
  if (value > max) return t("receipt.error.date.future");
  if (value < min) return t("receipt.error.date.cutoff");
  return null;
}

// Eine Position im Prüf-Bildschirm.
export type ReceiptDraftItem = {
  item: ReceiptPreviewItem;
  article: { id: string; label: string } | null;
  dropped: boolean;
};

export function candidateLabel(candidate: Pick<ReceiptCandidate, "name" | "brand_name" | "package_size">) {
  const brand = candidate.brand_name && !candidate.name.toLowerCase().includes(candidate.brand_name.toLowerCase()) ? `${candidate.brand_name} ` : "";
  return `${brand}${candidate.name}${candidate.package_size ? ` · ${candidate.package_size}` : ""}`;
}

export function draftItems(preview: ReceiptPreview): ReceiptDraftItem[] {
  return preview.items.map((item) => {
    const candidate = preselectedCandidate(item.candidates ?? []);
    return { item, article: candidate ? { id: candidate.article_id, label: candidateLabel(candidate) } : null, dropped: false };
  });
}

export type ReceiptDraft = {
  retailerId: string | null;
  storeId?: string | null;
  purchasedOn: string;
  items: ReceiptDraftItem[];
};

const round = (value: number, digits: number) => Math.round(value * 10 ** digits) / 10 ** digits;

// Was fehlt noch vor dem Senden? null = alles in Ordnung.
export function receiptDraftProblem(draft: ReceiptDraft, today = new Date(), t: Translate = defaultText): string | null {
  if (!draft.retailerId) return t("receipt.error.store");
  if (draft.retailerId === NETTO_CHAIN) return t("receipt.error.netto");
  const dateProblem = purchaseDateProblem(draft.purchasedOn, today, t);
  if (dateProblem) return dateProblem;
  const kept = draft.items.filter((entry) => !entry.dropped);
  if (!kept.length) return t("receipt.error.items.empty");
  if (kept.length > 100) return t("receipt.error.items.maximum");
  if (!kept.some((entry) => entry.article)) return t("receipt.error.items.unmatched");
  return null;
}

// Parameter für submit_receipt; die Reihenfolge der Positionen wird ihre Nummer auf dem Server.
export function receiptBody(draft: ReceiptDraft, photoPath: string) {
  return {
    retailer_id: draft.retailerId,
    store_id: draft.storeId ?? null,
    purchased_on: draft.purchasedOn,
    photo_path: photoPath,
    items: draft.items
      .filter((entry) => !entry.dropped)
      .map(({ item, article }) => {
        const discount = item.discount && item.discount > 0 ? round(item.discount, 2) : null;
        return {
          line_text: item.line_text.slice(0, 200),
          name: item.name.slice(0, 200),
          quantity: item.is_weighed ? round(item.quantity, 3) : Math.round(item.quantity),
          unit_price: round(item.unit_price, 2),
          ...(discount ? { discount, discount_text: item.discount_text?.slice(0, 200) ?? null } : {}),
          is_weighed: Boolean(item.is_weighed),
          article_id: article?.id ?? null
        };
      })
  };
}

const ITEM_FIELDS = ["unit_price", "quantity", "discount", "article_id", "name"] as const;

function isItemField(field: string): field is typeof ITEM_FIELDS[number] {
  return ITEM_FIELDS.some((value) => value === field);
}

type DbError = { message?: string; code?: string; status?: number } | null | undefined;

function receiptLoginRequired(error: DbError) {
  return error?.message === "login_required" || error?.status === 401 || error?.code === "PGRST301";
}

// Nur bekannte Servermeldungen in UI-Text umsetzen.
export function receiptErrorMessage(error: DbError, t: Translate = defaultText): string {
  const text = error?.message ?? "";
  if (receiptLoginRequired(error)) return t("receipt.error.login");
  if (text === "rate_limited") return t("receipt.error.rate");
  if (text === "duplicate") return t("receipt.error.duplicate");
  if (text === "photo_required") return t("receipt.error.photo.required");
  if (text === "photo_missing") return t("receipt.error.photo.missing");
  if (text === "invalid_field:lines") return t("receipt.preview.noText");
  if (text === "invalid_field:purchased_on") return t("receipt.error.date.invalid");
  if (text === "invalid_field:retailer_id" || text === "invalid_field:store_id") return t("receipt.error.store");
  if (text === "invalid_field:items") return t("receipt.error.items.invalid");
  const item = /^invalid_field:items\.(\d+)(?:\.(\w+))?$/.exec(text);
  if (item) {
    const [, position, field] = item;
    return field && isItemField(field)
      ? t("receipt.error.position.field", { position, field: t(`receipt.field.${field}`) })
      : t("receipt.error.position", { position });
  }
  return t("receipt.error.send");
}

// Pfad im privaten Bucket: <auth.uid()>/<uuid>.jpg (das Foto wird vorher als JPEG verkleinert).
export function receiptPhotoPath(userId: string, uuid: () => string = () => crypto.randomUUID()) {
  return `${userId}/${uuid().toLowerCase()}.jpg`;
}

// Nur die Teile von supabase-js, die der Bon braucht.
export type ReceiptClient = {
  auth: { getSession(): Promise<{ data: { session: { user: { id: string; is_anonymous?: boolean } } | null } }> };
  storage: { from(bucket: string): { upload(path: string, body: Blob, options: { contentType: string; upsert: boolean }): Promise<{ error: unknown }> } };
  rpc(name: string, args: Record<string, unknown>): PromiseLike<{ data: unknown; error: { message: string; code?: string } | null }>;
};

export type PreviewResult = { ok: true; preview: ReceiptPreview } | { ok: false; message: string; loginRequired?: boolean };

function isPreview(value: unknown): value is ReceiptPreview {
  return Boolean(value && typeof value === "object" && Array.isArray((value as ReceiptPreview).items));
}

// Erst hier verlässt der erkannte Text das Gerät (nach „Bon prüfen“).
export async function previewReceipt(client: ReceiptClient, lines: readonly string[], retailerId: string | null = null, t: Translate = defaultText): Promise<PreviewResult> {
  const cleaned = lines.map((line) => line.slice(0, 200)).slice(0, 200);
  if (!cleaned.some((line) => line.trim())) return { ok: false, message: receiptErrorMessage({ message: "invalid_field:lines" }, t) };
  try {
    const { data, error } = await client.rpc("receipt_preview", { p_lines: cleaned, p_retailer_id: retailerId });
    if (error) {
      const message = receiptErrorMessage(error, t);
      if (!error.message || !/^[a-z_:.0-9]+$/.test(error.message)) {
        return { ok: false, message: receiptLoginRequired(error) ? message : t("receipt.error.preview") };
      }
      return { ok: false, message, loginRequired: receiptLoginRequired(error) || undefined };
    }
    if (!isPreview(data)) return { ok: false, message: t("receipt.error.preview") };
    return { ok: true, preview: { ...data, skipped: data.skipped ?? [] } };
  } catch {
    return { ok: false, message: t("receipt.error.network") };
  }
}

export type SubmitResult =
  | { ok: true; id: string | null }
  // photoPath: schon hochgeladenes Foto, beim nächsten Versuch wiederverwenden (je Foto nur ein Bon)
  | { ok: false; message: string; loginRequired?: boolean; photoPath?: string };

export async function submitReceipt(
  client: ReceiptClient,
  draft: ReceiptDraft,
  options: { photo: Blob | null; photoPath?: string; uuid?: () => string; today?: Date; t?: Translate }
): Promise<SubmitResult> {
  const t = options.t ?? defaultText;
  const problem = receiptDraftProblem(draft, options.today, t);
  if (problem) return { ok: false, message: problem };
  if (!options.photo && !options.photoPath) return { ok: false, message: receiptErrorMessage({ message: "photo_required" }, t) };
  let photoPath = options.photoPath;
  try {
    const { data } = await client.auth.getSession();
    const user = data.session?.user;
    if (!user || user.is_anonymous) return { ok: false, message: t("receipt.error.login"), loginRequired: true };

    if (!photoPath && options.photo) {
      if (options.photo.size > MAX_RECEIPT_PHOTO_BYTES) return { ok: false, message: t("receipt.error.photo.large") };
      const path = receiptPhotoPath(user.id, options.uuid);
      const { error } = await client.storage.from(RECEIPT_BUCKET).upload(path, options.photo, { contentType: "image/jpeg", upsert: false });
      if (error) {
        const status = Number((error as { statusCode?: string | number }).statusCode);
        if (status === 401 || status === 403) return { ok: false, message: t("receipt.error.login"), loginRequired: true };
        return { ok: false, message: t("receipt.error.photo.upload") };
      }
      photoPath = path;
    }

    const { data: id, error } = await client.rpc("submit_receipt", { p_receipt: receiptBody(draft, photoPath!) });
    if (error) {
      const message = receiptErrorMessage(error, t);
      // Nach „photo_missing“ muss das Foto neu hoch, sonst das schon hochgeladene wiederverwenden.
      const keep = error.message === "photo_missing" ? undefined : photoPath;
      return { ok: false, message, loginRequired: receiptLoginRequired(error) || undefined, photoPath: keep };
    }
    return { ok: true, id: typeof id === "string" ? id : null };
  } catch {
    return { ok: false, message: t("receipt.error.network"), photoPath };
  }
}
