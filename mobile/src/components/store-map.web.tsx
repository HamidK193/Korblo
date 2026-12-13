import { StoreMapPlaceholder } from '@/components/store-map-placeholder';
import type { Branch, StoreId } from '@/data/stores';

type Props = {
  center: { latitude: number; longitude: number };
  radiusKm?: number;
  branches: Branch[];
  height?: number;
  onPressBranch?: (chainId: StoreId) => void;
};

// MapLibre (native Karte) läuft nicht im Browser. Die Web-Vorschau (nur für Design-Checks)
// zeigt deshalb eine schlichte Fläche statt der Karte.
export function StoreMap({ branches, height = 260 }: Props) {
  return <StoreMapPlaceholder height={height} label={`Karte nur in der App · ${branches.length} Filialen`} />;
}
