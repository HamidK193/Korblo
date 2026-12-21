import { lazy, Suspense, useMemo } from "react";
import { ChevronDown } from "lucide-react";
import { formatDistance, mapStores, mapSummary, nearestStores } from "./storeMap";
import type { GeoPoint, StoreInfo } from "./stores";
import type { MapStore } from "./storeMap";
import { useLanguage } from "./locales/LanguageProvider";
import { localizeMessage } from "./locales/messages";

// Leaflet und die Kacheln laden erst, wenn die Karte zu sehen ist (Standort-Panel oder Profil → Standort).
const StoreMap = lazy(() => import("./StoreMap"));

export type StoreMapData = {
  center: GeoPoint | null;
  stores: StoreInfo[];
  radiusKm: number;
  loading?: boolean;
};

// Karte unter der Umkreis-Auswahl: Umkreis als Kreis und je Filiale das Markt-Logo.
export function StoreMapSection({ center, stores, radiusKm, loading = false }: StoreMapData) {
  const { t } = useLanguage();
  const shown = useMemo(() => mapStores(stores, radiusKm), [stores, radiusKm]);
  if (!center) return null;
  const summary = mapSummary(shown, radiusKm, t);
  return (
    <div className="store-map">
      <Suspense fallback={<div className="store-map-canvas store-map-loading" aria-hidden="true" />}>
        <StoreMap center={center} radiusKm={radiusKm} stores={shown} />
      </Suspense>
      {shown.length ? (
        <details className="store-map-details">
          <summary className="store-map-summary">
            <span aria-live="polite">{summary}</span>
            <ChevronDown size={16} aria-hidden="true" />
          </summary>
          <NearestStores stores={shown} />
        </details>
      ) : !loading ? <p className="store-map-empty" role="status">{summary}</p> : null}
    </div>
  );
}

function NearestStores({ stores }: { stores: MapStore[] }) {
  const { t } = useLanguage();
  return (
    <ul className="nearest-stores" aria-label={t("store.map.nearest")} tabIndex={0}>
      {nearestStores(stores).map((store) => (
        <li key={store.id}>
          <strong>{store.chain}<span className="sr-only">,</span></strong>
          <span>{localizeMessage(t, store.address)}<span className="sr-only">,</span></span>
          <span className="nearest-stores-distance">{formatDistance(store.distanceKm)}</span>
        </li>
      ))}
    </ul>
  );
}
