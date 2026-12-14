import { supabase } from "./supabase";
import { retailerNameForOsmTags } from "./chains";

export type StoreInfo = {
  id: string;
  retailer: string;
  name: string;
  address: string;
  openingHours: string;
  lat: number;
  lon: number;
  distanceKm: number;
};

type NominatimResult = {
  lat: string;
  lon: string;
  display_name: string;
  address?: {
    city?: string;
    town?: string;
    village?: string;
    municipality?: string;
  };
};

type OverpassElement = {
  id: number;
  type: string;
  lat?: number;
  lon?: number;
  center?: {
    lat: number;
    lon: number;
  };
  tags?: Record<string, string>;
};

type OverpassResponse = {
  elements: OverpassElement[];
};

export type GeoPoint = { lat: number; lon: number };

type CachedStoreLookup = {
  savedAt: number;
  stores: StoreInfo[];
  locationLabel?: string;
  center?: GeoPoint;
};

export type StoreSearchResult = {
  stores: StoreInfo[];
  locationLabel: string;
  // Mitte der PLZ (Nominatim): Mittelpunkt von Umkreis und Karte.
  center: GeoPoint;
};

// v2 (13.12.2026): bis zu MAX_STORES Märkte je Eintrag statt 80; v1 wird beim Schreiben entfernt.
const STORE_CACHE_KEY = "preisfuchs-store-cache-v2";
const OLD_STORE_CACHE_KEY = "preisfuchs-store-cache-v1";
const STORE_CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1_000;
const NOMINATIM_BASE_URL = (
  (import.meta.env.VITE_NOMINATIM_BASE_URL as string | undefined) ?? "https://nominatim.openstreetmap.org"
).replace(/\/$/, "");
const OVERPASS_BASE_URL = (
  (import.meta.env.VITE_OVERPASS_BASE_URL as string | undefined) ?? "https://overpass-api.de"
).replace(/\/$/, "");

// Alle Filialen im Umkreis für die Karte (dichte Filialen gruppiert sie); 400 reichen für 25 km in Großstädten.
const MAX_STORES = 400;
const SUPABASE_PAGE_SIZE = 1000;
const SUPABASE_MAX_PAGES = 5;

export type StoreRow = {
  source_ref: string | null;
  id: string;
  name: string;
  street: string | null;
  postcode: string | null;
  city: string | null;
  opening_hours: string | null;
  latitude: number;
  longitude: number;
  retailers: { name: string } | null;
};

// Deutsche Postleitzahlen haben 5 Ziffern und beginnen nicht mit „00“ (01067 Dresden bis 99998).
export function isPlausiblePostcode(value: string) {
  return /^\d{5}$/.test(value) && !value.startsWith("00");
}

// Hinweis unter einem PLZ-Feld: unvollständig oder unmöglich; leer, wenn alles passt.
export function postcodeHint(value: string) {
  if (!value || isPlausiblePostcode(value)) return "";
  return value.length < 5 ? "Eine PLZ hat 5 Ziffern." : `Die PLZ ${value} gibt es nicht. Prüfe die Ziffern.`;
}

// Fehler mit einem Text, den die Seite so zeigen kann (immer Deutsch).
export class LocationError extends Error {}

export const OFFLINE_TEXT = "Keine Verbindung zum Kartendienst – Märkte konnten nicht geladen werden.";

// Fehlertext für Standort und Marktsuche: eigene Meldungen unverändert, technische („Failed to fetch“) auf Deutsch.
export function locationErrorText(error: unknown) {
  return error instanceof LocationError ? error.message : OFFLINE_TEXT;
}

// onCenter: PLZ-Mitte, sobald sie bekannt ist (vor der Filialabfrage), damit Start schon laden kann.
export async function loadNearbyStores(postcode: string, radiusKm: number, onCenter?: (center: GeoPoint) => void): Promise<StoreSearchResult> {
  if (!isPlausiblePostcode(postcode)) throw new LocationError(postcodeHint(postcode) || "PLZ konnte nicht gefunden werden.");
  const cacheKey = `${postcode}:${radiusKm}`;
  const cached = readCachedStores(cacheKey, postcode);
  if (cached) {
    if (cached.center) onCenter?.(cached.center);
    return cached;
  }

  const center = await geocodePostcode(postcode);
  onCenter?.({ lat: center.lat, lon: center.lon });
  // Branches across Germany are imported weekly into Supabase; live Overpass is only the fallback.
  const stores = await loadStoresFromSupabase(center.lat, center.lon, radiusKm)
    .catch(() => null) ?? await loadStoresFromOverpass(center.lat, center.lon, radiusKm);
  const result = { stores, locationLabel: center.locationLabel, center: { lat: center.lat, lon: center.lon } };
  writeCachedStores(cacheKey, result);
  return result;
}

async function loadStoresFromSupabase(lat: number, lon: number, radiusKm: number): Promise<StoreInfo[] | null> {
  if (!supabase) return null;
  const radius = Math.max(1, Math.min(radiusKm, 50));
  const latDelta = radius / 111;
  const lonDelta = radius / (111 * Math.cos(toRadians(lat)));
  const rows: StoreRow[] = [];
  for (let page = 0; page < SUPABASE_MAX_PAGES; page += 1) {
    const { data, error } = await supabase
      .from("stores")
      .select("id,source_ref,name,street,postcode,city,opening_hours,latitude,longitude,retailers(name)")
      .eq("is_active", true)
      .gte("latitude", lat - latDelta).lte("latitude", lat + latDelta)
      .gte("longitude", lon - lonDelta).lte("longitude", lon + lonDelta)
      .order("id")
      .range(page * SUPABASE_PAGE_SIZE, (page + 1) * SUPABASE_PAGE_SIZE - 1)
      .returns<StoreRow[]>();
    if (error) throw error;
    rows.push(...data);
    if (data.length < SUPABASE_PAGE_SIZE) break;
  }
  return rows
    .map((row) => mapStoreRow(row, lat, lon))
    .filter((store) => store.distanceKm <= radius)
    .sort((a, b) => a.distanceKm - b.distanceKm)
    .slice(0, MAX_STORES);
}

export function mapStoreRow(row: StoreRow, centerLat: number, centerLon: number): StoreInfo {
  const street = row.street ?? "";
  const cityLine = [row.postcode, row.city].filter(Boolean).join(" ");
  return {
    // Keep the former Overpass id format ("node-123") so cached and new ids match.
    id: row.source_ref?.replace("/", "-") ?? row.id,
    retailer: row.retailers?.name ?? row.name,
    name: row.name,
    address: [street, cityLine].filter(Boolean).join(", ") || "Adresse nicht hinterlegt",
    openingHours: row.opening_hours ?? "Öffnungszeiten nicht hinterlegt",
    lat: row.latitude,
    lon: row.longitude,
    distanceKm: distanceKm(centerLat, centerLon, row.latitude, row.longitude)
  };
}

async function loadStoresFromOverpass(lat: number, lon: number, radiusKm: number): Promise<StoreInfo[]> {
  const center = { lat, lon };
  const response = await fetch(`${OVERPASS_BASE_URL}/api/interpreter`, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8"
    },
    body: new URLSearchParams({ data: buildOverpassQuery(center.lat, center.lon, radiusKm) })
  });

  if (!response.ok) {
    throw new LocationError("Märkte konnten gerade nicht geladen werden.");
  }

  const payload = (await response.json()) as OverpassResponse;
  return payload.elements
    .map((element) => mapOverpassElement(element, center.lat, center.lon))
    .filter((store): store is StoreInfo => Boolean(store))
    .sort((a, b) => a.distanceKm - b.distanceKm)
    .slice(0, MAX_STORES);
}

function buildOverpassQuery(lat: number, lon: number, radiusKm: number) {
  const radiusMeters = Math.max(1, Math.min(radiusKm, 50)) * 1000;
  return `
    [out:json][timeout:25];
    (
      node["shop"~"^(supermarket|discount_supermarket|chemist|organic)$"](around:${radiusMeters},${lat},${lon});
      way["shop"~"^(supermarket|discount_supermarket|chemist|organic)$"](around:${radiusMeters},${lat},${lon});
      relation["shop"~"^(supermarket|discount_supermarket|chemist|organic)$"](around:${radiusMeters},${lat},${lon});
    );
    out center tags;
  `;
}

async function geocodePostcode(postcode: string) {
  const response = await fetch(
    `${NOMINATIM_BASE_URL}/search?format=json&addressdetails=1&countrycodes=de&postalcode=${encodeURIComponent(postcode)}&limit=1`,
    {
      headers: {
        Accept: "application/json"
      }
    }
  );

  if (!response.ok) {
    throw new LocationError("Der Kartendienst antwortet gerade nicht – Märkte konnten nicht geladen werden.");
  }

  const results = (await response.json()) as NominatimResult[];
  const first = results[0];
  if (!first) {
    throw new LocationError(`Die PLZ ${postcode} haben wir nicht gefunden. Prüfe die Ziffern.`);
  }

  return {
    lat: Number(first.lat),
    lon: Number(first.lon),
    locationLabel: locationLabelForPostcode(postcode, first)
  };
}

// „Meinen Standort verwenden“: Koordinaten einmalig in eine deutsche PLZ umrechnen (Nominatim reverse).
export async function postcodeForCoordinates(lat: number, lon: number): Promise<string> {
  const response = await fetch(
    `${NOMINATIM_BASE_URL}/reverse?format=json&addressdetails=1&zoom=18&lat=${lat.toFixed(5)}&lon=${lon.toFixed(5)}`,
    { headers: { Accept: "application/json" } }
  );
  if (!response.ok) throw new LocationError("Standort konnte nicht umgerechnet werden – gib einfach deine PLZ ein.");
  const result = (await response.json()) as { address?: { postcode?: string; country_code?: string } };
  const postcode = result.address?.postcode?.trim() ?? "";
  if (result.address?.country_code !== "de" || !/^\d{5}$/.test(postcode)) {
    throw new LocationError("Für diesen Standort wurde keine deutsche PLZ gefunden.");
  }
  return postcode;
}

function readCachedStores(cacheKey: string, postcode: string): StoreSearchResult | undefined {
  try {
    const raw = window.localStorage.getItem(STORE_CACHE_KEY);
    if (!raw) return undefined;
    const cache = JSON.parse(raw) as Record<string, CachedStoreLookup>;
    const entry = cache[cacheKey];
    if (!entry || Date.now() - entry.savedAt > STORE_CACHE_TTL_MS || !isStoreList(entry.stores)) return undefined;
    // Einträge von vor der Karte (13.12.2026) haben keine Mitte: einmal neu laden.
    if (!isGeoPoint(entry.center)) return undefined;
    return {
      stores: entry.stores,
      locationLabel: entry.locationLabel || inferLocationLabel(entry.stores, postcode),
      center: entry.center
    };
  } catch {
    return undefined;
  }
}

function isGeoPoint(value: unknown): value is GeoPoint {
  const point = value as GeoPoint | undefined;
  return Boolean(point) && Number.isFinite(point?.lat) && Number.isFinite(point?.lon);
}

function inferLocationLabel(stores: StoreInfo[], postcode: string) {
  for (const store of stores) {
    // nosemgrep: javascript.lang.security.audit.detect-non-literal-regexp.detect-non-literal-regexp -- postcode ist vorher als 5-stellige PLZ geprüft
    const match = store.address.match(new RegExp(`\\b${postcode}\\s+([^,]+)`, "i"));
    if (match?.[1]) return match[1].trim();
  }
  return "Ort";
}

function writeCachedStores(cacheKey: string, result: StoreSearchResult) {
  try {
    const raw = window.localStorage.getItem(STORE_CACHE_KEY);
    const current = raw ? JSON.parse(raw) as Record<string, CachedStoreLookup> : {};
    const entries = Object.entries({
      ...current,
      [cacheKey]: { savedAt: Date.now(), stores: result.stores, locationLabel: result.locationLabel, center: result.center }
    })
      .filter(([, entry]) => entry && typeof entry.savedAt === "number" && Date.now() - entry.savedAt <= STORE_CACHE_TTL_MS)
      .sort((left, right) => right[1].savedAt - left[1].savedAt)
      .slice(0, 8);
    window.localStorage.removeItem(OLD_STORE_CACHE_KEY);
    window.localStorage.setItem(STORE_CACHE_KEY, JSON.stringify(Object.fromEntries(entries)));
  } catch {
    // Location lookup still works when storage is disabled or contains stale data.
  }
}

function locationLabelForPostcode(postcode: string, result: NominatimResult) {
  const place = result.address?.city
    ?? result.address?.town
    ?? result.address?.village
    ?? result.address?.municipality;
  if (place) return place;

  const displayPart = result.display_name
    .split(",")
    .map((part) => part.trim())
    .find((part) => part && part !== postcode && !/^Deutschland$/i.test(part));
  return displayPart ?? "Ort";
}

function isStoreList(value: unknown): value is StoreInfo[] {
  return Array.isArray(value) && value.every((store) =>
    store
    && typeof store.id === "string"
    && typeof store.retailer === "string"
    && typeof store.name === "string"
    && typeof store.address === "string"
    && typeof store.openingHours === "string"
    && typeof store.lat === "number"
    && typeof store.lon === "number"
    && typeof store.distanceKm === "number"
  );
}

function mapOverpassElement(element: OverpassElement, centerLat: number, centerLon: number): StoreInfo | null {
  const tags = element.tags ?? {};
  const name = tags.name ?? tags.brand ?? "Unbekannter Markt";
  // Händler nach der Kettentabelle (docs/KETTEN.md, „Filialen aus OpenStreetMap“): „Aldi“ allein bleibt offen.
  const retailer = retailerNameForOsmTags(tags);
  if (!retailer) {
    return null;
  }

  const lat = element.lat ?? element.center?.lat;
  const lon = element.lon ?? element.center?.lon;
  if (typeof lat !== "number" || typeof lon !== "number") {
    return null;
  }

  const street = [tags["addr:street"], tags["addr:housenumber"]].filter(Boolean).join(" ");
  const cityLine = [tags["addr:postcode"], tags["addr:city"]].filter(Boolean).join(" ");
  const address = [street, cityLine].filter(Boolean).join(", ") || "Adresse nicht hinterlegt";

  return {
    id: `${element.type}-${element.id}`,
    retailer,
    name,
    address,
    openingHours: tags.opening_hours ?? "Öffnungszeiten nicht hinterlegt",
    lat,
    lon,
    distanceKm: distanceKm(centerLat, centerLon, lat, lon)
  };
}

function distanceKm(lat1: number, lon1: number, lat2: number, lon2: number) {
  const earthRadiusKm = 6371;
  const dLat = toRadians(lat2 - lat1);
  const dLon = toRadians(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRadians(lat1)) * Math.cos(toRadians(lat2)) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return earthRadiusKm * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function toRadians(value: number) {
  return value * Math.PI / 180;
}
