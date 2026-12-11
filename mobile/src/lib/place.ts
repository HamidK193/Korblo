import * as Location from 'expo-location';

import type { Branch } from '@/data/stores';
import type { Coordinates } from '@/lib/locate';
import { supabase } from '@/lib/supabase';
import { withTimeout } from '@/lib/timeout';

// Standort nur über PLZ oder Ort (Betreiberentscheidung 11.12.2026): keine Straße, keine Hausnummer.
// Ein Eingabefeld, z. B. „70173“, „Stuttgart“ oder „70173 Stuttgart“.
export type Place = { plz: string; city: string };
export type FoundPlace = Place & Coordinates;

const GEOCODE_TIMEOUT_MS = 8_000;

// Zerlegt die Eingabe in PLZ (fünf Ziffern) und Ort.
export function parsePlace(input: string): Place {
  const text = input.replace(/\s+/g, ' ').trim();
  const match = text.match(/\b(\d{5})\b/);
  const plz = match ? match[1] : '';
  const city = (match ? text.replace(match[0], ' ') : text).replace(/[,;]/g, ' ').replace(/\s+/g, ' ').trim();
  // Reine Ziffern ohne gültige PLZ (z. B. „7017“) sind noch kein Ort.
  return { plz, city: /^\d+$/.test(city) ? '' : city };
}

// Genug für eine Suche: gültige PLZ oder ein Ortsname mit mindestens zwei Buchstaben.
export function isSearchablePlace(place: Place): boolean {
  return /^\d{5}$/.test(place.plz) || /[A-Za-zÀ-ÿ].*[A-Za-zÀ-ÿ]/.test(place.city);
}

// Kurz für Kopfzeile und Feld: „70173 Stuttgart“, „70173“ oder „Stuttgart“.
export function placeLabel(place: Place): string {
  return [place.plz, place.city].filter(Boolean).join(' ');
}

type StoreRow = { latitude: number; longitude: number; postcode: string | null; city: string | null };

function centerOf(rows: StoreRow[]): Coordinates | undefined {
  const valid = rows.filter((row) => Number.isFinite(row.latitude) && Number.isFinite(row.longitude));
  if (!valid.length) return undefined;
  return {
    latitude: valid.reduce((sum, row) => sum + row.latitude, 0) / valid.length,
    longitude: valid.reduce((sum, row) => sum + row.longitude, 0) / valid.length,
  };
}

function mostCommon(values: (string | null)[]): string {
  const counts = new Map<string, number>();
  for (const value of values) {
    if (value) counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? '';
}

type Lookup = (column: 'postcode' | 'city', pattern: string, exact: boolean) => Promise<StoreRow[]>;

const supabaseLookup: Lookup = async (column, pattern, exact) => {
  if (!supabase) return [];
  const query = supabase.from('stores').select('latitude,longitude,postcode,city').eq('is_active', true);
  const filtered = exact ? query.eq(column, pattern) : column === 'city' ? query.ilike(column, pattern) : query.like(column, pattern);
  const { data, error } = await filtered.limit(500).returns<StoreRow[]>();
  if (error) throw error;
  return data ?? [];
};

// Ersatz ohne Geocoder des Geräts: Mittelpunkt aller Filialen mit dieser PLZ bzw. in diesem Ort
// (Filialen aus OpenStreetMap in Supabase, ganz Deutschland). Hat die PLZ keine Filiale, gilt das
// PLZ-Gebiet (erste vier Ziffern). Kostenlos, kein weiterer Dienst.
export async function placeFromStores(place: Place, lookup: Lookup = supabaseLookup): Promise<FoundPlace | undefined> {
  const attempts: [Parameters<Lookup>[0], string, boolean][] = [];
  if (place.plz) attempts.push(['postcode', place.plz, true]);
  if (place.city) attempts.push(['city', place.city, false]);
  if (place.plz) attempts.push(['postcode', `${place.plz.slice(0, 4)}%`, false]);
  for (const [column, pattern, exact] of attempts) {
    const rows = await lookup(column, pattern, exact).catch(() => []);
    const center = centerOf(rows);
    if (center) {
      return {
        ...center,
        plz: place.plz || mostCommon(rows.map((row) => row.postcode)),
        city: place.city || mostCommon(rows.map((row) => row.city)),
      };
    }
  }
  return undefined;
}

type Geocode = (query: string) => Promise<Coordinates[]>;
const deviceGeocode: Geocode = async (query) => {
  const hits = await withTimeout(Location.geocodeAsync(query), GEOCODE_TIMEOUT_MS);
  return hits.map((hit) => ({ latitude: hit.latitude, longitude: hit.longitude }));
};

// PLZ oder Ort → Koordinaten: zuerst der Ortungsdienst des Geräts, sonst die Filialen in Supabase.
// Wirft nie; undefined, wenn nichts gefunden wurde.
export async function findPlace(place: Place, deps: { geocode?: Geocode; lookup?: Lookup } = {}): Promise<FoundPlace | undefined> {
  if (!isSearchablePlace(place)) return undefined;
  const [hit] = await (deps.geocode ?? deviceGeocode)(`${placeLabel(place)}, Deutschland`).catch(() => []);
  if (hit && Number.isFinite(hit.latitude) && Number.isFinite(hit.longitude)) {
    if (place.plz && place.city) return { ...place, ...hit };
    // Fehlende Hälfte (Ort zur PLZ oder PLZ zum Ort) aus den Filialen ergänzen, wenn möglich.
    const extra = await placeFromStores(place, deps.lookup).catch(() => undefined);
    return { ...hit, plz: place.plz || extra?.plz || '', city: place.city || extra?.city || '' };
  }
  return placeFromStores(place, deps.lookup);
}

// PLZ und Ort aus der nächsten gefundenen Filiale („Königstr. 1, 70173 Stuttgart“), falls der
// Ortungsdienst des Geräts keine Adresse liefert.
export function placeFromBranches(branches: Pick<Branch, 'address' | 'distanceKm'>[]): Place {
  const nearest = [...branches].sort((a, b) => a.distanceKm - b.distanceKm);
  for (const branch of nearest) {
    const match = branch.address.match(/(\d{5})\s+([^,]+)$/);
    if (match) return { plz: match[1], city: match[2].trim() };
  }
  return { plz: '', city: '' };
}
