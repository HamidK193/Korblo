// Händlernamen, die aus Produktnamen entfernt werden („Milch von Aldi“ → „Milch“). Nur für diese Bereinigung:
// welche Kette ein Händlername ist, steht in data/chains.json (web/src/chains.ts). Deshalb hier eigene
// Einträge für „Aldi“ und „Netto“ ohne Zusatz; „Aldi“ allein ist weder Aldi Nord noch Aldi Süd.
const retailerAliases: Record<string, string[]> = {
  Aldi: ["aldi"],
  "Aldi Nord": ["aldi nord"],
  "Aldi Süd": ["aldi sued", "aldi sud", "aldi süd"],
  Lidl: ["lidl"],
  Rewe: ["rewe to go", "rewe center", "rewe city", "rewe"],
  Edeka: ["edeka xpress", "edeka center", "e aktiv markt", "e center", "e-center", "edeka"],
  Kaufland: ["kaufland"],
  Penny: ["penny"],
  Netto: ["netto"],
  "Netto (Stavenhagen)": ["netto (stavenhagen)", "netto stavenhagen"],
  "Netto Marken-Discount": ["netto marken-discount", "netto marken discount"],
  Norma: ["norma"],
  Globus: ["globus"],
  Marktkauf: ["marktkauf"],
  nahkauf: ["nahkauf"],
  tegut: ["tegut teo", "tegut"],
  famila: ["famila"],
  HIT: ["hit"],
  "dm-drogerie markt": ["dm-drogerie markt", "dm drogerie markt", "dm drogeriemarkt", "dm"],
  Rossmann: ["rossmann drogeriemarkt", "rossmann"],
  Müller: ["müller drogeriemarkt", "mueller drogeriemarkt", "müller drogerie", "mueller drogerie", "müller", "mueller"],
  Budni: ["budnikowsky", "budni"],
  "denn's Biomarkt": ["denn's biomarkt", "denn’s biomarkt", "denn s biomarkt", "denns biomarkt", "denns"],
  Alnatura: ["alnatura super natur markt", "alnatura"],
  "BIO COMPANY": ["bio company"],
  basic: ["basic bio supermarkt", "basic biomarkt", "basic bio", "basic"]
};

const exactRetailerNames = new Set(["Müller", "basic"]);

function aliasSource(aliases: string[]) {
  return `(?:${[...aliases]
    .sort((a, b) => b.length - a.length)
    .map((alias) => alias.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, String.raw`[\s-]+`))
    .join("|")})`;
}

const retailerNameSource = aliasSource(Object.entries(retailerAliases)
  .filter(([name]) => !exactRetailerNames.has(name))
  .flatMap(([, aliases]) => aliases));
const ambiguousNameSource = aliasSource(Object.entries(retailerAliases)
  .filter(([name]) => exactRetailerNames.has(name))
  .flatMap(([, aliases]) => aliases));
const contextNameSource = String.raw`(?:${retailerNameSource}|${ambiguousNameSource}(?=\s*(?:$|[:,;|.)])))`;

const retailerContextPattern = new RegExp(
  String.raw`\b(?:exklusiv\s+)?(?:bei|von|im|aus\s+dem)\s+${contextNameSource}(?:\s+(?:markt|filiale))?(?![\p{L}\p{N}_])`,
  "giu"
);
const retailerNamePattern = new RegExp(
  String.raw`\b${retailerNameSource}(?:\s+(?:markt|filiale))?(?![\p{L}\p{N}_])`,
  "giu"
);
// Ambiguous surnames/product words need an exact name or an explicit chain label.
const ambiguousNamePattern = new RegExp(
  String.raw`^${ambiguousNameSource}$|^${ambiguousNameSource}\s*[:|]`, "giu"
);
const retailerNameCheckPattern = new RegExp(
  `${retailerContextPattern.source}|${retailerNamePattern.source}|${ambiguousNamePattern.source}`,
  "iu"
);

export function cleanProductName(rawName: string | null | undefined, fallback = "Produkt") {
  const sanitize = (value: string) => value
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b(?:mehr angebote|uvp|werbung)\b/giu, " ")
    .replace(retailerContextPattern, " ")
    .replace(ambiguousNamePattern, " ")
    .replace(retailerNamePattern, " ")
    .replace(/^[\s:|,;\-–—·]+|[\s:|,;\-–—·]+$/g, "")
    .replace(/\s+([,.)])/g, "$1")
    .replace(/\(\s*\)/g, "")
    .replace(/\s+/g, " ")
    .trim();

  return sanitize(rawName ?? "") || sanitize(fallback) || "Produkt";
}

export function containsRetailerName(value: string) {
  return retailerNameCheckPattern.test(value);
}
