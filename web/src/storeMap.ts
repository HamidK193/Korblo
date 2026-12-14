import { chainName, resolveChain, type ChainId } from "./chains";
import type { StoreInfo } from "./stores";

// Karte mit Filialen (Betreiberwunsch 12./13.12.2026, wie in den Apps): alle Filialen der Standardketten
// im gewählten Umkreis; dichte Filialen fasst die Karte zu einer Kachel mit Zähler zusammen. Der Umkreis gilt
// sofort; bis die Märkte eines größeren Umkreises geladen sind, stehen die bisherigen auf der Karte.

export type MapStore = StoreInfo & { chainId: ChainId; chain: string };

export function mapStores(stores: StoreInfo[], radiusKm: number): MapStore[] {
  const result: MapStore[] = [];
  for (const store of stores) {
    if (store.distanceKm > radiusKm) continue;
    const chainId = resolveChain(store.retailer) ?? resolveChain(store.name);
    if (!chainId) continue;
    result.push({ ...store, chainId, chain: chainName(chainId) });
  }
  return result;
}

// „14 Filialen von 6 Märkten im Umkreis von 5 km“
export function mapSummary(stores: MapStore[], radiusKm: number) {
  const chains = new Set(stores.map((store) => store.chainId)).size;
  if (!stores.length) return `Keine Filiale der großen Ketten im Umkreis von ${radiusKm} km`;
  const count = (n: number, one: string, many: string) => `${n.toLocaleString("de-DE")} ${n === 1 ? one : many}`;
  return `${count(stores.length, "Filiale", "Filialen")} von ${count(chains, "Markt", "Märkten")} im Umkreis von ${radiusKm} km`;
}

// „450 m“ unter 1 km, sonst „1,2 km“.
export function formatDistance(km: number) {
  if (km < 1) return `${Math.max(10, Math.round(km * 100) * 10).toLocaleString("de-DE")} m`;
  return `${km.toLocaleString("de-DE", { maximumFractionDigits: 1 })} km`;
}

// Liste unter der Karte (wie Android, „Nächste Filialen“): Die Karte gibt Filialen und Gruppen nicht verständlich
// an Screenreader weiter („+4“), deshalb ist sie dort ausgeblendet; die Liste nennt die nächsten Filialen.
export const NEAREST_STORES = 10;

export function nearestStores(stores: MapStore[], limit = NEAREST_STORES) {
  const sorted = [...stores].sort((left, right) => left.distanceKm - right.distanceKm);
  return { shown: sorted.slice(0, limit), more: Math.max(0, sorted.length - limit) };
}
