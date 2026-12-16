// Gemeinsame Formatierung für Preise, Beobachtungsdaten und Packungsgrößen.

const currency = new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" });
const amount = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 3, useGrouping: false });
const isoDay = /^(\d{4})-(\d{2})-(\d{2})$/;
const berlinDay = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Berlin",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function formatEuro(value: number) {
  return currency.format(value);
}

// Ab diesem Alter gilt eine Beobachtung als möglicherweise veraltet (wie im Korbvergleich).
export const STALE_AFTER_DAYS = 30; // wie in der App
const DAY_MS = 24 * 60 * 60 * 1_000;

export type ObservationDate = {
  // „03.12.26“, steht ohne weiteren Text am Preis
  short: string;
  // „03.12.2026“
  full: string;
  stale: boolean;
  // Vorlesetext und Tooltip: „Beobachtet am 03.12.2026“ (+ „, möglicherweise veraltet“)
  label: string;
};

// Reine Datumsangaben („2026-12-03“) als lokalen Tag lesen, damit sich der Tag nicht verschiebt.
export function parseDate(value: string) {
  const dateOnly = isoDay.exec(value);
  const date = dateOnly
    ? new Date(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3]))
    : new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

function twoDigits(value: number) {
  return String(value).padStart(2, "0");
}

export function formatDate(value: string) {
  const date = parseDate(value);
  if (!date) return value;
  return `${twoDigits(date.getDate())}.${twoDigits(date.getMonth() + 1)}.${date.getFullYear()}`;
}

// Gemeinsamer deutscher Kalendertag für Preise und den Verlauf.
export function berlinCalendarDay(timestamp: number) {
  const parts = berlinDay.formatToParts(timestamp);
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((value) => value.type === type)?.value;
  return `${part("year")}-${part("month")}-${part("day")}`;
}

export function observationDate(value: string, now = new Date()): ObservationDate | undefined {
  const date = parseDate(value);
  if (!date) return undefined;
  const [year, month, day] = (isoDay.test(value) ? value : berlinCalendarDay(date.getTime())).split("-");
  const full = `${day}.${month}.${year}`;
  const short = `${day}.${month}.${year.slice(-2)}`;
  const stale = now.getTime() - date.getTime() > STALE_AFTER_DAYS * DAY_MS;
  return { short, full, stale, label: `Beobachtet am ${full}${stale ? ", möglicherweise veraltet" : ""}` };
}

// Geschütztes Leerzeichen zwischen Zahl und Einheit: „150 g“ bricht nie in „150 / g“ um.
export const NBSP = "\u00a0";

const UNIT_ALIASES: Record<string, string> = {
  kg: "kg", kilo: "kg", kilogramm: "kg", kilogram: "kg",
  g: "g", gr: "g", gram: "g", gramm: "g", grams: "g", mg: "mg",
  ml: "ml", milliliter: "ml", cl: "cl", l: "l", ltr: "l", liter: "l", litre: "l",
  "stück": "Stück", stueck: "Stück", stk: "Stück", st: "Stück"
};

function formatAmount(value: number, unit: string) {
  // 1000 g → 1 kg, 1500 ml → 1,5 l; krumme Werte bleiben in der kleinen Einheit.
  if ((unit === "g" || unit === "ml") && value >= 1_000 && Number.isInteger(value / 10)) {
    return `${amount.format(value / 1_000)}${NBSP}${unit === "g" ? "kg" : "l"}`;
  }
  return `${amount.format(value)}${NBSP}${unit}`;
}

// Grundpreis „16,13 € / kg“, ohne Umbruch.
export function formatUnitPrice(value: number, unit: string) {
  return `${formatEuro(value)}${NBSP}/${NBSP}${unit}`;
}

// Fertige Texte wie „Butter · 250 g“: Zahl und Einheit sowie der „·“-Trenner bleiben zusammen.
export function keepUnitsTogether(text: string) {
  return text
    .replace(/(\d)\s+(?=(?:kg|g|mg|ml|cl|l|Stück|Stk|×)(?![\p{L}]))/gu, `$1${NBSP}`)
    .replace(/\s+·\s+/g, `${NBSP}· `);
}

// „200g“ → „200 g“, „1l“ → „1 l“, „1.25 l“ → „1,25 l“, „4x120g“ → „4 × 120 g“, „245 gram“ → „245 g“
// (Leerzeichen jeweils geschützt). Unbekannte Angaben („3er Pack“, „20 WL“) bleiben unverändert.
export function formatPackageSize(value: string | null | undefined): string {
  const text = (value ?? "").replace(/\s+/g, " ").trim();
  if (!text) return "";
  const multipack = /^(\d+)\s*[x×*]\s*(.+)$/i.exec(text);
  if (multipack) {
    const inner = formatPackageSize(multipack[2]);
    return inner === multipack[2].trim() && !/^\d/.test(inner) ? text : `${multipack[1]}${NBSP}×${NBSP}${inner}`;
  }
  const single = /^(\d+(?:[.,]\d+)?)\s*([a-zA-ZäöüÄÖÜ]+)\.?$/.exec(text);
  if (!single) return text;
  const unit = UNIT_ALIASES[single[2].toLowerCase()];
  const number = Number(single[1].replace(",", "."));
  if (!unit || !Number.isFinite(number)) return text;
  return formatAmount(number, unit);
}

// HTML-Zeichen aus Importen („&quot;“, „&amp;“, „&#39;“) genau einmal entschlüsseln; unbekannte
// Folgen wie „Fritz&Felix“ bleiben stehen.
const NAMED_ENTITIES: Record<string, string> = { amp: "&", quot: "\"", apos: "'", lt: "<", gt: ">", nbsp: " " };

export function decodeEntities(text: string): string {
  if (!text.includes("&")) return text;
  return text.replace(/&(#\d{1,7}|#x[0-9a-f]{1,6}|[a-z]{2,6});?/gi, (match, code: string) => {
    if (code[0] !== "#") return NAMED_ENTITIES[code.toLowerCase()] ?? match;
    const value = code[1] === "x" || code[1] === "X" ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
    return Number.isFinite(value) && value > 0 && value <= 0x10ffff ? String.fromCodePoint(value) : match;
  });
}
