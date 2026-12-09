import table from './chains.json';

// Ketten aus data/chains.json, der einen Tabelle für Android, iPhone und Web (docs/KETTEN.md).
// mobile/src/data/chains.json ist eine Kopie (Metro liest nur Dateien in mobile/);
// __tests__/chains.test.ts prüft, dass beide gleich sind.

export type StoreId = 'lidl' | 'aldi' | 'aldi_nord' | 'rewe' | 'edeka' | 'kaufland' | 'penny' | 'netto' | 'norma';

// Ein Händler (eine Firma) einer Kette mit mehreren Händlern, z. B. Netto (Stavenhagen) in der Kette Netto.
export type ChainMember = {
  // Kennung und Name in der Supabase-Tabelle retailers.
  retailerId: string;
  retailerName: string;
  aliases: string[];
  wikidata?: string[];
};

export type ChainEntry = {
  id: string;
  name: string;
  // Kennung und Name in der Supabase-Tabelle retailers; fehlen bei einer Kette mit members.
  retailerId?: string;
  retailerName?: string;
  // Standardkette im Preisvergleich (Liste, Märkte, Basics).
  standard: boolean;
  // Wortfolgen in der Schreibweise von normalizeRetailerName (bei members: ohne bestimmten Händler, „netto“).
  aliases: string[];
  // true: nur der ganze Name zählt („Müller“, nicht „Feinkost Müller“).
  wholeNameOnly?: boolean;
  // OpenStreetMap brand:wikidata.
  wikidata?: string[];
  // Händler der Kette (Netto: Netto Marken-Discount, Netto (Stavenhagen)), je mit eigenen Preisen und Filialen.
  members?: ChainMember[];
};

export const chainTable: ChainEntry[] = table.chains;

// Handelskette mit Logo (Wikimedia Commons, gemeinfrei, Marke des Haendlers).
export type Chain = {
  id: StoreId;
  name: string;
  logo: number;
  // retailers.id in Supabase; fehlt bei Netto (zwei Händler, siehe ChainEntry.members).
  retailerId?: string;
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

type RetailerMatch = { chain: ChainEntry; member?: ChainMember };

// Kette (und bei Ketten mit members der Händler) zu einem Händlernamen: die längste Wortfolge, die als ganze
// Wörter im Namen steht, die Wortfolgen der Händler eingeschlossen (bei gleicher Länge die Kette weiter vorn).
// „Aldi“ ohne Zusatz bleibt offen; „Netto“ ohne Zusatz ist Netto ohne bestimmten Händler.
function retailerMatch(retailerName: string | null | undefined): RetailerMatch | undefined {
  const key = retailerName ?? '';
  const cached = matches.get(key);
  if (cached !== undefined) return cached ?? undefined;
  const name = normalizeRetailerName(key);
  const padded = ` ${name} `;
  let best: (RetailerMatch & { length: number }) | undefined;
  const consider = (chain: ChainEntry, aliases: string[], member?: ChainMember) => {
    for (const alias of aliases) {
      const hit = chain.wholeNameOnly ? name === alias : padded.includes(` ${alias} `);
      if (hit && alias.length > (best?.length ?? 0)) best = { chain, member, length: alias.length };
    }
  };
  for (const chain of name ? chainTable : []) {
    consider(chain, chain.aliases);
    for (const member of chain.members ?? []) consider(chain, member.aliases, member);
  }
  const result = best ? { chain: best.chain, member: best.member } : undefined;
  // Wenige verschiedene Händlernamen, aber viele Aufrufe (je Preis und Filiale): Ergebnis merken.
  if (matches.size >= 1000) matches.clear();
  matches.set(key, result ?? null);
  return result;
}

const matches = new Map<string, RetailerMatch | null>();

// Bekannte Kette zu einem Händlernamen („Netto (Stavenhagen)“ → netto), sonst undefined.
export function knownChainForRetailer(retailerName: string | null | undefined): ChainEntry | undefined {
  return retailerMatch(retailerName)?.chain;
}

// Händler einer Kette mit members („Netto (Stavenhagen)“ → netto_dansk); „Netto“ allein und andere Ketten → undefined.
export function chainMemberForRetailer(retailerName: string | null | undefined): string | undefined {
  return retailerMatch(retailerName)?.member?.retailerId;
}

// Standardkette zu einem Händlernamen aus Supabase, z. B. „ALDI SÜD“ → aldi; andere Händler → undefined.
export function chainForRetailer(retailerName: string | null | undefined): StoreId | undefined {
  const chain = knownChainForRetailer(retailerName);
  return chain?.standard ? (chain.id as StoreId) : undefined;
}

// Markt einer Filiale oder eines Preises: Standardkette und, bei Netto, der Händler (fehlt bei „Netto“ allein).
export type Market = { chainId: StoreId; member?: string };

export function marketForRetailer(retailerName: string | null | undefined): Market | undefined {
  const match = retailerMatch(retailerName);
  if (!match?.chain.standard) return undefined;
  return { chainId: match.chain.id as StoreId, member: match.member?.retailerId };
}

// Standardkette und Händler zu einer Filiale aus OpenStreetMap: zuerst brand:wikidata (bei Netto je Händler),
// dann brand, name, operator. Erkennt ein Tag eine andere bekannte Kette (z. B. dm), bleibt die Filiale außen vor.
// Wie detect_retailer im Backend gilt Netto ohne Wikidata und ohne Zusatz als Netto Marken-Discount, damit der
// Overpass-Ersatz dieselben Filialen kennt wie die Tabelle stores.
export function marketForOsmTags(tags: Record<string, string | undefined>): Market | undefined {
  const wikidata = tags['brand:wikidata'];
  if (wikidata) {
    for (const chain of chainTable) {
      if (chain.wikidata?.includes(wikidata)) return chain.standard ? { chainId: chain.id as StoreId } : undefined;
      const member = chain.members?.find((item) => item.wikidata?.includes(wikidata));
      if (member) return chain.standard ? { chainId: chain.id as StoreId, member: member.retailerId } : undefined;
    }
  }
  for (const value of [tags.brand, tags.name, tags.operator]) {
    const match = retailerMatch(value);
    if (!match) continue;
    if (!match.chain.standard) return undefined;
    const member = match.member?.retailerId ?? match.chain.members?.[0]?.retailerId;
    return { chainId: match.chain.id as StoreId, member };
  }
  return undefined;
}

// Nur die Standardkette einer OpenStreetMap-Filiale (siehe marketForOsmTags).
export function chainForOsmTags(tags: Record<string, string | undefined>): StoreId | undefined {
  return marketForOsmTags(tags)?.chainId;
}

// Märkte im Umkreis (docs/KETTEN.md, „Umkreis je Händler“): je Filiale die Kette und, bei bekanntem Händler
// einer Kette mit members, zusätzlich „kette:händler“ („netto:netto_dansk“).
export function nearbyMarketKeys(markets: Iterable<Market>): Set<string> {
  const keys = new Set<string>();
  for (const { chainId, member } of markets) {
    keys.add(chainId);
    if (member) keys.add(`${chainId}:${member}`);
  }
  return keys;
}

// Gespeicherte Kennung → Standardkette: die Kette selbst oder eine Händler-Kennung aus retailers
// (netto_dansk → netto, aldi_sued → aldi). Ältere gespeicherte Werte bleiben so gültig.
export function chainForStoredId(id: unknown): StoreId | undefined {
  if (typeof id !== 'string') return undefined;
  const entry = chainTable.find((chain) => chain.standard
    && (chain.id === id || chain.retailerId === id || chain.members?.some((member) => member.retailerId === id)));
  return entry?.id as StoreId | undefined;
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
  // Händler bei Ketten mit mehreren Händlern (Netto: netto_md, netto_dansk); für den Umkreis je Händler.
  member?: string;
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
