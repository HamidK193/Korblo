// Open Food Facts und seine Schwesterdatenbanken (Daten ODbL, Fotos CC BY-SA 3.0). Seit 16.12.2026 kommen Drogerie,
// Tierfutter und weitere Artikel aus Open Beauty, Open Pet Food und Open Products Facts; der Name folgt der Produktseite.
const SISTERS: readonly (readonly [domain: string, name: string])[] = [
  ['openbeautyfacts.org', 'Open Beauty Facts'],
  ['openpetfoodfacts.org', 'Open Pet Food Facts'],
  ['openproductsfacts.org', 'Open Products Facts'],
];

export function openFactsName(sourceUrl: string | null | undefined): string {
  const host = /^https?:\/\/([^/?#:]+)/i.exec(sourceUrl ?? '')?.[1]?.toLowerCase() ?? '';
  const sister = SISTERS.find(([domain]) => host === domain || host.endsWith(`.${domain}`));
  return sister?.[1] ?? 'Open Food Facts';
}
