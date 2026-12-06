import { beforeEach, describe, expect, it, vi } from "vitest";
import { catalogPackshot, loadCatalogPage, type CatalogArticle } from "./articleCatalog";

const client = vi.hoisted(() => ({ from: vi.fn(), rpc: vi.fn() }));
vi.mock("./supabase", () => ({ supabase: client }));

function article(id: string): CatalogArticle {
  return {
    article_id: id,
    name: "Haferdrink",
    category: "Getränke",
    brand_name: "Beispiel",
    package_size: "1 l",
    image_url: null,
    image_thumb_url: null,
    image_source_url: null,
    image_license: null,
    image_attribution: null,
    hasObservedPrice: null
  };
}

function priceLookup() {
  const query = {
    select: vi.fn().mockReturnThis(),
    in: vi.fn().mockReturnThis(),
    order: vi.fn().mockReturnThis(),
    range: vi.fn().mockReturnThis(),
    abortSignal: vi.fn()
  };
  client.from.mockReturnValue(query);
  return query;
}

beforeEach(() => {
  client.rpc.mockReset();
  client.from.mockReset();
});

describe("article catalog", () => {
  it("uses the last shown article and name as the cursor for another page", async () => {
    const rows = Array.from({ length: 33 }, (_, index) => article(String(index + 1)));
    const request = { abortSignal: vi.fn().mockResolvedValue({ data: rows }) };
    client.rpc.mockReturnValue(request);
    const prices = priceLookup();
    prices.abortSignal.mockResolvedValue({ data: [{ article_id: "1" }] });
    const { signal } = new AbortController();

    const page = await loadCatalogPage("Hafer", "Getränke", { name: "Haferbrei", articleId: "0" }, signal);

    expect(client.rpc).toHaveBeenCalledWith("catalog_page", {
      term: "Hafer",
      categories: ["Getränke"],
      after_name: "Haferbrei",
      after_article: "0",
      page_size: 32
    });
    expect(request.abortSignal).toHaveBeenCalledWith(signal);
    expect(prices.in).toHaveBeenCalledWith("article_id", rows.slice(0, 32).map(row => row.article_id));
    expect(page.articles).toHaveLength(32);
    expect(page.articles.slice(0, 2).map(row => row.hasObservedPrice)).toEqual([true, false]);
    expect(page.next).toEqual({ name: "Haferdrink", articleId: "32" });
  });

  it("checks prices beyond the first REST page and preserves an unknown status on failure", async () => {
    client.rpc.mockReturnValue({
      abortSignal: vi.fn().mockResolvedValue({ data: [article("1"), article("2")] })
    });
    const prices = priceLookup();
    prices.abortSignal
      .mockResolvedValueOnce({ data: Array.from({ length: 1_000 }, () => ({ article_id: "1" })) })
      .mockResolvedValueOnce({ data: [{ article_id: "2" }] })
      .mockResolvedValueOnce({ error: { message: "Verbindung unterbrochen" } });
    const { signal } = new AbortController();

    const page = await loadCatalogPage("", "", null, signal);
    expect(prices.range).toHaveBeenNthCalledWith(2, 1_000, 1_999);
    expect(page.articles.map(row => row.hasObservedPrice)).toEqual([true, true]);
    expect(page.next).toBeNull();

    const failed = await loadCatalogPage("", "", null, signal);
    expect(failed.articles.map(row => row.hasObservedPrice)).toEqual([null, null]);
  });

  it("uses an attributed packshot and falls back when photo metadata is incomplete", () => {
    const approved: CatalogArticle = {
      ...article("1"),
      image_url: "https://images.openfoodfacts.org/full.jpg",
      image_thumb_url: "https://images.openfoodfacts.org/thumb.jpg",
      image_source_url: "https://de.openfoodfacts.org/produkt/1234567890123",
      image_license: "CC BY-SA 3.0",
      image_attribution: "Open Food Facts"
    };

    expect(catalogPackshot(approved)).toMatchObject({
      thumb: approved.image_thumb_url,
      licenseUrl: "https://creativecommons.org/licenses/by-sa/3.0/"
    });
    expect(catalogPackshot({ ...approved, image_attribution: "  " })).toBeNull();
    expect(catalogPackshot({ ...approved, image_source_url: "javascript:alert(1)" })).toBeNull();
    expect(catalogPackshot({ ...approved, image_thumb_url: null })?.thumb).toBe(approved.image_url);
  });
});
