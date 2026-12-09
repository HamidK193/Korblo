import table from './chains.json';

// Ketten aus data/chains.json, der einen Tabelle für Android, iPhone und Web (docs/KETTEN.md).
// mobile/src/data/chains.json ist eine Kopie (Metro liest nur Dateien in mobile/);
// __tests__/chains.test.ts prüft, dass beide gleich sind.

export type StoreId = 'lidl' | 'aldi' | 'aldi_nord' | 'rewe' | 'edeka' | 'kaufland' | 'penny' | 'netto' | 'norma';

export type ChainEntry = {
  id: string;
  name: string;
  // Kennung und Name in der Supabase-Tabelle retailers.
  retailerId: string;
  retailerName: string;
  // Standardkette im Preisvergleich (Liste, Märkte, Basics).
  standard: boolean;
  // Wortfolgen in der Schreibweise von normalizeRetailerName.
  aliases: string[];
  // true: nur der ganze Name zählt („Müller“, nicht „Feinkost Müller“).
  wholeNameOnly?: boolean;
  // OpenStreetMap brand:wikidata.
  wikidata?: string[];
};

export const chainTable: ChainEntry[] = table.chains;

// Handelskette mit Logo (Wikimedia Commons, gemeinfrei, Marke des Haendlers).
export type Chain = {
  id: StoreId;
  name: string;
  logo: number;
  // retailers.id in Supabase.
  retailerId: string;
};

const logos: Record<StoreId, number> = {
  lidl: require('@/assets/images/stores/tiles/lidl.png'),
  aldi_nord: require('@/assets/images/stores/tiles/aldi_nord.png'),
  aldi: require('@/assets/images/stores/tiles/aldi.png'),
  rewe: require('@/assets/images/stores/tiles/rewe.png'),
  edeka: require('@/assets/images/stores/tiles/edeka.png'),
  kaufland: require('@/assets/images/stores/tiles/kaufland.png'),
  penny: require('@/assets/images/stores/tiles/penny.png'),
  netto: require('@/assets/images/stores/tiles/netto.png'),
  norma: require('@/assets/images/stores/tiles/norma.png'),
};

// Die Standardketten in der Reihenfolge der Tabelle (Anzeige und Gleichstand im Einkaufsplan).
export const chains: Chain[] = chainTable
  .filter((chain) => chain.standard)
  .map((chain) => ({ id: chain.id as StoreId, name: chain.name, logo: logos[chain.id as StoreId], retailerId: chain.retailerId }));

// Vergleichsschreibweise wie im Backend: klein, ä→ae, ö→oe, ü→ue, ß→ss, ohne Akzente,
// alles außer a–z und 0–9 wird zu einem Leerzeichen („Netto Marken-Discount“ → „netto marken discount“).
export function normalizeRetailerName(value: string): string {
  return value
    .normalize('NFC')
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

// Bekannte Kette zu einem Händlernamen: die längste Wortfolge aus aliases, die als ganze Wörter im
// Namen steht (bei gleicher Länge die Kette weiter vorn). „Aldi“ und „Netto“ ohne Zusatz bleiben offen.
export function knownChainForRetailer(retailerName: string | null | undefined): ChainEntry | undefined {
  const key = retailerName ?? '';
  const cached = matches.get(key);
  if (cached !== undefined) return cached ?? undefined;
  const name = normalizeRetailerName(key);
  const padded = ` ${name} `;
  let best: { chain: ChainEntry; length: number } | undefined;
  for (const chain of name ? chainTable : []) {
    for (const alias of chain.aliases) {
      const hit = chain.wholeNameOnly ? name === alias : padded.includes(` ${alias} `);
      if (hit && alias.length > (best?.length ?? 0)) best = { chain, length: alias.length };
    }
  }
  // Wenige verschiedene Händlernamen, aber viele Aufrufe (je Preis und Filiale): Ergebnis merken.
  if (matches.size >= 1000) matches.clear();
  matches.set(key, best?.chain ?? null);
  return best?.chain;
}

const matches = new Map<string, ChainEntry | null>();

// Standardkette zu einem Händlernamen aus Supabase, z. B. „ALDI SÜD“ → aldi; andere Händler → undefined.
export function chainForRetailer(retailerName: string | null | undefined): StoreId | undefined {
  const chain = knownChainForRetailer(retailerName);
  return chain?.standard ? (chain.id as StoreId) : undefined;
}

// Standardkette zu einer Filiale aus OpenStreetMap: zuerst brand:wikidata, dann brand, name, operator.
// Erkennt ein Tag eine andere bekannte Kette (z. B. Netto (Stavenhagen)), bleibt die Filiale außen vor.
export function chainForOsmTags(tags: Record<string, string | undefined>): StoreId | undefined {
  const wikidata = tags['brand:wikidata'];
  const byWikidata = wikidata ? chainTable.find((chain) => chain.wikidata?.includes(wikidata)) : undefined;
  if (byWikidata) return byWikidata.standard ? (byWikidata.id as StoreId) : undefined;
  for (const value of [tags.brand, tags.name, tags.operator]) {
    const chain = knownChainForRetailer(value);
    if (chain) return chain.standard ? (chain.id as StoreId) : undefined;
  }
  return undefined;
}

// Position in der Tabelle: entscheidet bei Gleichstand im Einkaufsplan.
export function chainRank(id: StoreId): number {
  const index = chains.findIndex((chain) => chain.id === id);
  return index < 0 ? chains.length : index;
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
