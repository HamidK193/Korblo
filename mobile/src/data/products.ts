import type { StoreId } from './stores';

export type PriceSource = string;

export type PriceObservation = {
  // ID der Preisbeobachtung in Supabase (nur echte Preise); für „Angebot ist vorbei“.
  id?: string;
  storeId: StoreId;
  // Händler bei Ketten mit mehreren Händlern (Netto: netto_md, netto_dansk; fehlt bei „Netto“ allein).
  // Für den Umkreis je Händler (docs/KETTEN.md); angezeigt wird immer die Kette.
  member?: string;
  price: number;
  regularPrice?: number;
  source: PriceSource;
  observedAt: string; // ISO-Datum
  validUntil?: string;
  // Aktionspreis (Prospekt, App-Preis); fehlt bei Demo-Preisen.
  isOffer?: boolean;
  // true fuer erfundene Demo-Preise; echte Beobachtungen kommen aus Supabase.
  demo: boolean;
  // Echte Beobachtungen: Beleg und Ort der Beobachtung.
  sourceUrl?: string;
  locationLabel?: string;
  // Preis über einen Produkttyp (Basics): der konkrete Artikel bei dieser Kette, z. B. „Milbona H-Milch 1,5 %“.
  offerName?: string;
  // Basics: Preis auf diese Menge umgerechnet („400 g“), weil die Packung abweicht; dann steht „umgerechnet auf 400 g“ dabei.
  convertedTo?: string;
};

// Markenart wie in Supabase (Spalte brand_type der Preise und Artikel). Eigenmarke = private_label.
export type BrandType = 'manufacturer' | 'private_label' | 'unbranded' | 'unknown';

export type Category = {
  id: string;
  // Name wie in data/categories.json
  label: string;
  // Kurz für die Kreise auf der Startseite
  shortLabel: string;
  // Frühere Katalognamen, die Supabase bis zur Neuzuordnung noch liefern kann (nur zum Filtern).
  legacy?: string[];
};

// Produktinfos wie bei Open Food Facts (Demo-Werte oder echte Daten aus off_products).
export type ProductInfo = {
  nutriScore?: 'A' | 'B' | 'C' | 'D' | 'E';
  labels: string[];
  // Bezeichnung laut Packung, z. B. „Vollmilchschokolade“
  genericName?: string;
  ingredients?: string;
  // Hauptallergene (EU) und mögliche Spuren, deutsch
  allergens?: string[];
  traces?: string[];
  ean: string;
  // pro 100 g bzw. 100 ml; fehlende Werte bleiben leer
  nutrition: Partial<Record<'energyKcal' | 'fat' | 'carbs' | 'sugar' | 'protein' | 'salt', number>>;
  // Quelle der Produktdaten, z. B. "Open Food Facts (ODbL)"
  source?: string;
};

export type ImageKind = 'packshot' | 'ai_packshot' | 'produce';

export type Product = {
  id: string;
  // Barcode; bei echten Produkten aus der Datenbank, noetig fuer Preismeldungen.
  gtin?: string;
  name: string;
  brand: string;
  categoryId: string;
  // Weitere Gänge aus products.extra_categories (z. B. vegane Käsealternative auch unter „Käse“).
  extraCategoryIds?: string[];
  packageSize: string;
  unitAmount: number; // Menge in kg bzw. l fuer den Grundpreis
  unit: 'kg' | 'l' | 'Stk';
  imageUrl: string;
  // Urheber und Lizenz aus image_attribution/image_license der Datenbank (Open Food Facts, Open Beauty Facts,
  // Open Pet Food Facts, Open Products Facts: CC BY-SA 3.0), für jeden Bild-Host gleich; Nachweis gesammelt unter „Datenquellen“.
  imageCredit?: string;
  imageThumbUrl?: string;
  imageSourcePage?: string;
  // true: freigegebenes KI-Bild (aus dem Foto erzeugt); ohne sichtbares Kennzeichen (Hinweis unter „Datenquellen“).
  imageAi?: boolean;
  // Bildart aus start_page; „produce“ (lose Ware) füllt die Bildfläche, alle anderen Bilder stehen ganz darin.
  imageKind?: ImageKind;
  productSourcePage?: string;
  keywords?: string[];
  info?: ProductInfo;
  prices: PriceObservation[];
  // Durchschnittspreise der letzten 8 Wochen (aelteste zuerst).
  history: number[];
  // Nur bei Katalogartikeln: Basics-Produkttyp (z. B. water_15l) für „Vergleichbar: … ab …“
  // und ob es gerade irgendwo einen öffentlichen Preis gibt (public_catalog_articles.has_price).
  basicType?: string;
  hasPrice?: boolean;
  // Nur bei Katalogartikeln: gleiches Produkt (family_key) und Größe; gleiche Familie + Größe = Dublette.
  familyKey?: string;
  sizeKey?: string;
  // Markenart aus Supabase (Artikel, sonst Preise); fehlt bei Demo-Daten und Basics. Für den Filter „Eigenmarke“.
  brandType?: BrandType;
};

// Alle Daten in dieser Datei sind DEMO-Daten fuer das Design-MVP.
// Sie sind keine echten Marktpreise und werden in der App als Demo markiert.
export const DEMO_DATA_DATE = '2026-10-02';

// Bilder nur aus der Datenbank (Betreiberentscheidung 11.12.2026): Demo-Produkte haben kein Foto und zeigen
// die Schrift-Kachel.

// Die 14 Gänge aus data/categories.json (Version 2) in derselben Reihenfolge, plus „Sonstiges“.
// __tests__/categories.test.ts prüft, dass IDs, Namen und Reihenfolge übereinstimmen.
export const categories: Category[] = [
  { id: 'obst-gemuese', label: 'Obst & Gemüse', shortLabel: 'Obst', legacy: ['Obst', 'Gemüse'] },
  { id: 'brot-backwaren', label: 'Brot & Backwaren', shortLabel: 'Brot', legacy: ['Backwaren'] },
  { id: 'molkerei-eier', label: 'Milch, Molkerei & Eier', shortLabel: 'Molkerei', legacy: ['Molkerei'] },
  { id: 'kaese', label: 'Käse', shortLabel: 'Käse' },
  { id: 'fleisch-fisch', label: 'Fleisch, Wurst & Fisch', shortLabel: 'Fleisch', legacy: ['Fleisch'] },
  { id: 'vegan', label: 'Vegetarisch & vegan', shortLabel: 'Veggie' },
  { id: 'tiefkuehl', label: 'Tiefkühl', shortLabel: 'Tiefkühl' },
  { id: 'fertiges-feinkost', label: 'Fertiges & Feinkost', shortLabel: 'Feinkost', legacy: ['Frische'] },
  { id: 'vorrat', label: 'Kochen & Backen', shortLabel: 'Kochen', legacy: ['Vorratsschrank', 'Trockenware', 'Backen'] },
  { id: 'fruehstueck', label: 'Frühstück', shortLabel: 'Frühstück' },
  { id: 'suesses-snacks', label: 'Süßes & Snacks', shortLabel: 'Süßes', legacy: ['Süßigkeiten'] },
  { id: 'getraenke', label: 'Getränke', shortLabel: 'Getränke' },
  { id: 'drogerie-haushalt', label: 'Drogerie & Haushalt', shortLabel: 'Drogerie', legacy: ['Drogerie'] },
  { id: 'baby', label: 'Baby', shortLabel: 'Baby', legacy: ['Baby & Tier'] },
  { id: 'tier', label: 'Tierfutter', shortLabel: 'Tierfutter', legacy: ['Tierbedarf'] },
  { id: 'sonstiges', label: 'Sonstiges', shortLabel: 'Sonstiges', legacy: ['Non-Food'] },
];

// Gehört ein Produkt zu einem Gang? Hauptgang oder einer der weiteren Gänge.
export function inCategory(product: Pick<Product, 'categoryId' | 'extraCategoryIds'>, categoryId: string): boolean {
  return product.categoryId === categoryId || (product.extraCategoryIds?.includes(categoryId) ?? false);
}

// Kategorie-IDs der App bis Dezember 2026, z. B. aus dem Preis-Zwischenspeicher.
const LEGACY_CATEGORY_IDS: Record<string, string> = {
  obst: 'obst-gemuese',
  milch: 'molkerei-eier',
  frische: 'fertiges-feinkost',
  brot: 'brot-backwaren',
  snacks: 'suesses-snacks',
  fleisch: 'fleisch-fisch',
  drogerie: 'drogerie-haushalt',
  'baby-tier': 'baby',
  tierbedarf: 'tier',
};

export function currentCategoryId(id: string): string {
  return LEGACY_CATEGORY_IDS[id] ?? (categories.some((category) => category.id === id) ? id : 'sonstiges');
}

type Seed = Omit<Product, 'prices' | 'history'> & {
  prices: [StoreId, number, number?, PriceSource?][];
};

const seeds: Seed[] = [
  {
    id: 'butter_250',
    name: 'Irische Butter',
    brand: 'Kerrygold',
    categoryId: 'molkerei-eier',
    packageSize: '250 g',
    unitAmount: 0.25,
    unit: 'kg',
    imageUrl: '',
    prices: [
      ['lidl', 1.49, 2.49, 'Prospekt'],
      ['aldi', 1.69],
      ['penny', 1.89],
      ['rewe', 2.29, undefined, 'Open Prices'],
      ['edeka', 2.49],
      ['kaufland', 2.49],
    ],
  },
  {
    id: 'milk_15',
    name: 'H-Milch 1,5 %',
    brand: 'Weihenstephan',
    categoryId: 'molkerei-eier',
    packageSize: '1 l',
    unitAmount: 1,
    unit: 'l',
    imageUrl: '',
    keywords: ['milch'],
    prices: [
      ['aldi', 1.15, undefined, 'Open Prices'],
      ['lidl', 1.19],
      ['rewe', 1.29, 1.79, 'Prospekt'],
      ['edeka', 1.49],
    ],
  },
  {
    id: 'eggs_10',
    name: 'Eier Bodenhaltung',
    brand: 'Gut & Günstig',
    categoryId: 'molkerei-eier',
    packageSize: '10 Stück',
    unitAmount: 10,
    unit: 'Stk',
    imageUrl: '',
    prices: [
      ['lidl', 2.19],
      ['aldi', 2.19],
      ['kaufland', 2.29],
      ['rewe', 2.59, undefined, 'Open Prices'],
    ],
  },
  {
    id: 'bananas_1kg',
    name: 'Bananen',
    brand: 'Chiquita',
    categoryId: 'obst-gemuese',
    packageSize: '1 kg',
    unitAmount: 1,
    unit: 'kg',
    imageUrl: '',
    prices: [
      ['aldi', 1.29, 1.69, 'Prospekt'],
      ['lidl', 1.39],
      ['penny', 1.49],
      ['edeka', 1.99],
    ],
  },
  {
    id: 'pasta_500',
    name: 'Spaghetti N.5',
    brand: 'Barilla',
    categoryId: 'vorrat',
    packageSize: '500 g',
    unitAmount: 0.5,
    unit: 'kg',
    imageUrl: '',
    prices: [
      ['rewe', 0.99, 1.99, 'Prospekt'],
      ['kaufland', 1.29],
      ['edeka', 1.49],
      ['lidl', 1.59, undefined, 'Open Prices'],
    ],
  },
  {
    id: 'coffee_500',
    name: 'Caffè Crema Bohnen',
    brand: 'Lavazza',
    categoryId: 'fruehstueck',
    packageSize: '1 kg',
    unitAmount: 1,
    unit: 'kg',
    imageUrl: '',
    keywords: ['kaffee', 'espresso'],
    prices: [
      ['kaufland', 9.99, 15.99, 'Prospekt'],
      ['lidl', 11.99],
      ['aldi', 12.49],
      ['rewe', 13.99, undefined, 'Open Prices'],
      ['edeka', 14.49],
    ],
  },
  {
    id: 'bread_500',
    name: 'Buttertoast',
    brand: 'Golden Toast',
    categoryId: 'brot-backwaren',
    packageSize: '500 g',
    unitAmount: 0.5,
    unit: 'kg',
    imageUrl: '',
    prices: [
      ['penny', 1.49],
      ['lidl', 1.59],
      ['rewe', 1.79, undefined, 'Open Prices'],
    ],
  },
  {
    id: 'water_6x15',
    name: 'Mineralwasser Medium',
    brand: 'Gerolsteiner',
    categoryId: 'getraenke',
    packageSize: '6 × 1,5 l',
    unitAmount: 9,
    unit: 'l',
    imageUrl: '',
    prices: [
      ['kaufland', 4.49, 5.49, 'Prospekt'],
      ['rewe', 4.99],
      ['edeka', 5.29],
    ],
  },
  {
    id: 'chocolate_100',
    name: 'Alpenmilch Schokolade',
    brand: 'Milka',
    categoryId: 'suesses-snacks',
    packageSize: '100 g',
    unitAmount: 0.1,
    unit: 'kg',
    imageUrl: '',
    prices: [
      ['penny', 0.88, 1.49, 'Prospekt'],
      ['lidl', 0.99],
      ['aldi', 0.99],
      ['rewe', 1.29, undefined, 'Open Prices'],
    ],
  },
  {
    id: 'pizza_ristorante',
    name: 'Pizza Ristorante Salame',
    brand: 'Dr. Oetker',
    categoryId: 'tiefkuehl',
    packageSize: '320 g',
    unitAmount: 0.32,
    unit: 'kg',
    imageUrl: '',
    prices: [
      ['edeka', 1.99, 3.49, 'Prospekt'],
      ['kaufland', 2.29],
      ['rewe', 2.79],
    ],
  },
  {
    id: 'detergent_18',
    name: 'Universal Megaperls',
    brand: 'Persil',
    categoryId: 'drogerie-haushalt',
    packageSize: '18 WL',
    unitAmount: 18,
    unit: 'Stk',
    imageUrl: '',
    prices: [
      ['kaufland', 4.99, 6.99, 'Prospekt'],
      ['rewe', 5.69],
      ['edeka', 5.99],
    ],
  },
  {
    id: 'oats_500',
    name: 'Zarte Haferflocken',
    brand: 'Kölln',
    categoryId: 'fruehstueck',
    packageSize: '500 g',
    unitAmount: 0.5,
    unit: 'kg',
    imageUrl: '',
    prices: [
      ['aldi', 1.49],
      ['lidl', 1.49, undefined, 'Open Prices'],
      ['edeka', 1.89],
    ],
  },
];

// Deterministischer Demo-Verlauf, damit der Preisindikator etwas zeigen kann.
function demoHistory(seed: Seed): number[] {
  const regular = Math.max(...seed.prices.map(([, price, regularPrice]) => regularPrice ?? price));
  const cheapest = Math.min(...seed.prices.map(([, price]) => price));
  const base = (regular + cheapest) / 2;
  return Array.from({ length: 8 }, (_, week) => {
    const wave = Math.sin((week + seed.id.length) * 1.3) * 0.08;
    return Math.round(base * (1 + wave) * 100) / 100;
  });
}

// Demo-Produktinfos fuer einige Artikel; die uebrigen zeigen "Produktinfos folgen".
const infos: Record<string, ProductInfo> = {
  butter_250: {
    nutriScore: 'E',
    labels: ['Weidemilch', 'Vegetarisch'],
    ingredients: 'Butter (aus Milch), Speisesalz.',
    ean: '5011038133184',
    nutrition: { energyKcal: 740, fat: 82, carbs: 0.7, sugar: 0.7, protein: 0.7, salt: 1.2 },
  },
  milk_15: {
    nutriScore: 'A',
    labels: ['Vegetarisch'],
    ingredients: 'Milch, ultrahocherhitzt, 1,5 % Fett.',
    ean: '4008452011004',
    nutrition: { energyKcal: 47, fat: 1.5, carbs: 4.9, sugar: 4.9, protein: 3.4, salt: 0.13 },
  },
  pasta_500: {
    nutriScore: 'A',
    labels: ['Vegan'],
    ingredients: 'Hartweizengrieß, Wasser.',
    ean: '8076800195057',
    nutrition: { energyKcal: 359, fat: 2, carbs: 71, sugar: 3.5, protein: 13, salt: 0.01 },
  },
  coffee_500: {
    labels: ['Vegan'],
    ingredients: '100 % Kaffeebohnen, geröstet (Arabica und Robusta).',
    ean: '8000070038783',
    nutrition: { energyKcal: 2, fat: 0, carbs: 0, sugar: 0, protein: 0.1, salt: 0 },
  },
  bananas_1kg: {
    nutriScore: 'A',
    labels: ['Vegan'],
    ingredients: 'Bananen.',
    ean: '4011800568109',
    nutrition: { energyKcal: 89, fat: 0.3, carbs: 20, sugar: 17, protein: 1.1, salt: 0 },
  },
  chocolate_100: {
    nutriScore: 'E',
    labels: ['Vegetarisch'],
    ingredients: 'Zucker, Kakaobutter, Magermilchpulver, Kakaomasse, Süßmolkenpulver, Butterreinfett, Haselnussmasse, Emulgator (Sojalecithine), Aroma.',
    ean: '7622210449283',
    nutrition: { energyKcal: 539, fat: 30, carbs: 58, sugar: 57, protein: 6.3, salt: 0.37 },
  },
};

export const products: Product[] = seeds.map((seed) => ({
  ...seed,
  info: infos[seed.id],
  prices: seed.prices.map(([storeId, price, regularPrice, source]) => ({
    storeId,
    price,
    regularPrice,
    source: source ?? 'Prospekt',
    observedAt: DEMO_DATA_DATE,
    validUntil: regularPrice ? '2026-10-10' : undefined,
    demo: true,
  })),
  history: demoHistory(seed),
}));

// Ersetzt bzw. ergaenzt Produkte durch echte Beobachtungen aus Supabase (beim App-Start).
export const catalogProducts: Product[] = [...products];

// Die Produkte mit Preisen. `_version` ist der Preisstand (priceData im AppState): Seiten geben ihn
// mit, damit der React Compiler Listen aus diesem veränderlichen Array neu berechnet, sobald sich
// die Preise ändern (dann ist priceData ein neues Objekt).
export function productsFor(_version: unknown): readonly Product[] {
  return products;
}

// Zugriff per ID ohne Suche durch alle Produkte: wie früher erst der Katalog, dann die Produkte mit
// Preisen, bei doppelten IDs der erste Eintrag. Erneuert bei jeder Änderung über diese Datei; ändert
// jemand die Arrays direkt (Tests), baut getProduct anhand von Länge und Position neu.
type IndexEntry = { list: Product[]; at: number };
let index = new Map<string, IndexEntry>();
let indexedLengths: [number, number] = [-1, -1];

function reindex() {
  const next = new Map<string, IndexEntry>();
  for (const list of [catalogProducts, products]) {
    list.forEach((product, at) => {
      if (!next.has(product.id)) next.set(product.id, { list, at });
    });
  }
  index = next;
  indexedLengths = [products.length, catalogProducts.length];
}

export function rememberCatalogProducts(items: Product[]) {
  const merged = new Map(catalogProducts.map((product) => [product.id, product]));
  for (const product of items) {
    merged.set(product.id, product);
  }
  catalogProducts.splice(0, catalogProducts.length, ...merged.values());
  reindex();
}

export function addRealProducts(realProducts: Product[]) {
  const priced = new Map(products.filter((product) => product.prices.some((price) => price.demo))
    .map((product) => [product.id, product]));
  for (const real of realProducts) if (real.prices.length) priced.set(real.id, real);
  products.splice(0, products.length, ...priced.values());
  const observations = new Map(realProducts.map((product) => [product.id, product]));
  const remaining = catalogProducts.filter((product) => !product.prices.some((price) => price.demo) && !observations.has(product.id))
    .map((product) => product.prices.length ? { ...product, prices: [], history: [] } : product);
  catalogProducts.splice(0, catalogProducts.length, ...remaining, ...realProducts);
  reindex();
}

export function getProduct(id: string): Product | undefined {
  if (indexedLengths[0] !== products.length || indexedLengths[1] !== catalogProducts.length) reindex();
  let entry = index.get(id);
  if (entry && entry.list[entry.at]?.id !== id) {
    reindex();
    entry = index.get(id);
  }
  return entry ? entry.list[entry.at] : undefined;
}
