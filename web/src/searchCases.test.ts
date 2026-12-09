import { describe, expect, it } from "vitest";
import fixture from "../../data/fixtures/search-cases.json";
import {
  filterProductsForComparison,
  getBestRetailerPrices,
  getCheapest,
  nearestStoreForPrice,
  type StoreScope
} from "./comparison";
import type { BrandType, GroceryProduct, PriceObservation } from "./data";
import { allMarkets, inMyMarkets } from "./myMarkets";
import { effectiveSortMode, sortProducts, type SortMode } from "./productSort";
import { isBioProduct, isPrivateLabel, withRecentPrices } from "./searchFilters";
import type { StoreInfo } from "./stores";

// Gemeinsame Fälle aller drei Apps (docs/SUCHE.md, „Filter, Sortierung und Umkreis“), gerechnet wie die Liste bei
// „Preise vergleichen“ in main.tsx: Meine Märkte → Alter → Umkreis je Händler (getBestRetailerPrices) → gezeigter
// (günstigster) Preis → Filter → Sortierung. Artikel ohne gezeigten Preis blendet die Seite aus („Auch Artikel
// ohne Preis“ ist aus); die Fälle nennen nur Artikel mit Preis.

type Offer = { retailer: string; price: number; observedAt: string };
type Item = { id: string; name: string; brand: string; brandType: BrandType; labels: string[]; offers: Offer[] };
type Case = {
  name: string;
  filters: { bio?: boolean; privateLabel?: boolean; maxAgeDays?: number };
  sort: string | null;
  nearbyStores: { retailer: string; distanceKm: number }[] | null;
  items: Item[];
  expected: string[];
  expectedShownPrice?: Record<string, number>;
};

const cases = fixture.cases as Case[];
// Heute in deutscher Zeit, mittags.
const now = new Date(`${fixture.today}T12:00:00+01:00`);

const SORTS: Record<string, SortMode> = {
  price: "price",
  unit_price: "unit_price",
  discount: "discount",
  newest: "newest",
  distance: "distance"
};
const FILTERS = new Set(["bio", "privateLabel", "maxAgeDays"]);

function product(item: Item): GroceryProduct {
  return {
    id: item.id,
    name: item.name,
    brand: item.brand,
    brandType: item.brandType,
    labels: item.labels,
    category: "Sonstiges",
    packageSize: "",
    symbolName: "cart",
    prices: item.offers.map((offer, index): PriceObservation => ({
      id: `${item.id}-${index}`,
      retailer: offer.retailer,
      storeLocation: "",
      price: offer.price,
      observedAt: offer.observedAt,
      source: "Test",
      sourceDetail: "Test",
      confidence: 1
    }))
  };
}

function stores(nearby: Case["nearbyStores"]): StoreScope {
  return nearby?.map((store, index): StoreInfo => ({
    id: `filiale-${index}`,
    retailer: store.retailer,
    name: store.retailer,
    address: "",
    openingHours: "",
    lat: 0,
    lon: 0,
    distanceKm: store.distanceKm
  })) ?? null;
}

function run(testCase: Case) {
  const unknownFilters = Object.keys(testCase.filters).filter((key) => !FILTERS.has(key));
  if (unknownFilters.length) throw new Error(`Unbekannte Filter im Fall: ${unknownFilters.join(", ")}`);
  if (testCase.sort !== null && !SORTS[testCase.sort]) throw new Error(`Unbekannte Sortierung: ${testCase.sort}`);

  const scope = stores(testCase.nearbyStores);
  const { bio, privateLabel, maxAgeDays } = testCase.filters;
  const products = filterProductsForComparison(testCase.items.map(product), { includeAppDiscounts: false, includePersonalizedDiscounts: false }, now)
    .map((item) => inMyMarkets(item, allMarkets()));
  const shownPrice = (item: GroceryProduct) =>
    getCheapest(getBestRetailerPrices(maxAgeDays === undefined ? item : withRecentPrices(item, maxAgeDays, now), scope, now));
  const visible = products.filter((item) => shownPrice(item)
    && (!bio || isBioProduct(item))
    && (!privateLabel || isPrivateLabel(item)));
  const mode = effectiveSortMode(testCase.sort === null ? "recommended" : SORTS[testCase.sort], Boolean(scope?.length));
  const sorted = sortProducts(visible, mode, shownPrice, {
    now,
    distanceOf: (item) => {
      const price = shownPrice(item);
      return price && scope ? nearestStoreForPrice(price, scope)?.distanceKm : undefined;
    }
  });
  return { sorted, shownPrice };
}

describe("gemeinsame Suchfälle (data/fixtures/search-cases.json)", () => {
  it("enthält Fälle für alle Regeln", () => {
    expect(cases.length).toBeGreaterThanOrEqual(5);
  });

  for (const testCase of cases) {
    it(testCase.name, () => {
      const { sorted, shownPrice } = run(testCase);
      expect(sorted.map((item) => item.id)).toEqual(testCase.expected);
      for (const [id, expectedPrice] of Object.entries(testCase.expectedShownPrice ?? {})) {
        const item = sorted.find((entry) => entry.id === id);
        expect(item, id).toBeDefined();
        expect(shownPrice(item!)?.price, id).toBe(expectedPrice);
      }
    });
  }
});
