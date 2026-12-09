import { typeName } from '@/lib/basket-prices';
import { formatComparablePrice, type BasicOffer, type BasicSummary } from '@/lib/basics';

// Artikel ohne öffentlichen Preis (die meisten im Katalog): sichtbar, aber hinter den Artikeln mit Preis,
// mit „Vergleichbar: … ab …“ aus den Basics und „Preis melden“. Gleiche Regeln wie im Web
// (web/src/unpriced.ts) und in der iPhone-App.

export const NO_PRICE_LABEL = 'Noch kein Preis';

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
export type LowestBasicOffer = { price: number; observedAt: string };

export function lowestBasicOffers(
  offersByType: Readonly<Record<string, readonly Pick<BasicOffer, 'comparablePrice' | 'observedAt'>[] | undefined>>,
): Record<string, LowestBasicOffer> {
  const lowest: Record<string, LowestBasicOffer> = {};
  for (const [basicType, offers] of Object.entries(offersByType)) {
    for (const offer of offers ?? []) {
      if (!Number.isFinite(offer.comparablePrice) || !offer.observedAt) continue;
      const current = lowest[basicType];
      if (!current || offer.comparablePrice < current.price
        || (offer.comparablePrice === current.price && offer.observedAt > current.observedAt)) {
        lowest[basicType] = { price: offer.comparablePrice, observedAt: offer.observedAt };
      }
    }
  }
  return lowest;
}

// „Vergleichbar: Mineralwasser still ab 0,19 € je 1,5 l“ mit dem Datum genau dieser Beobachtung.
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
  const price = formatComparablePrice(offer.price, basic.referenceAmount, basic.referenceUnit);
  return { basicId: basic.id, text: `Vergleichbar: ${typeName(basic.name) ?? basic.name} ab ${price}`, observedAt: offer.observedAt };
}

// Zahl über den Suchtreffern: „52 Artikel · 12 mit Preis · mehr beim Weiterscrollen“. Der Katalog lädt
// seitenweise; eine Gesamtzahl kennt die App nicht, deshalb nur der Hinweis auf weitere Treffer.
// Leer ohne Treffer (dann zeigt die Suche den Leerzustand).
export function resultCountText(total: number, priced: number, hasMore: boolean): string {
  if (!total) return '';
  const head = priced === total && !hasMore ? `${total} Artikel mit Preis` : `${total} Artikel · ${priced} mit Preis`;
  return hasMore ? `${head} · mehr beim Weiterscrollen` : head;
}
