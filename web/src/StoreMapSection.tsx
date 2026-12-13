import { lazy, Suspense } from "react";
import { mapStores, mapSummary } from "./storeMap";
import type { GeoPoint, StoreInfo } from "./stores";

// Leaflet und die Kacheln laden erst, wenn die Karte zu sehen ist (Standort-Panel oder Profil → Standort).
const StoreMap = lazy(() => import("./StoreMap"));

export type StoreMapData = {
  center: GeoPoint | null;
  stores: StoreInfo[];
  radiusKm: number;
};

// Karte unter der Umkreis-Auswahl: Umkreis als Kreis, je Filiale das Markt-Logo, darunter Zahl und Quelle.
export function StoreMapSection({ center, stores, radiusKm }: StoreMapData) {
  if (!center) return null;
  const shown = mapStores(stores, radiusKm);
  return (
    <div className="store-map">
      <Suspense fallback={<div className="store-map-canvas store-map-loading" aria-hidden="true" />}>
        <StoreMap center={center} radiusKm={radiusKm} stores={shown} />
      </Suspense>
      <p className="store-map-summary" aria-live="polite">{mapSummary(shown, radiusKm)}</p>
      <p className="store-map-source">Karte und Filialen: © OpenStreetMap-Mitwirkende</p>
    </div>
  );
}
