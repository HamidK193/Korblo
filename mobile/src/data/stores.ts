export type StoreId = 'lidl' | 'aldi' | 'aldi_nord' | 'rewe' | 'edeka' | 'kaufland' | 'penny' | 'netto' | 'norma';

// Handelskette mit Logo (Wikimedia Commons, gemeinfrei, Marke des Haendlers).
export type Chain = {
  id: StoreId;
  name: string;
  logo: number;
  // retailers.normalized_name in Supabase.
  retailer: string;
  // Erkennt die Kette an den OpenStreetMap-Tags brand, name oder operator (Fallback).
  pattern: RegExp;
};

// Reihenfolge wichtig: Aldi Nord vor Aldi Sued pruefen, sonst wird Aldi Nord als Aldi Sued erkannt.
export const chains: Chain[] = [
  { id: 'lidl', name: 'Lidl', logo: require('@/assets/images/stores/tiles/lidl.png'), retailer: 'lidl', pattern: /\blidl\b/i },
  { id: 'aldi_nord', name: 'Aldi Nord', logo: require('@/assets/images/stores/tiles/aldi_nord.png'), retailer: 'aldi nord', pattern: /aldi\s*nord/i },
  { id: 'aldi', name: 'Aldi Süd', logo: require('@/assets/images/stores/tiles/aldi.png'), retailer: 'aldi sued', pattern: /aldi\s*s(ü|ue|u)d/i },
  { id: 'rewe', name: 'Rewe', logo: require('@/assets/images/stores/tiles/rewe.png'), retailer: 'rewe', pattern: /\brewe\b/i },
  { id: 'edeka', name: 'Edeka', logo: require('@/assets/images/stores/tiles/edeka.png'), retailer: 'edeka', pattern: /\bedeka\b|e[\s-]center/i },
  { id: 'kaufland', name: 'Kaufland', logo: require('@/assets/images/stores/tiles/kaufland.png'), retailer: 'kaufland', pattern: /\bkaufland\b/i },
  { id: 'penny', name: 'Penny', logo: require('@/assets/images/stores/tiles/penny.png'), retailer: 'penny', pattern: /\bpenny\b/i },
  { id: 'netto', name: 'Netto', logo: require('@/assets/images/stores/tiles/netto.png'), retailer: 'netto marken-discount', pattern: /netto\s*marken/i },
  { id: 'norma', name: 'Norma', logo: require('@/assets/images/stores/tiles/norma.png'), retailer: 'norma', pattern: /\bnorma\b/i },
];

// Kette zu einem Händlernamen aus Supabase, z. B. „ALDI SÜD“ → aldi.
export function chainForRetailer(retailerName: string): StoreId | undefined {
  return chains.find((chain) => chain.pattern.test(retailerName))?.id;
}

export function getChain(id: StoreId): Chain {
  const chain = chains.find((item) => item.id === id);
  if (!chain) {
    throw new Error(`Unbekannte Kette: ${id}`);
  }
  return chain;
}

// Eine einzelne Filiale, z. B. aus OpenStreetMap.
export type Branch = {
  key: string;
  // UUID aus der Tabelle stores; fehlt bei Overpass-Fallback und Beispieldaten.
  uuid?: string;
  chainId: StoreId;
  address: string;
  latitude: number;
  longitude: number;
  distanceKm: number;
  // Rohwert aus OpenStreetMap, z. B. "Mo-Sa 07:00-22:00".
  openingHours?: string;
};

// Kette mit ihrer naechsten Filiale im Umkreis.
export type Store = {
  id: StoreId;
  // UUID der naechsten Filiale (fuer Preismeldungen).
  uuid?: string;
  name: string;
  address: string;
  latitude: number;
  longitude: number;
  distanceKm: number;
  openingHours?: string;
  branchCount: number;
};

// Mittelpunkt für die Beispielmärkte: geografische Mitte Deutschlands. Keine echte Region;
// die App fragt beim ersten Start nach dem Standort und sucht dann die Märkte dort.
export const DEFAULT_CENTER = { latitude: 51.1634, longitude: 10.4477 };

// Beispielposition: Entfernung in km in eine Himmelsrichtung vom Mittelpunkt.
function examplePosition(bearingDeg: number, distanceKm: number) {
  const rad = (bearingDeg * Math.PI) / 180;
  const latitude = DEFAULT_CENTER.latitude + (distanceKm * Math.cos(rad)) / 111.32;
  const longitude =
    DEFAULT_CENTER.longitude + (distanceKm * Math.sin(rad)) / (111.32 * Math.cos((DEFAULT_CENTER.latitude * Math.PI) / 180));
  return { latitude, longitude };
}

function exampleStore(id: StoreId, address: string, bearing: number, distanceKm: number, branchCount: number): Store {
  return {
    id,
    name: getChain(id).name,
    address,
    ...examplePosition(bearing, distanceKm),
    distanceKm,
    openingHours: 'Mo-Sa 07:00-22:00',
    branchCount,
  };
}

// Beispielmärkte zum Ausprobieren (Demo, z. B. für Tests), mit Musteradressen ohne echten Ort.
// Mit einem Standort ersetzt die Suche in OpenStreetMap sie durch die Filialen dort.
export const DEMO_STORES: Store[] = [
  exampleStore('lidl', 'Musterstraße 1', 250, 1.2, 3),
  exampleStore('aldi', 'Musterstraße 12', 80, 1.8, 2),
  exampleStore('rewe', 'Beispielweg 3', 10, 2.4, 2),
  exampleStore('edeka', 'Beispielweg 14', 130, 3.1, 2),
  exampleStore('kaufland', 'Marktplatz 5', 200, 3.8, 1),
  exampleStore('penny', 'Am Markt 2', 300, 4.2, 1),
];

export const DEMO_BRANCHES: Branch[] = DEMO_STORES.map((store) => ({
  key: `demo-${store.id}`,
  chainId: store.id,
  address: store.address,
  latitude: store.latitude,
  longitude: store.longitude,
  distanceKm: store.distanceKm,
  openingHours: store.openingHours,
}));
