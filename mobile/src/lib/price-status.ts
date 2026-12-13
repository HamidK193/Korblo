import type { PriceDataStatus } from '@/state/app-state';

// Texte zur Herkunft der Preise (Profil, Datenquellen), abgeleitet aus dem Ladezustand wie auf
// iPhone und Web. Kein „Stand“: Preise sind Beobachtungen mit eigenem Datum am Preis; genannt
// wird nur, wann sie auf dieses Gerät geladen wurden. Demo-Hinweise nur im Demo-Modus.

const pad = (value: number) => String(value).padStart(2, '0');

// Ladezeitpunkt (ISO) als lokales Datum „09.12.26“.
export function loadedDay(iso: string | undefined): string | undefined {
  if (!iso) return undefined;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return undefined;
  return `${pad(date.getDate())}.${pad(date.getMonth() + 1)}.${String(date.getFullYear()).slice(2)}`;
}

const isDemo = (status: Pick<PriceDataStatus, 'kind'>) => status.kind === 'demo' || status.kind === 'offline';

// Kurz für die Zeile „Datenquellen“ im Profil: „geladen 09.12.26“, „gespeichert 08.12.26“, „Demo“.
export function priceStatusDetail(status: Pick<PriceDataStatus, 'kind' | 'loadedAt'>): string | undefined {
  if (isDemo(status)) return 'Demo';
  const day = loadedDay(status.loadedAt);
  if (!day) return undefined;
  return status.kind === 'live' ? `geladen ${day}` : `gespeichert ${day}`;
}

// Fußzeile im Profil: „Preisbeobachtungen“, „gespeicherte Preise“ oder „Demo-Preise“.
export function priceStatusFooter(status: Pick<PriceDataStatus, 'kind'>): string {
  if (isDemo(status)) return 'Demo-Preise';
  return status.kind === 'live' ? 'Preisbeobachtungen' : 'gespeicherte Preise';
}

// Hinweis auf der Seite „Datenquellen“.
export function priceStatusNote(status: Pick<PriceDataStatus, 'kind' | 'loadedAt' | 'background'>): string {
  if (isDemo(status)) {
    return status.kind === 'offline'
      ? 'Gerade sind keine Preise geladen: Du siehst Demo-Daten, also Beispielpreise und keine Marktpreise.'
      : 'Diese Version zeigt Demo-Daten: Beispielpreise zum Ausprobieren, keine Marktpreise.';
  }
  const day = loadedDay(status.loadedAt);
  const loaded = !day ? ''
    : status.kind === 'live' ? ` Auf dieses Gerät geladen am ${day}.`
      : status.background ? ` Neue Preise werden gerade geladen; bis dahin siehst du die vom ${day}.`
        : ` Ohne Verbindung siehst du die zuletzt geladenen Preise (geladen am ${day}).`;
  return `Das Datum der Beobachtung steht an jedem Preis.${loaded}`;
}

// Demo- oder Beispielpreise statt echter Beobachtungen (ohne Verbindung und ohne Zwischenspeicher).
export function usesDemoPrices(priceData: Pick<PriceDataStatus, 'kind'>): boolean {
  return priceData.kind === 'demo' || priceData.kind === 'offline';
}
