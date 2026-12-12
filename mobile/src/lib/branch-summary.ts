import type { Branch } from '@/data/stores';

// Mehr Logo-Marker machen die Karte auf Android träge; gezeigt werden die nächsten Filialen.
export const MAX_MAP_MARKERS = 100;

// Filialen im Umkreis, die nächste zuerst.
export function branchesWithin<T extends Pick<Branch, 'distanceKm'>>(branches: readonly T[], radiusKm: number): T[] {
  return branches.filter((branch) => branch.distanceKm <= radiusKm).sort((a, b) => a.distanceKm - b.distanceKm);
}

// Zeile unter der Karte, gleich wie auf dem iPhone: „14 Filialen von 6 Märkten im Umkreis von 5 km“.
export function branchSummary(branches: readonly Pick<Branch, 'chainId'>[], radiusKm: number): string {
  if (branches.length === 0) return `Keine Filiale der unterstützten Ketten im Umkreis von ${radiusKm} km`;
  const chainCount = new Set(branches.map((branch) => branch.chainId)).size;
  const branchText = branches.length === 1 ? '1 Filiale' : `${branches.length} Filialen`;
  const chainText = chainCount === 1 ? '1 Markt' : `${chainCount} Märkten`;
  return `${branchText} von ${chainText} im Umkreis von ${radiusKm} km`;
}
