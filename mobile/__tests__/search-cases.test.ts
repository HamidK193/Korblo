import type { Product } from '@/data/products';
import { chains, marketForRetailer, nearbyMarketKeys, type StoreId } from '@/data/stores';
import { catalogProduct, type CatalogRow } from '@/lib/catalog';
import { observationFromRow, type PriceRow } from '@/lib/prices';
import { cheapestPrice } from '@/lib/pricing';
import {
  DEFAULT_SEARCH_FILTERS, MAX_AGE_DAYS, searchSorts, type DistanceBranch, type SearchFilters, type SearchSort,
} from '@/lib/search-filters';
import { searchResults } from '@/lib/search-results';

// Gemeinsame Fälle aus data/fixtures/search-cases.json (docs/SUCHE.md, „Filter, Sortierung und Umkreis“),
// gleich geprüft im Web und in der iPhone-App. Jest liest die Datei im Repository (Metro bündelt nur mobile/).
type Offer = { retailer: string; price: number; observedAt: string };
type Item = { id: string; name: string; brand: string; brandType: string; labels: string[]; offers: Offer[] };
type SearchCase = {
  name: string;
  filters: { bio?: boolean; privateLabel?: boolean; maxAgeDays?: number };
  sort: string | null;
  nearbyStores: { retailer: string; distanceKm: number }[] | null;
  items: Item[];
  expected: string[];
  expectedShownPrice?: Record<string, number>;
};
const fixture: { today: string; cases: SearchCase[] } = require('../../data/fixtures/search-cases.json');

// Neutrale Sortiernamen der Fälle → Sortierung der App.
const SORTS: Record<string, SearchSort> = {
  price: 'preis', unitPrice: 'grundpreis', discount: 'rabatt', newest: 'neueste', distance: 'entfernung',
};

// Artikel wie aus Supabase geladen: Katalogzeile (Name, Marke, Markenart, Siegel) über catalogProduct,
// Preise über observationFromRow (Händlername → Kette und Händler, Datum als Kalendertag in deutscher Zeit).
function product(item: Item, index: number): Product {
  const row: CatalogRow = {
    article_id: item.id, product_id: item.id, gtin: String(4000000000000 + index), name: item.name, brand_name: item.brand,
    brand_type: item.brandType, category: 'Molkerei', package_size: '500 g', image_url: null, image_thumb_url: null,
    image_source_url: null, image_license: null, image_attribution: null, source_url: null, labels_tags: item.labels,
  };
  const prices = item.offers.flatMap((offer, offerIndex) => {
    const priceRow: PriceRow = {
      id: `${item.id}-${offerIndex}`, product_id: item.id, comparison_key: null, article_id: item.id, article_name: item.name,
      brand_name: item.brand, brand_type: item.brandType, package: null, retailer_name: offer.retailer, price: offer.price,
      regular_price: null, observed_at: offer.observedAt, valid_until: null, offer_type: 'regular', source: 'TEST',
      source_url: null, location_label: null,
    };
    return observationFromRow(priceRow) ?? [];
  });
  return { ...catalogProduct(row), prices };
}

function filtersOf(entry: SearchCase): SearchFilters {
  if (entry.filters.maxAgeDays !== undefined && entry.filters.maxAgeDays !== MAX_AGE_DAYS) {
    throw new Error(`Nur „Höchstens ${MAX_AGE_DAYS} Tage alt“ gibt es als Filter, nicht ${entry.filters.maxAgeDays} Tage.`);
  }
  if (entry.sort !== null && !SORTS[entry.sort]) throw new Error(`Unbekannte Sortierung ${entry.sort}`);
  return {
    ...DEFAULT_SEARCH_FILTERS,
    sort: entry.sort === null ? 'empfohlen' : SORTS[entry.sort],
    onlyBio: entry.filters.bio ?? false,
    onlyPrivateLabel: entry.filters.privateLabel ?? false,
    onlyRecent: entry.filters.maxAgeDays !== undefined,
  };
}

describe('data/fixtures/search-cases.json', () => {
  test.each(fixture.cases.map((entry) => [entry.name, entry] as const))('%s', (_name, entry) => {
    // Filialen mit Entfernung (osm.ts Branch) und Märkte im Umkreis (app-state: nearbyMarketKeys(branches)).
    const branches: DistanceBranch[] = (entry.nearbyStores ?? []).flatMap(({ retailer, distanceKm }) => {
      const market = marketForRetailer(retailer);
      return market ? [{ ...market, distanceKm }] : [];
    });
    const nearby = entry.nearbyStores ? nearbyMarketKeys(branches) : null;
    // Aktive Märkte: ohne Standort alle Standardketten, sonst die Ketten im Umkreis (setLocation).
    const storeIds: StoreId[] = chains.map((chain) => chain.id).filter((id) => !nearby || nearby.has(id));
    const filters = filtersOf(entry);
    if (filters.sort === 'entfernung') {
      // „Entfernung“ gibt es nur mit Standort; ohne gilt „Empfohlen“.
      expect(searchSorts(branches.length > 0).some((option) => option.key === 'entfernung')).toBe(entry.nearbyStores !== null);
    }

    const results = searchResults(entry.items.map(product), filters, { storeIds, nearby, branches, today: fixture.today });
    const ids = results.map((item) => item.id);

    // Zuerst die Artikel mit gezeigtem Preis in der erwarteten Reihenfolge.
    expect(ids.slice(0, entry.expected.length)).toEqual(entry.expected);
    // Dahinter nur Artikel ohne Preis im Umkreis: gar kein Preis oder (Android-Rückfall in sortedPrices)
    // nur Preise von Märkten außerhalb des Umkreises.
    for (const rest of results.slice(entry.expected.length)) {
      const shown = cheapestPrice(rest, storeIds);
      expect(shown === undefined || !storeIds.includes(shown.storeId)).toBe(true);
    }
    for (const [id, price] of Object.entries(entry.expectedShownPrice ?? {})) {
      expect(cheapestPrice(results.find((item) => item.id === id)!, storeIds).price).toBe(price);
    }
  });
});
