// Öffnungszeiten im OpenStreetMap-Format (opening_hours), z. B.
// „Mo-Fr 08:00-20:00; Sa 08:00-18:00; Su,PH off“. Gelesen werden die üblichen Formen:
// Tage und Tagesbereiche (Mo-Fr, Mo,We,Fr, Fr-Mo), mehrere Zeiträume je Tag (08:00-12:00,14:00-18:00),
// mehrere Regeln mit „;“ (spätere Regeln ersetzen frühere für dieselben Tage), „off“/„closed“,
// Feiertage („PH“) und „24/7“. Alles andere (Monate, Wochen, Kommentare, Sonnenaufgang …) gilt als
// unklar: dann gibt es kein Ergebnis und die App zeigt nur die Rohzeile, ohne „Geöffnet bis“.

// Minuten seit Mitternacht; `to` darf über 1440 liegen (über Mitternacht hinaus).
export type Period = { from: number; to: number };

export type OpeningHours = {
  // Montag = 0 … Sonntag = 6; leere Liste = geschlossen.
  days: Period[][];
  // Feiertage (PH); undefined = keine Angabe, dann können die Zeiten an Feiertagen abweichen.
  holidays?: Period[];
};

const DAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
const DAY = '(?:Mo|Tu|We|Th|Fr|Sa|Su)';
const SELECTOR_PART = `(?:${DAY}(?:\\s*-\\s*${DAY})?|PH)`;
const RULE = new RegExp(`^(${SELECTOR_PART}(?:\\s*,\\s*${SELECTOR_PART})*)?\\s*(.*)$`);
const TIME_RANGE = /^(\d{1,2}):(\d{2})\s*-\s*(\d{1,2}):(\d{2})$/;
const ALL_DAY: Period = { from: 0, to: 24 * 60 };

type Rule = { days: number[]; holiday: boolean; periods: Period[] };

function parseSelector(selector: string | undefined): { days: number[]; holiday: boolean } {
  if (!selector) return { days: [0, 1, 2, 3, 4, 5, 6], holiday: false };
  const days = new Set<number>();
  let holiday = false;
  for (const part of selector.split(',').map((item) => item.trim())) {
    if (part === 'PH') {
      holiday = true;
      continue;
    }
    const [first, last = first] = part.split('-').map((item) => DAYS.indexOf(item.trim()));
    // Bereiche dürfen über den Sonntag laufen, z. B. Fr-Mo.
    for (let day = first; ; day = (day + 1) % 7) {
      days.add(day);
      if (day === last) break;
    }
  }
  return { days: [...days].sort(), holiday };
}

function parsePeriods(text: string): Period[] | undefined {
  const value = text.trim().toLowerCase();
  if (value === 'off' || value === 'closed') return [];
  if (value === '' || value === 'open') return undefined;
  const periods: Period[] = [];
  for (const range of value.split(',')) {
    const match = range.trim().match(TIME_RANGE);
    if (!match) return undefined;
    const [from, to] = [[match[1], match[2]], [match[3], match[4]]].map(([hours, minutes]) => Number(hours) * 60 + Number(minutes));
    if (from > 24 * 60 || to > 24 * 60 || Number(match[2]) > 59 || Number(match[4]) > 59) return undefined;
    // 22:00-02:00 geht bis 2 Uhr am Folgetag.
    periods.push({ from, to: to <= from ? to + 24 * 60 : to });
  }
  return periods;
}

function parseRule(text: string): Rule | undefined {
  const match = text.trim().match(RULE);
  if (!match) return undefined;
  const periods = parsePeriods(match[2]);
  if (!periods) return undefined;
  return { ...parseSelector(match[1]), periods };
}

// Weitere Regel nach Komma („Mo-Fr 08:00-20:00, Sa 08:00-14:00“): nur ein Komma direkt nach einer
// Uhrzeit oder „off“, auf das ein Tag folgt. Kommas zwischen Tagen oder Zeiträumen bleiben.
function splitAdditionalRules(rule: string): string[] {
  const parts: string[] = [];
  const separator = /,\s*(?=(?:Mo|Tu|We|Th|Fr|Sa|Su|PH)\b)/g;
  let start = 0;
  for (let match = separator.exec(rule); match; match = separator.exec(rule)) {
    if (/(\d|off|closed)$/i.test(rule.slice(start, match.index).trimEnd())) {
      parts.push(rule.slice(start, match.index));
      start = match.index + match[0].length;
    }
  }
  parts.push(rule.slice(start));
  return parts;
}

export function parseOpeningHours(raw?: string): OpeningHours | undefined {
  const text = raw?.trim();
  if (!text) return undefined;
  if (text === '24/7') return { days: DAYS.map(() => [ALL_DAY]), holidays: [ALL_DAY] };
  const days: (Period[] | undefined)[] = DAYS.map(() => undefined);
  let holidays: Period[] | undefined;
  for (const part of text.split(';')) {
    if (!part.trim()) continue;
    for (const piece of splitAdditionalRules(part)) {
      const rule = parseRule(piece);
      if (!rule) return undefined;
      // Spätere Regeln ersetzen frühere für dieselben Tage (wie in OpenStreetMap).
      for (const day of rule.days) days[day] = rule.periods;
      if (rule.holiday) holidays = rule.periods;
    }
  }
  if (days.every((day) => day === undefined)) return undefined;
  // Nicht genannte Tage sind geschlossen.
  return { days: days.map((day) => day ?? []), ...(holidays ? { holidays } : {}) };
}

const pad = (value: number) => String(value).padStart(2, '0');

// 480 → „08:00“, 1440 → „24:00“, 1560 → „02:00“ (Folgetag).
export function formatTime(minutes: number): string {
  const value = minutes > 24 * 60 ? minutes - 24 * 60 : minutes;
  return `${pad(Math.floor(value / 60))}:${pad(value % 60)}`;
}

// „08:00 – 12:00, 14:00 – 18:00“ oder „geschlossen“.
export function formatPeriods(periods: Period[]): string {
  return periods.length ? periods.map((period) => `${formatTime(period.from)} – ${formatTime(period.to)}`).join(', ') : 'geschlossen';
}

// Gesetzliche Feiertage, die in ganz Deutschland gelten. Regionale Feiertage (z. B. Fronleichnam,
// Reformationstag) hängen vom Bundesland ab; dafür steht in der App der Hinweis, dass Zeiten abweichen können.
export function isNationwideHoliday(date: Date): boolean {
  const year = date.getFullYear();
  const key = `${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  if (['01-01', '05-01', '10-03', '12-25', '12-26'].includes(key)) return true;
  // Ostersonntag nach der Gaußschen Osterformel (anonymer gregorianischer Algorithmus).
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  const easter = Date.UTC(year, month - 1, day);
  const offset = Math.round((Date.UTC(year, date.getMonth(), date.getDate()) - easter) / 86_400_000);
  // Karfreitag, Ostermontag, Christi Himmelfahrt, Pfingstmontag.
  return [-2, 1, 39, 50].includes(offset);
}

export type OpeningStatus =
  | { kind: 'open'; until: string }
  | { kind: 'closed' }
  // Heute ist Feiertag und für Feiertage gibt es keine Angabe.
  | { kind: 'holiday-unknown' };

// Montag = 0 … Sonntag = 6.
export const weekdayIndex = (date: Date) => (date.getDay() + 6) % 7;

// Geöffnet oder geschlossen „jetzt“, mit Uhrzeit, bis wann geöffnet ist.
export function openingStatus(hours: OpeningHours, now: Date = new Date()): OpeningStatus {
  const minutes = now.getHours() * 60 + now.getMinutes();
  const today = weekdayIndex(now);
  let todays = hours.days[today];
  if (isNationwideHoliday(now)) {
    if (!hours.holidays) return { kind: 'holiday-unknown' };
    todays = hours.holidays;
  }
  const current = todays.find((period) => minutes >= period.from && minutes < period.to);
  if (current) return { kind: 'open', until: formatTime(current.to) };
  // Noch offen vom Vortag (z. B. 22:00-02:00).
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const previous = isNationwideHoliday(yesterday) && hours.holidays ? hours.holidays : hours.days[weekdayIndex(yesterday)];
  const overnight = previous.find((period) => period.to > 24 * 60 && minutes < period.to - 24 * 60);
  return overnight ? { kind: 'open', until: formatTime(overnight.to) } : { kind: 'closed' };
}
