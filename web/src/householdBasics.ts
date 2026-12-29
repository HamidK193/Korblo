import { MAX_CATALOG_SEARCH_LENGTH } from "./articleCatalog";
import { BASIC_CATEGORY_SLUGS } from "./basicProducts";
import { formatReferenceAmount } from "./basics";
import { demoProducts, type GroceryProduct } from "./data";
import { kiBasicImageUrl } from "./kiBasics";
import { browserBasicId } from "./listIds";
import { supabase } from "./supabase";

const householdBasics = new Map(
  demoProducts.filter((product) => BASIC_CATEGORY_SLUGS[product.id] === "drogerie-haushalt")
    .map((product) => [product.id, product])
);

export function browserBasicProduct(typeId: string, name?: string, reference?: string): GroceryProduct | undefined {
  const product = householdBasics.get(typeId);
  if (!product) return undefined;
  const imageUrl = kiBasicImageUrl(typeId, { thumb: true });
  return {
    id: browserBasicId(typeId),
    sourceProductId: typeId,
    name: name ?? product.name,
    category: product.category,
    packageSize: reference ?? product.packageSize,
    symbolName: product.symbolName,
    basicType: true,
    imageUrl,
    imageKind: imageUrl ? "ai_packshot" : undefined,
    prices: []
  };
}

export async function loadHouseholdBasic(term: string, category: string, signal: AbortSignal) {
  const client = supabase;
  if (!client || !term || term.length > MAX_CATALOG_SEARCH_LENGTH || /^\d+$/.test(term)) return undefined;
  try {
    const { data, error } = await client.rpc("catalog_household_items", { term }).abortSignal(signal);
    const match = Array.isArray(data) && data.length === 1 ? data[0] : undefined;
    const typeId = typeof match?.basic_type === "string" ? match.basic_type : "";
    const seed = householdBasics.get(typeId);
    if (error || !seed || match.category !== seed.category || (category && category !== seed.category)) return undefined;

    const [product, type] = await Promise.all([
      client.from("products").select("name,category").eq("id", typeId).abortSignal(signal).maybeSingle(),
      client.from("product_types").select("reference_amount,reference_unit").eq("id", typeId).abortSignal(signal).maybeSingle()
    ]);
    const amount = Number(type.data?.reference_amount);
    const unit = type.data?.reference_unit?.trim();
    if (product.error || type.error || product.data?.category !== seed.category || !product.data.name?.trim()
      || !Number.isFinite(amount) || amount <= 0 || !unit) return undefined;
    return browserBasicProduct(typeId, product.data.name, formatReferenceAmount(amount, unit));
  } catch {
    // Bis zur Datenmigration oder bei Verbindungsfehlern bleibt die normale Leersuche verfügbar.
    return undefined;
  }
}
