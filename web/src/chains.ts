// Standard-Supermarktketten im Preisvergleich, wie in der App (mobile/src/data/stores.ts).
// Andere Händler (Feinkost, Drogerien, Bäckereien, die zweite Netto-Kette) bleiben außen vor.

export type ChainId = "lidl" | "aldi_nord" | "aldi" | "rewe" | "edeka" | "kaufland" | "penny" | "netto" | "norma";

type Chain = { id: ChainId; name: string; pattern: RegExp };

// Reihenfolge wichtig: Aldi Nord vor Aldi Süd prüfen.
export const chains: Chain[] = [
  { id: "lidl", name: "Lidl", pattern: /\blidl\b/i },
  { id: "aldi_nord", name: "Aldi Nord", pattern: /aldi\s*nord/i },
  { id: "aldi", name: "Aldi Süd", pattern: /aldi\s*s(ü|ue|u)d/i },
  { id: "rewe", name: "Rewe", pattern: /\brewe\b/i },
  { id: "edeka", name: "Edeka", pattern: /\bedeka\b|e[\s-]center/i },
  { id: "kaufland", name: "Kaufland", pattern: /\bkaufland\b/i },
  { id: "penny", name: "Penny", pattern: /\bpenny\b/i },
  { id: "netto", name: "Netto", pattern: /netto\s*marken/i },
  { id: "norma", name: "Norma", pattern: /\bnorma\b/i }
];

// Kette zu einem Händlernamen, z. B. „ALDI SÜD“ → aldi; unbekannte Händler → undefined.
export function chainForRetailer(retailer: string | null | undefined): ChainId | undefined {
  if (!retailer) return undefined;
  return chains.find((chain) => chain.pattern.test(retailer))?.id;
}

export function chainName(id: ChainId) {
  return chains.find((chain) => chain.id === id)?.name ?? id;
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
