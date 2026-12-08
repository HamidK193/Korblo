// Datum einer Preisbeobachtung (Betreiberentscheidung 08.12.2026): am Preis steht nur das
// Datum „03.12.26“, ohne Worte. Vorgelesen wird „Beobachtet am 03.12.2026“, bei alten
// Beobachtungen mit dem Zusatz „möglicherweise veraltet“ (sichtbar nur über die Warnfarbe).

function parts(iso: string): [string, string, string] {
  const [year = '', month = '', day = ''] = iso.slice(0, 10).split('-');
  return [year, month, day];
}

// „2026-12-03“ oder „2026-12-03T08:00:00Z“ → „03.12.26“
export function observedDateText(iso: string): string {
  const [year, month, day] = parts(iso);
  return `${day}.${month}.${year.slice(2)}`;
}

// Zeitraum mehrerer Beobachtungen (Korb, Liste): „03.12.26“, „01.–03.12.26“, „28.11.–03.12.26“
// oder „28.12.25–03.01.26“.
export function observedRangeText(isoDates: readonly string[]): string | undefined {
  const days = [...new Set(isoDates.map((iso) => iso.slice(0, 10)))].sort();
  if (!days.length) return undefined;
  const first = parts(days[0]);
  const last = observedDateText(days[days.length - 1]);
  if (days.length === 1) return last;
  if (first[0] !== parts(days[days.length - 1])[0]) return `${observedDateText(days[0])}–${last}`;
  if (first[1] === parts(days[days.length - 1])[1]) return `${first[2]}.–${last}`;
  return `${first[2]}.${first[1]}.–${last}`;
}

// Vorlesen: „Beobachtet am 03.12.2026“ bzw. „Beobachtet zwischen 01.12.2026 und 03.12.2026“.
export function observedRangeLabel(isoDates: readonly string[]): string | undefined {
  const days = [...new Set(isoDates.map((iso) => iso.slice(0, 10)))].sort();
  if (!days.length) return undefined;
  if (days.length === 1) return observedDateLabel(days[0]);
  const full = (iso: string) => observedDateLabel(iso).replace('Beobachtet am ', '');
  return `Beobachtet zwischen ${full(days[0])} und ${full(days[days.length - 1])}`;
}

// „Beobachtet am 03.12.2026“, alt: „Beobachtet am 03.12.2026, möglicherweise veraltet“
export function observedDateLabel(iso: string, stale = false): string {
  const [year, month, day] = parts(iso);
  return `Beobachtet am ${day}.${month}.${year}${stale ? ', möglicherweise veraltet' : ''}`;
}
