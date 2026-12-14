import table from "../../data/chains.json";

// Ketten aus data/chains.json, der einen Tabelle für Web, Android und iPhone (docs/KETTEN.md).
// Im Preisvergleich zählen nur die Standardketten (`standard`); andere bekannte Händler (Drogerien,
// Bio-Märkte, Globus) erkennt die Tabelle, sie bleiben aber außen vor. Netto fasst zwei Händler zusammen
// (`members`: Netto Marken-Discount, Netto (Stavenhagen)), mit eigenen Preisen und Filialen je Händler.

export type ChainId = "lidl" | "aldi_nord" | "aldi" | "rewe" | "edeka" | "kaufland" | "penny" | "netto" | "norma" | "combi";

// Ein Händler (eine Firma) einer Kette mit mehreren Händlern, z. B. Netto (Stavenhagen).
export type ChainMember = {
  // Kennung und Name in der Supabase-Tabelle `retailers`.
  retailerId: string;
  retailerName: string;
  aliases: string[];
  wikidata?: string[];
};

export type ChainEntry = {
  id: string;
  name: string;
  // Kennung und Name in der Supabase-Tabelle `retailers`; fehlen bei einer Kette mit `members`.
  retailerId?: string;
  retailerName?: string;
  standard: boolean;
  // Wortfolgen in der Schreibweise von normalizeRetailerName (bei `members`: ohne bestimmten Händler, „netto“).
  aliases: string[];
  // true: nur der ganze Name zählt („Müller“, nicht „Feinkost Müller“).
  wholeNameOnly?: boolean;
  // OpenStreetMap brand:wikidata.
  wikidata?: string[];
  // Händler der Kette (Netto); jeder mit eigenen Preisen und Filialen.
  members?: ChainMember[];
};

export const chainTable: ChainEntry[] = table.chains;

type Chain = { id: ChainId; name: string };

// Standardketten in der Reihenfolge der Tabelle (Anzeige und Gleichstand im Einkaufsplan).
export const chains: Chain[] = chainTable
  .filter((chain) => chain.standard)
  .map((chain) => ({ id: chain.id as ChainId, name: chain.name }));

// Vergleichsschreibweise wie im Backend: klein, ä→ae, ö→oe, ü→ue, ß→ss, ohne Akzente,
// alles außer a–z und 0–9 wird zu einem Leerzeichen („Netto Marken-Discount“ → „netto marken discount“).
export function normalizeRetailerName(value: string) {
  return value
    .normalize("NFC")
    .toLowerCase()
    .replace(/ä/g, "ae")
    .replace(/ö/g, "oe")
    .replace(/ü/g, "ue")
    .replace(/ß/g, "ss")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

type RetailerMatch = { chain: ChainEntry; member?: ChainMember };

// Kette (und bei Ketten mit `members` der Händler) zu einem Händlernamen: die längste Wortfolge, die als
// ganze Wörter im Namen steht, die Wortfolgen der Händler eingeschlossen (bei gleicher Länge die Kette
// weiter vorn). „Aldi“ ohne Zusatz bleibt offen; „Netto“ ohne Zusatz ist Netto ohne bestimmten Händler.
function retailerMatch(retailer: string | null | undefined): RetailerMatch | undefined {
  const key = retailer ?? "";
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
  if (matches.size >= 1_000) matches.clear();
  matches.set(key, result ?? null);
  return result;
}

const matches = new Map<string, RetailerMatch | null>();

// Bekannte Kette zu einem Händlernamen („Netto (Stavenhagen)“ → netto), sonst undefined.
export function knownChainForRetailer(retailer: string | null | undefined): ChainEntry | undefined {
  return retailerMatch(retailer)?.chain;
}

// Händler einer Kette mit `members` („Netto (Stavenhagen)“ → netto_dansk); „Netto“ allein und andere
// Ketten → undefined.
export function chainMemberForRetailer(retailer: string | null | undefined): string | undefined {
  return retailerMatch(retailer)?.member?.retailerId;
}

// Standardkette zu einem Händlernamen, z. B. „ALDI SÜD“ → aldi; andere Händler → undefined.
export function chainForRetailer(retailer: string | null | undefined): ChainId | undefined {
  const chain = knownChainForRetailer(retailer);
  return chain?.standard ? (chain.id as ChainId) : undefined;
}

// Gespeicherte Kennung → Standardkette: die Kette selbst oder eine Händler-Kennung aus `retailers`
// (`netto_dansk` → netto, `aldi_sued` → aldi). Ältere gespeicherte Werte bleiben so gültig.
export function chainForStoredId(id: unknown): ChainId | undefined {
  if (typeof id !== "string") return undefined;
  const entry = chainTable.find((chain) => chain.standard
    && (chain.id === id || chain.retailerId === id || chain.members?.some((member) => member.retailerId === id)));
  return entry?.id as ChainId | undefined;
}

// Händlername zu OpenStreetMap brand:wikidata (bei Netto der Händler), sonst undefined.
export function retailerNameForWikidata(wikidata: string | null | undefined): string | undefined {
  if (!wikidata) return undefined;
  for (const chain of chainTable) {
    if (chain.wikidata?.includes(wikidata)) return chain.retailerName ?? chain.name;
    const member = chain.members?.find((item) => item.wikidata?.includes(wikidata));
    if (member) return member.retailerName;
  }
  return undefined;
}

// Händlername einer OpenStreetMap-Filiale, gleiche Regel wie marketForOsmTags (Android) und detect_retailer
// (Backend): zuerst brand:wikidata, dann brand, name, operator nach der Tabelle. „Aldi“ allein bleibt offen
// (keine Filiale); „Netto“ allein gilt wie im Backend als Netto Marken-Discount (erster Händler der Kette).
export function retailerNameForOsmTags(tags: Record<string, string | undefined>): string | undefined {
  const byWikidata = retailerNameForWikidata(tags["brand:wikidata"]);
  if (byWikidata) return byWikidata;
  for (const value of [tags.brand, tags.name, tags.operator]) {
    const match = retailerMatch(value);
    if (!match) continue;
    const member = match.member ?? match.chain.members?.[0];
    return member?.retailerName ?? match.chain.retailerName ?? match.chain.name;
  }
  return undefined;
}

export function chainName(id: ChainId) {
  return chains.find((chain) => chain.id === id)?.name ?? id;
}

// Position in der Tabelle: entscheidet bei Gleichstand im Einkaufsplan.
export function chainRank(id: ChainId) {
  const index = chains.findIndex((chain) => chain.id === id);
  return index < 0 ? chains.length : index;
}

// Kette zu Anzeigename („Netto“) oder Händlername („Netto Marken-Discount“).
export function resolveChain(nameOrRetailer: string | null | undefined): ChainId | undefined {
  if (!nameOrRetailer) return undefined;
  const label = nameOrRetailer.trim().toLowerCase();
  return chains.find((chain) => chain.name.toLowerCase() === label)?.id ?? chainForRetailer(nameOrRetailer);
}

// Anzeigename ohne Filialort: „Netto Marken-Discount“ und „Netto (Stavenhagen)“ → „Netto“.
export function retailerLabel(retailer: string) {
  const id = chainForRetailer(retailer);
  return id ? chainName(id) : retailer;
}
