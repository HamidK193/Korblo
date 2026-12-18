import type { PriceWithStore } from "./comparison";
import { chainForRetailer, chains, type ChainId } from "./chains";
import type { GroceryProduct, PriceObservation } from "./data";
import { HOME_CATEGORY_ROWS } from "./homeRows";
import { retryOnTimeout } from "./retry";
import { supabase } from "./supabase";
import type { GeoPoint } from "./stores";

// Start in einer Abfrage: RPC public.start_page (Plan docs/START_RPC.md, live seit 14.12.2026).
// Die alten Abfragen (alle Preise) bleiben Rückfall, wenn die RPC scheitert.

type StartArticleRow = {
  article_id: string | null;
  product_id: string;
  name: string;
  brand_name: string | null;
  package_label: string | null;
  category: string;
  image_thumb_url: string | null;
  image_url: string | null;
  image_kind: string | null;
  price: number;
  regular_price: number | null;
  offer_type: string | null;
  requires_app: boolean | null;
  app_name: string | null;
  unit_price: number | null;
  unit: string | null;
  valid_until: string | null;
  observed_at: string;
  chain_id: string | null;
  chain_name: string | null;
};

type StartBasicRow = {
  basic_type: string;
  basic_name: string;
  reference_amount: number;
  reference_unit: string;
  thumb_url: string | null;
  image_url: string | null;
  image_kind?: string | null;
  comparable_price: number;
  price: number;
  package_label: string | null;
  converted: boolean;
  observed_at: string;
  chain_id: string | null;
  chain_name: string | null;
  chain_count: number;
  position: number;
};

type StartPageRow = {
  chains?: Array<{ chain_id: string; chain_name: string; nearest_km: number; stores: number }>;
  rows?: {
    offers?: StartArticleRow[];
    observed?: StartArticleRow[];
    basics?: StartBasicRow[];
    reduced?: StartArticleRow[];
    categories?: Array<{ category: string; title: string; items: StartArticleRow[] }>;
  };
};

export type StartItem = { product: GroceryProduct; price: PriceWithStore };

// Karte der Basics-Leiste, wie BasicsSection sie zeichnet.
export type StartBasicCard = {
  basic: { id: string; name: string; referenceAmount: number; referenceUnit: string };
  price: number;
  markets: number;
  observedAt: string;
  best: Pick<PriceObservation, "packagePrice">;
  imageUrl?: string;
  // „produce“: lose Ware, Bild füllt die Fläche; sonst KI-Bild.
  imageKind?: GroceryProduct["imageKind"];
};

export type StartPage = {
  offers: StartItem[];
  observed: StartItem[];
  reduced: StartItem[];
  categories: Array<{ categoryId: string; title: string; items: StartItem[] }>;
  basics: StartBasicCard[];
  // Nur Standardketten (Rossmann, dm, Budni … zeigt Start nicht).
  chains: Array<{ chainId: ChainId; name: string; distanceKm: number }>;
};

export type StartQuery = { center: GeoPoint; radiusKm: number; chains: string[] | null; includeApp: boolean };

// Nur die gerundete PLZ-Mitte (~1 km), nie die Position des Geräts.
export function startQueryKey(query: StartQuery) {
  return [
    query.center.lat.toFixed(2), query.center.lon.toFixed(2), query.radiusKm,
    query.chains?.slice().sort().join(",") ?? "", query.includeApp ? 1 : 0
  ].join("|");
}

export async function loadStartPage(query: StartQuery, signal?: AbortSignal): Promise<StartPage> {
  const client = supabase;
  if (!client) throw new Error("Supabase fehlt");
  const { data, error } = await retryOnTimeout(() => {
    const request = client.rpc("start_page", {
      p_lat: Math.round(query.center.lat * 100) / 100,
      p_lon: Math.round(query.center.lon * 100) / 100,
      p_radius_km: Math.max(1, Math.min(50, Math.round(query.radiusKm))),
      p_chains: query.chains?.length ? query.chains : null,
      p_include_app: query.includeApp
    });
    return signal ? request.abortSignal(signal) : request;
  }, signal);
  if (error) throw error;
  return mapStartPage((data ?? {}) as StartPageRow);
}

const standardChains = new Map(chains.map((chain) => [chain.id as string, chain]));

export function mapStartPage(row: StartPageRow): StartPage {
  const rows = row.rows ?? {};
  const items = (list: StartArticleRow[] | undefined) => (list ?? []).flatMap((item) => {
    const mapped = startItem(item);
    return mapped ? [mapped] : [];
  });
  return {
    offers: items(rows.offers),
    observed: items(rows.observed),
    reduced: items(rows.reduced),
    categories: (rows.categories ?? []).map((category) => ({
      categoryId: category.category,
      title: HOME_CATEGORY_ROWS.find((known) => known.categoryId === category.category)?.title ?? category.title,
      items: items(category.items)
    })),
    basics: (rows.basics ?? [])
      .filter((basic) => basic.thumb_url || basic.image_url)
      .sort((left, right) => left.position - right.position)
      .map((basic) => ({
        basic: { id: basic.basic_type, name: basic.basic_name, referenceAmount: Number(basic.reference_amount), referenceUnit: basic.reference_unit },
        price: Number(basic.comparable_price),
        markets: basic.chain_count,
        observedAt: basic.observed_at,
        best: { packagePrice: basic.converted ? Number(basic.price) : undefined },
        imageUrl: basic.thumb_url ?? basic.image_url ?? undefined,
        imageKind: basic.image_kind === "produce" ? "produce" as const : "ai_packshot" as const
      })),
    chains: (row.chains ?? []).flatMap((chain) => {
      const known = standardChains.get(chain.chain_id);
      return known ? [{ chainId: known.id, name: known.name, distanceKm: Number(chain.nearest_km) }] : [];
    }).sort((left, right) => left.distanceKm - right.distanceKm)
  };
}

const IMAGE_KINDS = new Set(["verified_packshot", "packshot", "ai_packshot", "produce"]);

function startItem(row: StartArticleRow): StartItem | null {
  const imageUrl = row.image_thumb_url ?? row.image_url;
  if (!row.product_id || !imageUrl || !(row.price > 0)) return null;
  const retailer = row.chain_name?.trim() || "";
  const chainId = (row.chain_id && standardChains.has(row.chain_id) ? row.chain_id as ChainId : undefined) ?? chainForRetailer(retailer);
  const regularPrice = row.regular_price !== null && row.regular_price > row.price ? Number(row.regular_price) : undefined;
  const price: PriceWithStore = {
    id: `start:${row.product_id}:${row.observed_at}`,
    retailer,
    storeLocation: "",
    articleId: row.article_id ?? undefined,
    productName: row.name,
    brandName: row.brand_name ?? undefined,
    price: Number(row.price),
    unitPrice: row.unit_price ?? undefined,
    unit: row.unit ?? undefined,
    observedAt: row.observed_at,
    source: "",
    sourceDetail: "",
    confidence: 1,
    offerType: row.offer_type === "sale" || row.offer_type === "app_discount" ? row.offer_type : "regular",
    requiresApp: Boolean(row.requires_app),
    appName: row.app_name ?? undefined,
    regularPrice,
    validUntil: row.valid_until ?? undefined,
    chainId
  };
  const product: GroceryProduct = {
    id: row.product_id,
    name: row.name,
    brand: row.brand_name ?? undefined,
    articleId: row.article_id ?? undefined,
    category: row.category,
    packageSize: row.package_label ?? "",
    symbolName: "",
    imageUrl,
    imageKind: row.image_kind && IMAGE_KINDS.has(row.image_kind) ? row.image_kind as GroceryProduct["imageKind"] : undefined,
    prices: [price]
  };
  return { product, price };
}
