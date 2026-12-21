import { chainName, resolveChain, type ChainId } from "./chains";
import type { StoreInfo } from "./stores";
import { numberMessage, translator, type Translate } from "./locales/messages";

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

// Kurzfassung unter der Karte. Der gewählte Umkreis steht in der Auswahl darüber.
export function mapSummary(stores: MapStore[], radiusKm: number, t: Translate = translator("de")) {
  const chains = new Set(stores.map((store) => store.chainId)).size;
  if (!stores.length) return t("store.map.empty", { radius: radiusKm });
  const branchesLabel = numberMessage(t, "store.map.branch.one", "store.map.branch.other", stores.length);
  const chainsLabel = numberMessage(t, "stores.chain.one", "stores.chain.other", chains);
  return `${branchesLabel} · ${chainsLabel}`;
}

// „450 m“ unter 1 km, sonst „1,2 km“.
export function formatDistance(km: number) {
  if (km < 1) return `${Math.max(10, Math.round(km * 100) * 10).toLocaleString("de-DE")} m`;
  return `${km.toLocaleString("de-DE", { maximumFractionDigits: 1 })} km`;
}

export function nearestStores(stores: MapStore[]) {
  return [...stores].sort((left, right) => left.distanceKm - right.distanceKm);
}
