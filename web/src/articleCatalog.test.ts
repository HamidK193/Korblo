import { beforeEach, describe, expect, it, vi } from "vitest";
import { packshotImageFields } from "./packshot";
import {
  catalogPackshot,
  loadCatalogCategories,
  loadCatalogPage,
  loadCatalogSubcategories,
  retryOnTimeout,
  type CatalogArticle
} from "./articleCatalog";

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

function viewLookup() {
  const query = {
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    order: vi.fn().mockReturnThis(),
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

    const page = await loadCatalogPage("Hafer", "Getränke", "", { name: "Haferbrei", articleId: "0" }, signal);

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

    const page = await loadCatalogPage("", "", "", null, signal);
    expect(prices.range).toHaveBeenNthCalledWith(2, 1_000, 1_999);
    expect(page.articles.map(row => row.hasObservedPrice)).toEqual([true, true]);
    expect(page.next).toBeNull();

    const failed = await loadCatalogPage("", "", "", null, signal);
    expect(failed.articles.map(row => row.hasObservedPrice)).toEqual([null, null]);
  });

  it("filters by subcategory only when one is chosen", async () => {
    client.rpc.mockReturnValue({ abortSignal: vi.fn().mockResolvedValue({ data: [] }) });
    const { signal } = new AbortController();

    await loadCatalogPage("", "Milch, Molkerei & Eier", "Joghurt & Quark", null, signal);
    await loadCatalogPage("", "Milch, Molkerei & Eier", "", null, signal);

    expect(client.rpc).toHaveBeenNthCalledWith(1, "catalog_page", {
      term: "",
      categories: ["Milch, Molkerei & Eier"],
      after_name: null,
      after_article: null,
      page_size: 32,
      subcategories: ["Joghurt & Quark"]
    });
    expect(client.rpc.mock.calls[1][1]).not.toHaveProperty("subcategories");
  });

  it("loads the subcategories of the chosen category in aisle order", async () => {
    const view = viewLookup();
    const rows = [{ category: "Käse", subcategory: "Schnittkäse", article_count: 4, subcategory_id: "kaese/schnittkaese", position: 0 }];
    view.abortSignal.mockResolvedValue({ data: rows, error: null });
    const { signal } = new AbortController();

    await expect(loadCatalogSubcategories("Käse", signal)).resolves.toEqual(rows);
    expect(client.from).toHaveBeenCalledWith("public_catalog_subcategories");
    expect(view.eq).toHaveBeenCalledWith("category", "Käse");
    expect(view.order).toHaveBeenNthCalledWith(1, "position");
  });

  it("hides subcategories silently while the subcategory view is missing", async () => {
    const view = viewLookup();
    view.abortSignal
      .mockResolvedValueOnce({ data: null, error: { code: "PGRST205", message: "Could not find the table 'public.public_catalog_subcategories'" } })
      .mockRejectedValueOnce(new Error("Verbindung unterbrochen"));
    const { signal } = new AbortController();

    await expect(loadCatalogSubcategories("Käse", signal)).resolves.toEqual([]);
    await expect(loadCatalogSubcategories("Käse", signal)).resolves.toEqual([]);
    await expect(loadCatalogSubcategories("", signal)).resolves.toEqual([]);
    expect(client.from).toHaveBeenCalledTimes(2);
  });

  it("orders categories by aisle position and keeps the name order without positions", async () => {
    const view = viewLookup();
    view.abortSignal
      .mockResolvedValueOnce({ data: [
        { category: "Getränke", article_count: 3, category_id: "getraenke", position: 11 },
        { category: "Käse", article_count: 2, category_id: "kaese", position: 3 },
        { category: "Obst", article_count: 1, category_id: null, position: 999 },
        { category: "Obst & Gemüse", article_count: 5, category_id: "obst-gemuese", position: 0 }
      ] })
      .mockResolvedValueOnce({ data: [
        { category: "Getränke", article_count: 3 },
        { category: "Käse", article_count: 2 },
        { category: "Obst & Gemüse", article_count: 5 }
      ] });
    const { signal } = new AbortController();

    const ordered = await loadCatalogCategories(signal);
    expect(ordered.map(row => row.category)).toEqual(["Obst & Gemüse", "Käse", "Getränke", "Obst"]);
    expect(view.order).toHaveBeenCalledWith("category");

    const legacy = await loadCatalogCategories(signal);
    expect(legacy.map(row => row.category)).toEqual(["Getränke", "Käse", "Obst & Gemüse"]);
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
    expect(catalogPackshot(approved)?.ai).toBe(false);
  });

  it("marks approved AI packshots so the page can label them as KI-Bild", () => {
    const aiImage: CatalogArticle = {
      ...article("2"),
      image_url: "https://example.supabase.co/storage/v1/object/public/packshots/ki/1.jpg",
      image_thumb_url: "https://example.supabase.co/storage/v1/object/public/packshots/ki/1-400.jpg",
      image_source_url: "https://world.openfoodfacts.org/product/1234567890123",
      image_license: "CC BY-SA 3.0",
      image_attribution: "Open Food Facts contributors",
      image_ai: true
    };
    expect(catalogPackshot(aiImage)?.ai).toBe(true);
    expect(packshotImageFields(aiImage)?.imageKind).toBe("ai_packshot");
    expect(packshotImageFields({ ...aiImage, image_ai: false })?.imageKind).toBe("packshot");
  });
});

describe("Preisfilter und Barcodes", () => {
  it("behält echte Katalogartikel ohne Preis in der Textsuche und in der gewählten Kategorie", async () => {
    const articles = [
      { ...article("priced"), name: "Waschpulver", category: "Drogerie & Haushalt", has_price: true },
      { ...article("unpriced"), name: "Vollwaschmittel", category: "Drogerie & Haushalt", has_price: false }
    ];
    client.rpc.mockReturnValue({ abortSignal: vi.fn().mockResolvedValue({ data: articles }) });
    const page = await loadCatalogPage("Waschmittel", "Drogerie & Haushalt", "", null, new AbortController().signal);
    expect(client.rpc).toHaveBeenCalledWith("catalog_page", expect.objectContaining({ categories: ["Drogerie & Haushalt"] }));
    expect(client.rpc.mock.calls[0][1]).not.toHaveProperty("only_priced");
    expect(page.articles.map(entry => [entry.article_id, entry.hasObservedPrice])).toEqual([["priced", true], ["unpriced", false]]);
  });

  it("sucht beim genauen Barcode auch mit aktivem Preisfilter im ganzen Katalog und zeigt nur die exakte GTIN", async () => {
    const rows = [
      { ...article("a"), gtin: "4001234567891", has_price: true },
      { ...article("b"), gtin: "4001234567890", has_price: false }
    ];
    client.rpc.mockReturnValue({ abortSignal: vi.fn().mockResolvedValue({ data: rows }) });
    const page = await loadCatalogPage("4001234567890", "", "", null, new AbortController().signal, 32, true);
    expect(client.rpc.mock.calls[0][1]).not.toHaveProperty("only_priced");
    expect(page.articles.map(entry => [entry.article_id, entry.hasObservedPrice])).toEqual([["b", false]]);
  });

  it("sendet only_priced an catalog_page", async () => {
    client.rpc.mockReturnValue({ abortSignal: vi.fn().mockResolvedValue({ data: [], error: null }) });
    await loadCatalogPage("milch", "", "", null, new AbortController().signal, 40, true);
    expect(client.rpc).toHaveBeenLastCalledWith("catalog_page", expect.objectContaining({ term: "milch", page_size: 40, only_priced: true }));
  });
});

describe("retryOnTimeout", () => {
  it("wiederholt nur bei Zeitüberschreitung der Datenbank", async () => {
    const timeout = { data: null, error: { code: "57014" } };
    const ok = { data: [1], error: null };
    const run = vi.fn().mockResolvedValueOnce(timeout).mockResolvedValueOnce(ok);
    await expect(retryOnTimeout(run, new AbortController().signal, { waitMs: 0 })).resolves.toBe(ok);
    expect(run).toHaveBeenCalledTimes(2);

    const other = vi.fn().mockResolvedValue({ data: null, error: { code: "42501" } });
    await retryOnTimeout(other, new AbortController().signal, { waitMs: 0 });
    expect(other).toHaveBeenCalledTimes(1);

    const always = vi.fn().mockResolvedValue(timeout);
    await expect(retryOnTimeout(always, new AbortController().signal, { waitMs: 0 })).resolves.toBe(timeout);
    expect(always).toHaveBeenCalledTimes(3);
  });
});
