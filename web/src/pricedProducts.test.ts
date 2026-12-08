import { describe, expect, it, vi } from "vitest";
import { withPricedProducts, type ProductRow } from "./supabase";

const row = (id: string): ProductRow => ({ id, name: id, category: "Molkerei", package_size: "1 l" }) as ProductRow;

describe("withPricedProducts", () => {
  it("lädt Produkte mit Preis nach, die nicht auf der ersten Seite stehen", async () => {
    const fetchByIds = vi.fn(async (ids: string[]) => ids.map(row));
    const result = await withPricedProducts([row("apples_1kg")], [{ product_id: "milk_15" }, { product_id: "apples_1kg" }, { product_id: "milk_15" }], fetchByIds);
    expect(result.map((product) => product.id)).toEqual(["apples_1kg", "milk_15"]);
    expect(fetchByIds).toHaveBeenCalledWith(["milk_15"]);
  });

  it("fragt in Blöcken von 150 Ids und fragt nichts, wenn alles da ist", async () => {
    const fetchByIds = vi.fn(async (ids: string[]) => ids.map(row));
    const prices = Array.from({ length: 320 }, (_, index) => ({ product_id: `p${index}` }));
    expect(await withPricedProducts([], prices, fetchByIds)).toHaveLength(320);
    expect(fetchByIds).toHaveBeenCalledTimes(3);
    const none = vi.fn(async () => []);
    await withPricedProducts([row("a")], [{ product_id: "a" }], none);
    expect(none).not.toHaveBeenCalled();
  });
});
