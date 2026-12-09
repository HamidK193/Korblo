import * as Location from 'expo-location';

import { withTimeout } from '@/lib/timeout';

export type Coordinates = { latitude: number; longitude: number };
export type Address = { street: string; plz: string; city: string };

export type DeviceLocation =
  | { status: 'granted'; coords: Coordinates; address: Address }
  | { status: 'denied' }
  | { status: 'error' };

// Höchstens so lange auf eine genaue GPS-Position warten (in Gebäuden dauert das oft lange),
// danach kurz auf die ungefähre Position aus WLAN und Mobilfunk.
export const GPS_TIMEOUT_MS = 10_000;
const BALANCED_TIMEOUT_MS = 5_000;
const GEOCODE_TIMEOUT_MS = 8_000;

const toCoordinates = (position: Location.LocationObject): Coordinates =>
  ({ latitude: position.coords.latitude, longitude: position.coords.longitude });

// Position für die Marktsuche, ohne endloses Warten: eine frische letzte Position sofort, sonst
// genau (höchstens 10 s), dann ausgewogen (höchstens 5 s), zuletzt die letzte bekannte Position.
// Wirft, wenn es gar keine Position gibt. Die Freigabe muss schon erteilt sein.
export async function currentCoordinates(location: Pick<typeof Location, 'getLastKnownPositionAsync' | 'getCurrentPositionAsync'> = Location): Promise<Coordinates> {
  const recent = await location.getLastKnownPositionAsync({ maxAge: 2 * 60_000, requiredAccuracy: 200 }).catch(() => null);
  if (recent) return toCoordinates(recent);
  try {
    return toCoordinates(await withTimeout(location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }), GPS_TIMEOUT_MS));
  } catch {
    try {
      return toCoordinates(await withTimeout(location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }), BALANCED_TIMEOUT_MS));
    } catch (error) {
      const last = await location.getLastKnownPositionAsync().catch(() => null);
      if (last) return toCoordinates(last);
      throw error;
    }
  }
}

// Adresse zu Koordinaten über den Ortungsdienst des Geräts; leer, wenn er nicht (rechtzeitig) antwortet.
export async function addressAt(coords: Coordinates): Promise<Address> {
  const [address] = await withTimeout(Location.reverseGeocodeAsync(coords), GEOCODE_TIMEOUT_MS).catch(() => []);
  return {
    street: [address?.street, address?.streetNumber].filter(Boolean).join(' '),
    plz: address?.postalCode ?? '',
    city: address?.city ?? '',
  };
}

// Fragt die Standortfreigabe an und ermittelt die genaue Adresse.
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
