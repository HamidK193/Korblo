import { packageMatchesReference, typeName } from '@/lib/basket-prices';
import { formatComparablePrice, formatReferenceAmount, type BasicOffer, type BasicSummary } from '@/lib/basics';
import { formatEuro } from '@/lib/pricing';

// Artikel ohne öffentlichen Preis (die meisten im Katalog). Betreiberentscheidung 14.12.2026: vorerst in keiner
// Liste (Start, Suche, Kategorie, Angebote, „Andere Größen“, Basics); nur was die Person selbst in Korb oder
// Favoriten gelegt hat, bleibt dort mit „Noch keine Preisbeobachtung“, und ein Barcode-Scan öffnet die
// Produktseite weiter (Preis melden). Die Darstellung ohne Preis („Noch kein Preis“, „Vergleichbar: … ab …“,
// „Preis melden“) bleibt für Korb und Favoriten und für die Rückkehr zur alten Regel (docs/APP_ABGLEICH.md).

export const NO_PRICE_LABEL = 'Noch kein Preis';

// Gibt es für den Artikel irgendwo einen öffentlichen Preis? Geladene Beobachtungen oder has_price aus dem
// Katalog (catalog_page, public_catalog_articles); ein fehlendes has_price zählt als „ohne Preis“.
export function hasAnyPrice(product: { prices: readonly unknown[]; hasPrice?: boolean }): boolean {
  return product.prices.length > 0 || product.hasPrice === true;
}

// Nur Artikel mit Preis, in der bisherigen Reihenfolge.
export function withPriceOnly<T extends { prices: readonly unknown[]; hasPrice?: boolean }>(items: readonly T[]): T[] {
  return items.filter(hasAnyPrice);
}

// Artikel mit Preis nach `compare` sortiert, danach die ohne Preis in der bisherigen Reihenfolge
// (bei Katalogseiten alphabetisch wie vom Server).
export function sortPricedFirst<T>(items: readonly T[], hasPrice: (item: T) => boolean, compare: (a: T, b: T) => number): T[] {
  const priced: T[] = [];
  const unpriced: T[] = [];
  for (const item of items) (hasPrice(item) ? priced : unpriced).push(item);
  return [...priced.sort(compare), ...unpriced];
}

export function pricedFirst<T>(items: readonly T[], hasPrice: (item: T) => boolean): T[] {
  return sortPricedFirst(items, hasPrice, () => 0);
}

export type ComparableBasic = { basicId: string; text: string; observedAt: string };

// Die Beobachtung mit dem kleinsten Vergleichspreis je Basics-Typ (Zeilen aus public_basic_prices):
// Sie liefert Preis und Datum für „Vergleichbar: … ab …“. Bei gleichem Preis zählt die neuere.
// `converted`: Die Packung weicht bekannt von der Bezugsmenge ab, der Preis ist umgerechnet.
export type LowestBasicOffer = { price: number; observedAt: string; converted?: boolean };
type LowestInput = Pick<BasicOffer, 'comparablePrice' | 'observedAt'>
  & Partial<Pick<BasicOffer, 'referenceAmount' | 'referenceUnit' | 'packageAmount' | 'packageUnit'>>;

export function lowestBasicOffers(
  offersByType: Readonly<Record<string, readonly LowestInput[] | undefined>>,
): Record<string, LowestBasicOffer> {
  const lowest: Record<string, LowestBasicOffer> = {};
  for (const [basicType, offers] of Object.entries(offersByType)) {
    for (const offer of offers ?? []) {
      if (!Number.isFinite(offer.comparablePrice) || !offer.observedAt) continue;
      const current = lowest[basicType];
      if (!current || offer.comparablePrice < current.price
        || (offer.comparablePrice === current.price && offer.observedAt > current.observedAt)) {
        const converted = offer.packageAmount !== undefined && !packageMatchesReference(offer);
        lowest[basicType] = converted
          ? { price: offer.comparablePrice, observedAt: offer.observedAt, converted }
          : { price: offer.comparablePrice, observedAt: offer.observedAt };
      }
    }
  }
  return lowest;
}

// „Vergleichbar: Mineralwasser still ab 0,19 € je 1,5 l“ mit dem Datum genau dieser Beobachtung; aus einer
// anderen Packung umgerechnet: „… ab 2,80 €, umgerechnet auf 400 g“.
// undefined ohne Typ, ohne Basics-Übersicht oder ohne datierte Beobachtung: kein Preis ohne Datum (AGENTS.md).
export function comparableBasic(
  basicType: string | undefined,
  basics: readonly Pick<BasicSummary, 'id' | 'name' | 'referenceAmount' | 'referenceUnit'>[],
  lowest: Readonly<Record<string, LowestBasicOffer>>,
): ComparableBasic | undefined {
  if (!basicType) return undefined;
  const basic = basics.find((item) => item.id === basicType);
  const offer = lowest[basicType];
  if (!basic || !offer) return undefined;
  const price = offer.converted
    ? `${formatEuro(offer.price)}, umgerechnet auf ${formatReferenceAmount(basic.referenceAmount, basic.referenceUnit)}`
    : formatComparablePrice(offer.price, basic.referenceAmount, basic.referenceUnit);
  return { basicId: basic.id, text: `Vergleichbar: ${typeName(basic.name) ?? basic.name} ab ${price}`, observedAt: offer.observedAt };
}

// Zahl links in der Ergebnis-Zeile: „33 Treffer“ (wie auf der Website). Der Katalog lädt seitenweise und
// kennt keine Gesamtzahl; kommen beim Weiterscrollen noch Artikel, steht „33+ Treffer“.
const count = (value: number) => value.toLocaleString('de-DE');

export function resultCountText(total: number, hasMore = false): string {
  return `${count(total)}${hasMore ? '+' : ''} Treffer`;
}

// Zahl der Angebote: „274 Angebote“, „1 Angebot“.
export function offerCountText(total: number): string {
  return `${count(total)} ${total === 1 ? 'Angebot' : 'Angebote'}`;
}
