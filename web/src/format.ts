// Gemeinsame Formatierung für Preise, Beobachtungsdaten und Packungsgrößen.

const currency = new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" });
const amount = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 3, useGrouping: false });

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
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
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

export function observationDate(value: string, now = new Date()): ObservationDate | undefined {
  const date = parseDate(value);
  if (!date) return undefined;
  const full = formatDate(value);
  const short = `${twoDigits(date.getDate())}.${twoDigits(date.getMonth() + 1)}.${String(date.getFullYear()).slice(-2)}`;
  const stale = now.getTime() - date.getTime() > STALE_AFTER_DAYS * DAY_MS;
  return { short, full, stale, label: `Beobachtet am ${full}${stale ? ", möglicherweise veraltet" : ""}` };
}

const UNIT_ALIASES: Record<string, string> = {
  kg: "kg", g: "g", gr: "g", mg: "mg", ml: "ml", cl: "cl", l: "l", ltr: "l", liter: "l",
  "stück": "Stück", stk: "Stück", st: "Stück"
};

function formatAmount(value: number, unit: string) {
  // 1000 g → 1 kg, 1500 ml → 1,5 l; krumme Werte bleiben in der kleinen Einheit.
  if ((unit === "g" || unit === "ml") && value >= 1_000 && Number.isInteger(value / 10)) {
    return `${amount.format(value / 1_000)} ${unit === "g" ? "kg" : "l"}`;
  }
  return `${amount.format(value)} ${unit}`;
}

// „200g“ → „200 g“, „1l“ → „1 l“, „1.25 l“ → „1,25 l“, „4x120g“ → „4 × 120 g“.
// Unbekannte Angaben („3er Pack“, „20 WL“) bleiben unverändert.
export function formatPackageSize(value: string | null | undefined): string {
  const text = (value ?? "").replace(/\s+/g, " ").trim();
  if (!text) return "";
  const multipack = /^(\d+)\s*[x×*]\s*(.+)$/i.exec(text);
  if (multipack) {
    const inner = formatPackageSize(multipack[2]);
    return inner === multipack[2].trim() && !/^\d/.test(inner) ? text : `${multipack[1]} × ${inner}`;
  }
  const single = /^(\d+(?:[.,]\d+)?)\s*([a-zA-ZäöüÄÖÜ]+)\.?$/.exec(text);
  if (!single) return text;
  const unit = UNIT_ALIASES[single[2].toLowerCase()];
  const number = Number(single[1].replace(",", "."));
  if (!unit || !Number.isFinite(number)) return text;
  return formatAmount(number, unit);
}
