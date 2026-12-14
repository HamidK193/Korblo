import { lazy, Suspense } from "react";
import { formatDistance, mapStores, mapSummary, nearestStores } from "./storeMap";
import type { GeoPoint, StoreInfo } from "./stores";
import type { MapStore } from "./storeMap";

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
      <NearestStores stores={shown} />
    </div>
  );
}

// „Nächste Filialen“: Kette, Anschrift, Entfernung; danach „und N weitere im Umkreis“ (wie Android).
function NearestStores({ stores }: { stores: MapStore[] }) {
  const { shown, more } = nearestStores(stores);
  if (!shown.length) return null;
  return (
    <section className="nearest-stores" aria-labelledby="nearest-stores-title">
      <h3 id="nearest-stores-title">Nächste Filialen</h3>
      <ul>
        {shown.map((store) => (
          <li key={store.id}>
            <strong>{store.chain}<span className="sr-only">,</span></strong>
            <span>{store.address}<span className="sr-only">,</span></span>
            <span className="nearest-stores-distance">{formatDistance(store.distanceKm)}</span>
          </li>
        ))}
      </ul>
      {more ? <p>und {more.toLocaleString("de-DE")} weitere im Umkreis</p> : null}
    </section>
  );
}
