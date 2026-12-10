import * as Location from 'expo-location';

import { withTimeout } from '@/lib/timeout';

export type Coordinates = { latitude: number; longitude: number };
export type Address = { street: string; plz: string; city: string };

export type DeviceLocation =
  | { status: 'granted'; coords: Coordinates; address: Address }
  | { status: 'denied' }
  | { status: 'error' };

// Korblo fragt nur den ungefähren Standort ab (Betreiberentscheidung 10.12.2026): Für die Suche nach
// Märkten im Umkreis reicht er, und Google Play prüft genaue Standorte strenger. Android liefert dann
// eine Position auf etwa 1–3 km genau aus WLAN und Mobilfunk.
export const LOCATE_TIMEOUT_MS = 10_000;
const GEOCODE_TIMEOUT_MS = 8_000;
// Eine frische letzte Position gilt, wenn sie höchstens 10 Minuten alt und auf etwa 5 km genau ist.
const RECENT_MAX_AGE_MS = 10 * 60_000;
const RECENT_ACCURACY_M = 5_000;

const toCoordinates = (position: Location.LocationObject): Coordinates =>
  ({ latitude: position.coords.latitude, longitude: position.coords.longitude });

// Position für die Marktsuche, ohne endloses Warten: eine frische letzte Position sofort, sonst die
// ungefähre Position (höchstens 10 s), zuletzt die letzte bekannte Position.
// Wirft, wenn es gar keine Position gibt. Die Freigabe muss schon erteilt sein.
export async function currentCoordinates(location: Pick<typeof Location, 'getLastKnownPositionAsync' | 'getCurrentPositionAsync'> = Location): Promise<Coordinates> {
  const recent = await location.getLastKnownPositionAsync({ maxAge: RECENT_MAX_AGE_MS, requiredAccuracy: RECENT_ACCURACY_M }).catch(() => null);
  if (recent) return toCoordinates(recent);
  try {
    return toCoordinates(await withTimeout(location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }), LOCATE_TIMEOUT_MS));
  } catch (error) {
    const last = await location.getLastKnownPositionAsync().catch(() => null);
    if (last) return toCoordinates(last);
    throw error;
  }
}

// PLZ und Ort zu Koordinaten über den Ortungsdienst des Geräts; leer, wenn er nicht (rechtzeitig)
// antwortet. Die Straße bleibt leer: Bei einer ungefähren Position wäre sie oft falsch.
export async function addressAt(coords: Coordinates): Promise<Address> {
  const [address] = await withTimeout(Location.reverseGeocodeAsync(coords), GEOCODE_TIMEOUT_MS).catch(() => []);
  return {
    street: '',
    plz: address?.postalCode ?? '',
    city: address?.city ?? '',
  };
}

// Fragt die Standortfreigabe an und ermittelt die ungefähre Position mit PLZ und Ort.
export async function locateDevice(): Promise<DeviceLocation> {
  try {
    const permission = await Location.requestForegroundPermissionsAsync();
    if (!permission.granted) {
      return { status: 'denied' };
    }
    const coords = await currentCoordinates();
    return { status: 'granted', coords, address: await addressAt(coords) };
  } catch {
    return { status: 'error' };
  }
}

// Wandelt eine eingegebene Adresse in Koordinaten um; undefined, wenn sie nicht gefunden wurde.
export async function geocodeAddress({ street, plz, city }: Address): Promise<Coordinates | undefined> {
  const query = [street.trim(), `${plz} ${city}`.trim(), 'Deutschland'].filter(Boolean).join(', ');
  const [hit] = await withTimeout(Location.geocodeAsync(query), GEOCODE_TIMEOUT_MS);
  return hit ? { latitude: hit.latitude, longitude: hit.longitude } : undefined;
}
