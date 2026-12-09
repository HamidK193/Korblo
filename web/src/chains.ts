import table from "../../data/chains.json";

// Ketten aus data/chains.json, der einen Tabelle für Web, Android und iPhone (docs/KETTEN.md).
// Im Preisvergleich zählen nur die Standardketten (`standard`); andere bekannte Händler (Drogerien,
// Bio-Märkte, Netto (Stavenhagen)) erkennt die Tabelle, sie bleiben aber außen vor.

export type ChainId = "lidl" | "aldi_nord" | "aldi" | "rewe" | "edeka" | "kaufland" | "penny" | "netto" | "norma";

export type ChainEntry = {
  id: string;
  name: string;
  // Kennung und Name in der Supabase-Tabelle `retailers`.
  retailerId: string;
  retailerName: string;
  standard: boolean;
  // Wortfolgen in der Schreibweise von normalizeRetailerName.
  aliases: string[];
  // true: nur der ganze Name zählt („Müller“, nicht „Feinkost Müller“).
  wholeNameOnly?: boolean;
  // OpenStreetMap brand:wikidata.
  wikidata?: string[];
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

// Bekannte Kette zu einem Händlernamen: die längste Wortfolge aus `aliases`, die als ganze Wörter im
// Namen steht (bei gleicher Länge die Kette weiter vorn). „Aldi“ und „Netto“ ohne Zusatz bleiben offen.
export function knownChainForRetailer(retailer: string | null | undefined): ChainEntry | undefined {
  const key = retailer ?? "";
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
  if (matches.size >= 1_000) matches.clear();
  matches.set(key, best?.chain ?? null);
  return best?.chain;
}

const matches = new Map<string, ChainEntry | null>();

// Standardkette zu einem Händlernamen, z. B. „ALDI SÜD“ → aldi; andere Händler → undefined.
export function chainForRetailer(retailer: string | null | undefined): ChainId | undefined {
  const chain = knownChainForRetailer(retailer);
  return chain?.standard ? (chain.id as ChainId) : undefined;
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

// Anzeigename ohne Filialort: „Netto Marken-Discount“ → „Netto“.
export function retailerLabel(retailer: string) {
  const id = chainForRetailer(retailer);
  return id ? chainName(id) : retailer;
}
