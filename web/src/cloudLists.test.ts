import { describe, expect, it, vi } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import {
  articleProduct,
  copyListForShopping,
  familyErrorText,
  isPlusRequiredError,
  PLUS_REQUIRED_TEXT,
  groupIsFull,
  groupListsFull,
  groupsOf,
  isMissingFunctionError,
  isReadOnlyList,
  memberLimitText,
  parseHouseholdLimits,
  isRelevantListChange,
  normalizeInviteCode,
  openAccountLists,
  personalDisplayName,
  supabaseListService,
  type ListService,
  type Overview
} from "./cloudLists";

const ARTICLE = "3f2b6c1e-8a4d-4c2b-9e7f-1a2b3c4d5e6f";

function fakeService(overview: Overview, ensure: () => Promise<string>): ListService & { created: string[] } {
  const created: string[] = [];
  return {
    created,
    ensurePersonalHousehold: vi.fn(ensure),
    loadOverview: vi.fn(async () => structuredClone(overview)),
    createList: vi.fn(async (householdId, name, emoji) => {
      created.push(householdId);
      return { id: "new-list", householdId, name, emoji };
    }),
    loadItems: vi.fn(async () => []),
    pushChanges: vi.fn(async () => undefined),
    subscribe: vi.fn(() => () => undefined),
    subscribeLists: vi.fn(() => () => undefined),
    previewInvite: vi.fn(async () => undefined),
    joinGroup: vi.fn(async () => "g1"),
    createGroup: vi.fn(async () => "g-new"),
    createInvite: vi.fn(async () => "ABCD2345"),
    moveList: vi.fn(async () => undefined),
    renameList: vi.fn(async () => undefined),
    deleteList: vi.fn(async () => undefined),
    inviteByEmail: vi.fn(async () => "ABCD2345"),
    loadMyInvites: vi.fn(async () => []),
    declineInvite: vi.fn(async () => undefined),
    loadGroupInvites: vi.fn(async () => []),
    revokeInvite: vi.fn(async () => undefined),
    loadListCounts: vi.fn(async () => ({})),
    leaveGroup: vi.fn(async () => undefined),
    loadListProducts: vi.fn(async () => []),
    loadHouseholdLimits: vi.fn(async () => null)
  };
}

const groupOverview: Overview = {
  households: [
    { id: "p1", name: "Meine Listen", kind: "privat", emoji: "" },
    { id: "g1", name: "Familie Test", kind: "familie", emoji: "🏠" }
  ],
  members: [],
  lists: [{ id: "gl1", householdId: "g1", name: "Wochenende", emoji: "🧺" }]
};

describe("Für Einkauf kopieren", () => {
  it("kopiert alle Mengen in einen neuen persönlichen Korb und setzt die Haken zurück", async () => {
    const service = fakeService(groupOverview, async () => "p1");
    const source = groupOverview.lists[0];
    const currentItems = [{ productId: "eggs_10", quantity: 2, checked: true }, { productId: "milk_15", quantity: 3, checked: false }];
    const result = await copyListForShopping(service, {
      personalId: "p1", source, currentItems, existingNames: ["Wochenende (Einkauf)"]
    });
    expect(result.list).toMatchObject({ name: "Wochenende (Einkauf 2)", householdId: "p1" });
    expect(result.items).toEqual([
      { productId: "eggs_10", quantity: 2, checked: false },
      { productId: "milk_15", quantity: 3, checked: false }
    ]);
    expect(service.loadItems).not.toHaveBeenCalled();
    expect(service.pushChanges).toHaveBeenCalledExactlyOnceWith("new-list", result.items, []);
    expect(currentItems[0].checked).toBe(true);
  });

  it("entfernt bei einem Schreibfehler nur die neu angelegte Kopie", async () => {
    const service = fakeService(groupOverview, async () => "p1");
    vi.mocked(service.pushChanges).mockRejectedValueOnce(new Error("offline"));
    await expect(copyListForShopping(service, {
      personalId: "p1", source: groupOverview.lists[0], existingNames: []
    })).rejects.toThrow("offline");
    expect(service.loadItems).toHaveBeenCalledWith("gl1");
    expect(service.deleteList).toHaveBeenCalledExactlyOnceWith("new-list");
  });
});

describe("account lists after sign-in", () => {
  it("creates the default list in the personal household when it has none", async () => {
    const service = fakeService(groupOverview, async () => "p1");
    const result = await openAccountLists(service, { displayName: "anna" });
    expect(service.ensurePersonalHousehold).toHaveBeenCalledWith("anna");
    expect(service.created).toEqual(["p1"]);
    expect(result.personalUnavailable).toBe(false);
    expect(result.activeListId).toBe("new-list");
    expect(groupsOf(result.overview, result.personalId).map((group) => group.id)).toEqual(["g1"]);
  });

  it("opens the list used last in this browser when it still exists", async () => {
    const overview = { ...groupOverview, lists: [...groupOverview.lists, { id: "pl1", householdId: "p1", name: "Wocheneinkauf", emoji: "🛒" }] };
    const service = fakeService(overview, async () => "p1");
    expect((await openAccountLists(service, { displayName: "anna", preferredListId: "gl1" })).activeListId).toBe("gl1");
    expect((await openAccountLists(service, { displayName: "anna", preferredListId: "gone" })).activeListId).toBe("pl1");
    expect(service.created).toEqual([]);
  });

  it("falls back to the local basket when the server does not know personal lists yet", async () => {
    const missing = { code: "PGRST202", message: "Could not find the function public.ensure_personal_household(p_display_name) in the schema cache" };
    const service = fakeService(groupOverview, async () => Promise.reject(missing));
    const result = await openAccountLists(service, { displayName: "anna" });
    expect(result).toMatchObject({ personalId: null, personalUnavailable: true, activeListId: null });
    expect(service.created).toEqual([]);
    // Gruppen bleiben erreichbar.
    expect(groupsOf(result.overview, null).map((group) => group.id)).toEqual(["g1"]);
  });

  it("never opens a list of a personal household that is not the own one", async () => {
    const overview: Overview = {
      ...groupOverview,
      households: [...groupOverview.households, { id: "p-other", name: "Meine Listen", kind: "privat", emoji: "🧺" }],
      lists: [...groupOverview.lists, { id: "foreign", householdId: "p-other", name: "Wocheneinkauf", emoji: "🛒" }]
    };
    const missing = { code: "PGRST202", message: "Could not find the function" };
    const service = fakeService(overview, async () => Promise.reject(missing));
    expect((await openAccountLists(service, { displayName: "anna", preferredListId: "foreign" })).activeListId).toBeNull();
    expect((await openAccountLists(service, { displayName: "anna", preferredListId: "gl1" })).activeListId).toBe("gl1");
  });

  it("passes other errors on", async () => {
    const service = fakeService(groupOverview, async () => Promise.reject(new Error("Failed to fetch")));
    await expect(openAccountLists(service, { displayName: "anna" })).rejects.toThrow("Failed to fetch");
  });

  it("calls the RPC from the contract through the Supabase client", async () => {
    const rpc = vi.fn(async () => ({ data: null, error: { code: "42883", message: "function public.ensure_personal_household(text) does not exist" } }));
    const service = supabaseListService({ rpc } as unknown as SupabaseClient);
    const error = await service.ensurePersonalHousehold("anna").catch((caught: unknown) => caught);
    expect(rpc).toHaveBeenCalledWith("ensure_personal_household", { p_display_name: "anna" });
    expect(isMissingFunctionError(error)).toBe(true);
  });
});

describe("loading list items the website does not know", () => {
  it("fetches catalog articles and product types by id", async () => {
    const queried: Array<{ table: string; ids: string[] }> = [];
    const rowsFor: Record<string, unknown[]> = {
      public_catalog_articles: [{
        article_id: ARTICLE, name: "Bio Vollmilch", brand_name: "Hof", category: "Milch", package_size: "1 l",
        image_url: null, image_thumb_url: null, image_source_url: null, image_license: null, image_attribution: null
      }],
      products: [{ id: "milk_15", name: "Milch 1,5 %", category: "Milch, Molkerei & Eier", package_size: "1 l" }]
    };
    const from = (table: string) => ({
      select: () => ({
        in: async (_column: string, ids: string[]) => {
          queried.push({ table, ids });
          return { data: rowsFor[table], error: null };
        }
      })
    });
    const service = supabaseListService({ from } as unknown as SupabaseClient);
    const loaded = await service.loadListProducts([ARTICLE, "milk_15", "milk_15__k3x9a", ARTICLE]);
    expect(queried).toEqual([{ table: "public_catalog_articles", ids: [ARTICLE] }, { table: "products", ids: ["milk_15"] }]);
    expect(loaded.map((product) => product.id)).toEqual([`article:${ARTICLE}`, "milk_15"]);
    expect(loaded.every((product) => product.prices.length === 0)).toBe(true);
  });
});

describe("list helpers", () => {
  it("recognises a missing server function", () => {
    expect(isMissingFunctionError({ code: "PGRST202" })).toBe(true);
    expect(isMissingFunctionError({ code: "42883" })).toBe(true);
    expect(isMissingFunctionError({ message: "function public.ensure_personal_household(text) does not exist" })).toBe(true);
    expect(isMissingFunctionError({ code: "42501", message: "permission denied" })).toBe(false);
    expect(isMissingFunctionError(null)).toBe(false);
  });

  it("ignores deleted lists it does not know (no access check on DELETE events)", () => {
    expect(isRelevantListChange({ event: "DELETE", listId: "gl1" }, groupOverview)).toBe(true);
    expect(isRelevantListChange({ event: "DELETE", listId: "someone-else" }, groupOverview)).toBe(false);
    expect(isRelevantListChange({ event: "UPDATE", listId: "gl1" }, groupOverview)).toBe(true);
    expect(isRelevantListChange({ event: "INSERT", listId: "new" }, null)).toBe(true);
  });

  it("explains group errors in plain words", () => {
    expect(familyErrorText(new Error("invalid or expired code"))).toBe("Der Code ist ungültig oder abgelaufen.");
    expect(familyErrorText(new Error("household full"))).toBe("Diese Gruppe hat schon 6 Mitglieder.");
    expect(familyErrorText({ message: "plus_required" })).toBe(PLUS_REQUIRED_TEXT);
    expect(isPlusRequiredError({ message: "plus_required" })).toBe(true);
    expect(isPlusRequiredError(new Error("household full"))).toBe(false);
    expect(familyErrorText(new Error("too many groups"))).toBe("Mit Plus kannst du in bis zu 3 Gruppen sein.");
    expect(familyErrorText(new TypeError("Failed to fetch"))).toBe("Keine Verbindung. Versuch es gleich noch einmal.");
    expect(familyErrorText("boom")).toBe("Das hat nicht geklappt. Versuch es gleich noch einmal.");
  });

  it("normalises invite codes and display names", () => {
    expect(normalizeInviteCode(" ab-12 cd34x ")).toBe("AB12CD34");
    expect(personalDisplayName("anna.berg@example.org")).toBe("anna.berg");
    expect(personalDisplayName(null)).toBe("Ich");
  });

  it("builds a price-less product for an article from the app", () => {
    const productFromApp = articleProduct({
      article_id: ARTICLE,
      name: "Bio Vollmilch",
      brand_name: null,
      category: null,
      package_size: "1 l",
      image_url: null,
      image_thumb_url: null,
      image_source_url: null,
      image_license: null,
      image_attribution: null
    });
    expect(productFromApp).toMatchObject({ id: `article:${ARTICLE}`, articleId: ARTICLE, name: "Bio Vollmilch", category: "Sonstiges", prices: [] });
    expect(productFromApp.imageUrl).toBeUndefined();
  });
});

describe("Plus limits of groups", () => {
  const rows = [
    { household_id: "g1", plus: false, members: 2, member_limit: 2, lists: 2, list_limit: 1, live_list_id: "gl1" },
    { household_id: "g2", plus: true, members: 3, member_limit: 6, lists: 4, list_limit: null, live_list_id: null },
    { household_id: 7 }
  ];

  it("reads my_household_limits rows", () => {
    const limits = parseHouseholdLimits(rows);
    expect(Object.keys(limits)).toEqual(["g1", "g2"]);
    expect(limits.g1).toEqual({ householdId: "g1", plus: false, members: 2, memberLimit: 2, lists: 2, listLimit: 1, liveListId: "gl1" });
    expect(limits.g2.listLimit).toBeNull();
    expect(parseHouseholdLimits(null)).toEqual({});
  });

  it("describes members, full groups and read-only lists", () => {
    const limits = parseHouseholdLimits(rows);
    expect(memberLimitText(limits.g1)).toBe("2 von 2 Personen · bis 6 mit Plus");
    expect(memberLimitText(limits.g2)).toBe("3 von 6 Personen");
    expect(groupIsFull(limits.g1)).toBe(true);
    expect(groupIsFull(limits.g2)).toBe(false);
    expect(groupListsFull(limits.g1)).toBe(true);
    expect(groupListsFull(limits.g2)).toBe(false);
    expect(groupListsFull(undefined)).toBe(false);
    expect(isReadOnlyList({ id: "gl1", householdId: "g1" }, limits)).toBe(false);
    expect(isReadOnlyList({ id: "gl2", householdId: "g1" }, limits)).toBe(true);
    expect(isReadOnlyList({ id: "x", householdId: "g2" }, limits)).toBe(false);
    expect(isReadOnlyList({ id: "x", householdId: "p1" }, limits)).toBe(false);
    expect(isReadOnlyList({ id: "gl2", householdId: "g1" }, null)).toBe(false);
  });

  it("treats a missing my_household_limits function as unknown limits", async () => {
    const rpc = vi.fn(async () => ({ data: null, error: { code: "PGRST202", message: "Could not find the function public.my_household_limits" } }));
    const service = supabaseListService({ rpc } as unknown as SupabaseClient);
    await expect(service.loadHouseholdLimits()).resolves.toBeNull();
    expect(rpc).toHaveBeenCalledWith("my_household_limits");
  });
});

describe("createList", () => {
  const groupId = "00000000-0000-4000-8000-000000000001";
  const listId = "00000000-0000-4000-8000-000000000002";
  const list = { id: listId, householdId: groupId, name: "Testkorb", emoji: "🛒" };
  const row = { id: list.id, household_id: list.householdId, name: list.name, emoji: list.emoji };

  function fixture(failFirstLookup: boolean) {
    const saved = new Map<string, typeof row>();
    const insertIds: string[] = [];
    let lookups = 0;
    const fetcher = vi.fn<typeof fetch>(async (input, init) => {
      const url = new URL(String(input));
      expect(url.pathname).toBe("/rest/v1/shared_lists");
      if (init?.method === "POST") {
        const body = JSON.parse(String(init.body)) as typeof row;
        insertIds.push(body.id);
        if (saved.has(body.id)) return Response.json({ code: "23505", message: "duplicate key" }, { status: 409 });
        saved.set(body.id, body);
        throw new TypeError("fetch failed");
      }

      expect(init?.method).toBe("GET");
      expect(url.searchParams.get("id")).toBe(`eq.${listId}`);
      expect(url.searchParams.get("household_id")).toBe(`eq.${groupId}`);
      lookups += 1;
      if (failFirstLookup && lookups === 1) return Response.json({ message: "lookup unavailable" }, { status: 400 });
      return Response.json(saved.has(listId) ? [saved.get(listId)] : []);
    });
    const client = createClient("https://fixture.supabase.co", "local-fixture", {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      global: { fetch: fetcher }
    });
    return { service: supabaseListService(client), saved, insertIds };
  }

  it("findet den bestätigten Gruppenkorb nach verlorener POST-Antwort", async () => {
    const { service, saved, insertIds } = fixture(false);
    await expect(service.createList(groupId, list.name, list.emoji, listId)).resolves.toEqual(list);
    expect(insertIds).toEqual([listId]);
    expect([...saved.values()]).toEqual([row]);
  });

  it("öffnet bei Wiederholung dieselbe Liste, wenn auch die erste Statusabfrage fehlschlägt", async () => {
    const { service, saved, insertIds } = fixture(true);
    await expect(service.createList(groupId, list.name, list.emoji, listId)).rejects.toMatchObject({
      message: expect.stringContaining("fetch failed")
    });
    await expect(service.createList(groupId, "Anderer Entwurf", list.emoji, listId)).resolves.toEqual(list);
    expect(insertIds).toEqual([listId, listId]);
    expect([...saved.values()]).toEqual([row]);
  });
});
