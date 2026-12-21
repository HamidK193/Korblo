import { translator, type Translate } from "./locales/messages";
import { cheapestOfferPerRetailer, formatReferenceAmount, type BasicOffer, type BasicSummary } from "./basics";
import { chainForRetailer } from "./chains";
import { categories, demoProducts, type GroceryProduct, type PriceObservation } from "./data";
import { formatEuro } from "./format";
import { kiBasicImageUrl } from "./kiBasics";

// Basics als normale Produkte: Ein Produkttyp („Butter · 250 g“) wird ein Artikel mit Bild, Kategorie
// und je Kette dem günstigsten passenden Angebot als Preis, damit er aussieht wie jedes andere Produkt
// und in den Korb kann (wie in der App, mobile/src/lib/basket-prices.ts).

// Kategorie (Slug) je Produkttyp, Kopie von mobile/src/data/basic-categories.ts.
export const BASIC_CATEGORY_SLUGS: Record<string, string> = {
  milk_35: "molkerei-eier",
  milk_15: "molkerei-eier",
  butter_250: "molkerei-eier",
  margarine_500: "molkerei-eier",
  eggs_10: "molkerei-eier",
  yogurt_500: "molkerei-eier",
  quark_500: "molkerei-eier",
  cream_200: "molkerei-eier",
  cheese_slices_400: "kaese",
  cheese_block_400: "kaese",
  mozzarella_125: "kaese",
  cream_cheese_200: "kaese",
  bananas_1kg: "obst-gemuese",
  apples_1kg: "obst-gemuese",
  oranges_1kg: "obst-gemuese",
  strawberries_500: "obst-gemuese",
  grapes_500: "obst-gemuese",
  pears_1kg: "obst-gemuese",
  lemons_500: "obst-gemuese",
  tomatoes_500: "obst-gemuese",
  cucumber_each: "obst-gemuese",
  carrots_1kg: "obst-gemuese",
  potatoes_25kg: "obst-gemuese",
  onions_1kg: "obst-gemuese",
  bell_peppers_500: "obst-gemuese",
  salad_each: "obst-gemuese",
  broccoli_500: "obst-gemuese",
  pasta_500: "vorrat",
  rice_1kg: "vorrat",
  oats_500: "fruehstueck",
  lentils_500: "vorrat",
  canned_tomatoes_400: "vorrat",
  tuna_195: "vorrat",
  flour_1kg: "vorrat",
  sugar_1kg: "vorrat",
  oil_1l: "vorrat",
  water_15l: "getraenke",
  water_sparkling_15l: "getraenke",
  orange_juice_1l: "getraenke",
  apple_juice_1l: "getraenke",
  nuts_200: "suesses-snacks",
  frozen_pizza_each: "tiefkuehl",
  fries_750: "tiefkuehl",
  fish_sticks_450: "tiefkuehl",
  toast_500: "brot-backwaren",
  wholegrain_bread_500: "brot-backwaren",
  muesli_500: "fruehstueck",
  cornflakes_500: "fruehstueck",
  jam_450: "fruehstueck",
  honey_500: "fruehstueck",
  ketchup_500: "vorrat",
  mayonnaise_500: "vorrat",
  mustard_250: "vorrat",
  chicken_breast_400: "fleisch-fisch",
  minced_meat_500: "fleisch-fisch",
  salami_200: "fleisch-fisch",
  ham_200: "fleisch-fisch",
  sausages_400: "fleisch-fisch",
  toilet_paper_10: "drogerie-haushalt",
  detergent_20: "drogerie-haushalt",
  dish_soap_500: "drogerie-haushalt",
  dishwasher_tabs_40: "drogerie-haushalt",
  kitchen_towels_4: "drogerie-haushalt",
  toothpaste_75: "drogerie-haushalt",
  shower_gel_250: "drogerie-haushalt",
  shampoo_300: "drogerie-haushalt",
  wet_wipes_80: "baby",
  cat_food_400: "tier",
  dog_food_1kg: "tier",
  cat_litter_10l: "tier",
};

const seedById = new Map(demoProducts.map((product) => [product.id, product]));

// „Nur Basics“ bei „Preise vergleichen“: nur Produkttypen (alle Marken, ein Preis je Menge) statt
// einzelner Artikel. Standardprodukte mit der ID eines Typs zählen schon vor dem Laden der Angebote dazu.
export function isBasicProduct(product: Pick<GroceryProduct, "id" | "basicType">): boolean {
  return Boolean(product.basicType) || Object.hasOwn(BASIC_CATEGORY_SLUGS, product.id);
}

export function onlyBasicProducts<T extends Pick<GroceryProduct, "id" | "basicType">>(products: readonly T[]): T[] {
  return products.filter(isBasicProduct);
}
const round2 = (value: number) => Math.round(value * 100) / 100;

// „Nudeln Hartweizen · 500 g“ → „Nudeln Hartweizen“, „Bananen (je kg)“ → „Bananen“.
export function typeName(basicName: string): string {
  return basicName.split(" · ")[0].replace(/\s*\([^)]*\)\s*$/, "").trim() || basicName;
}

// Konkreter Artikel des Angebots, z. B. „Milbona Butter“. Ist der Preis auf die Referenzmenge umgerechnet,
// nennt der Name die beobachtete Packung mit ihrem eigenen Preis („Coca-Cola (2 l für 1,49 €)“), damit nie
// eine Packungsgröße neben dem Preis einer anderen Menge steht (wie mobile/src/lib/basket-prices.ts).
function offerName(offer: BasicOffer, reference: string): string {
  const name = offer.brandName && !offer.productName.toLowerCase().includes(offer.brandName.toLowerCase())
    ? `${offer.brandName} ${offer.productName}`
    : offer.productName;
  const pack = offer.packageLabel && offer.packageLabel.replace(/\s/g, "") !== reference.replace(/\s/g, "") ? offer.packageLabel : undefined;
  const converted = Math.abs(offer.comparablePrice - offer.price) >= 0.005;
  if (!converted) return pack ? `${name} (${pack})` : name;
  return `${name} (${pack ? `${pack} für` : "umgerechnet aus"} ${formatEuro(offer.price)})`;
}

// Text am Basics-Preis: „umgerechnet auf 400 g“, wenn die Packung von der Bezugsmenge abweicht, sonst die Menge.
// Nie den umgerechneten Preis bloß neben die echte Packung stellen (Regel der Zentrale, 13.12.2026).
export function basicPriceNote(reference: string, price: Pick<PriceObservation, "packagePrice"> | undefined, t: Translate = translator("de")): string {
  return price?.packagePrice !== undefined ? t("price.converted", { size: reference }) : reference;
}

export function basicProduct(
  basic: Pick<BasicSummary, "id" | "name" | "referenceAmount" | "referenceUnit">,
  offers: BasicOffer[],
  { includeAppOffers }: { includeAppOffers: boolean }
): GroceryProduct {
  const seed = seedById.get(basic.id);
  const slug = BASIC_CATEGORY_SLUGS[basic.id];
  const reference = formatReferenceAmount(basic.referenceAmount, basic.referenceUnit);
  // Vorschaubild (400 px, ~20 KB) statt des 800-px-Bilds: Karten und Blatt zeigen es höchstens ~300 px breit.
  const kiImage = kiBasicImageUrl(basic.id, { thumb: true });
  // Nur Standard-Supermarktketten; Preis je Referenzmenge des Typs (Vergleichspreis).
  const ranked = cheapestOfferPerRetailer(offers.filter((offer) => chainForRetailer(offer.retailerName)), { includeAppOffers });
  const prices: PriceObservation[] = ranked.map((offer) => ({
    id: offer.id,
    retailer: offer.retailerName,
    storeLocation: "",
    productName: offerName(offer, reference),
    price: round2(offer.comparablePrice),
    regularPrice: offer.regularPrice ? round2(offer.regularPrice * (offer.comparablePrice / offer.price)) : undefined,
    observedAt: offer.observedAt,
    source: "Basics",
    sourceDetail: "",
    confidence: 1,
    offerType: offer.requiresApp ? "app_discount" : offer.regularPrice ? "sale" : "regular",
    requiresApp: offer.requiresApp,
    appName: offer.appName ?? undefined,
    validUntil: offer.validUntil ?? undefined,
    packagePrice: Math.abs(offer.comparablePrice - offer.price) >= 0.005 ? offer.price : undefined
  }));
  return {
    id: basic.id,
    name: typeName(basic.name),
    category: categories.find((category) => category.slug === slug)?.id ?? seed?.category ?? "Sonstiges",
    packageSize: reference,
    symbolName: seed?.symbolName ?? "cart",
    imageUrl: kiImage ?? seed?.imageUrl,
    imageKind: kiImage ? "ai_packshot" : seed?.imageKind,
    basicType: true,
    prices
  };
}
