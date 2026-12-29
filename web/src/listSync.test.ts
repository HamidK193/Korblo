import { describe, expect, it } from "vitest";
import type { GroceryProduct } from "./data";
import { browserBasicId, indexProducts } from "./listIds";
import {
  applyCartEdit,
  basketSnapshot,
  deriveBasket,
  diffItems,
  maxMerge,
  planSignIn,
  readListLink,
  sameItems,
  splitLocalCart,
  threeWayMerge,
  type ListItem
} from "./listSync";

const ARTICLE = "3f2b6c1e-8a4d-4c2b-9e7f-1a2b3c4d5e6f";
const APP_ONLY = "7c7c7c7c-7c7c-4c7c-8c7c-7c7c7c7c7c7c";

const item = (productId: string, quantity = 1, checked = false): ListItem => ({ productId, quantity, checked });

function product(id: string, extra: Partial<GroceryProduct> = {}): GroceryProduct {
  return { id, name: id, category: "Milch", packageSize: "1 l", symbolName: "carton", prices: [], ...extra };
}

const index = indexProducts([
  product("milk_15"),
  product("milk_15__k3x9a", { sourceProductId: "milk_15" }),
  product("bread_1"),
  product(`article:${ARTICLE}`, { articleId: ARTICLE }),
  product("review:x", { reviewRequired: true })
]);

describe("merging lists", () => {
  it("keeps local changes since the last common state and takes the rest from the server", () => {
    const base = [item("milk_15", 1), item("bread_1", 1)];
    const local = [item("milk_15", 3), item("bread_1", 1)];
    const remote = [item("milk_15", 1), item("eggs_10", 2)];
    expect(threeWayMerge(base, local, remote)).toEqual([item("milk_15", 3), item("eggs_10", 2)]);
  });

  it("merges the local basket by the larger quantity without duplicates and reopens checked items", () => {
    const remote = [item("milk_15", 2), item("bread_1", 1, true), item("eggs_10", 1, true)];
    const local = [item("milk_15", 1), item("bread_1", 3), item("tea_1", 1)];
    expect(maxMerge(remote, local)).toEqual([item("milk_15", 2), item("bread_1", 3), item("eggs_10", 1, true), item("tea_1", 1)]);
  });

  it("computes upserts and deletes", () => {
    const before = [item("milk_15", 1), item("bread_1", 1)];
    const after = [item("milk_15", 2), item("eggs_10", 1)];
    expect(diffItems(before, after)).toEqual({ upserts: [item("milk_15", 2), item("eggs_10", 1)], deletes: ["bread_1"] });
    expect(diffItems(after, after)).toEqual({ upserts: [], deletes: [] });
  });

  it("compares lists independent of order", () => {
    expect(sameItems([item("a"), item("b", 2)], [item("b", 2), item("a")])).toBe(true);
    expect(sameItems([item("a")], [item("a", 1, true)])).toBe(false);
  });
});

describe("basket from a list", () => {
  it("shows known items, keeps unknown ones visible and lists checked items separately", () => {
    const view = deriveBasket([item("milk_15", 2), item(ARTICLE), item(APP_ONLY, 4), item("bread_1", 1, true)], index);
    expect(view.cart).toEqual({ milk_15: 2, [`article:${ARTICLE}`]: 1 });
    expect(view.listIdByWebId.get(`article:${ARTICLE}`)).toBe(ARTICLE);
    expect(view.unresolved).toEqual([item(APP_ONLY, 4)]);
    expect(view.checked).toEqual([item("bread_1", 1, true)]);
  });

  it("shows the variant chosen on the website", () => {
    const view = deriveBasket([item("milk_15", 2)], index, new Map([["milk_15", "milk_15__k3x9a"]]));
    expect(view.cart).toEqual({ milk_15__k3x9a: 2 });
  });
});

describe("basket edits into the list", () => {
  const base = { index, preferred: new Map<string, string>(), localOnly: {} };

  it("adds, changes and removes list items", () => {
    const items = [item("milk_15", 1), item(APP_ONLY, 2)];
    const view = deriveBasket(items, index);
    const added = applyCartEdit({ ...base, items, view, before: view.cart, after: { ...view.cart, bread_1: 1 } });
    expect(added.items).toEqual([item("milk_15", 1), item(APP_ONLY, 2), item("bread_1", 1)]);

    const changed = applyCartEdit({ ...base, items, view, before: view.cart, after: { milk_15: 4 } });
    expect(changed.items).toEqual([item("milk_15", 4), item(APP_ONLY, 2)]);

    const removed = applyCartEdit({ ...base, items, view, before: view.cart, after: {} });
    expect(removed.items).toEqual([item(APP_ONLY, 2)]);
  });

  it("keeps a browser-only household item separate from the same real type on sign-in and edit", () => {
    const id = browserBasicId("toilet_paper_10");
    const real = item("toilet_paper_10", 2);
    const householdIndex = indexProducts([product(real.productId), product(id, { sourceProductId: real.productId })]);
    const local = splitLocalCart({ [real.productId]: 2, [id]: 1 }, householdIndex);
    expect(local).toEqual({ items: [real], localOnly: { [id]: 1 } });

    const view = deriveBasket(local.items, householdIndex);
    const edited = applyCartEdit({
      ...base, index: householdIndex, items: local.items, localOnly: local.localOnly, view,
      before: { ...view.cart, ...local.localOnly }, after: { ...view.cart, [id]: 3 }
    });
    expect(edited.items).toEqual([real]);
    expect(edited.localOnly).toEqual({ [id]: 3 });
  });

  it("stores a variant as its base type and remembers the variant for display", () => {
    const view = deriveBasket([], index);
    const result = applyCartEdit({ ...base, items: [], view, before: {}, after: { milk_15__k3x9a: 2 } });
    expect(result.items).toEqual([item("milk_15", 2)]);
    expect(result.preferred.get("milk_15")).toBe("milk_15__k3x9a");
  });

  it("adds up a variant and its base product into one list item", () => {
    const items = [item("milk_15", 1)];
    const view = deriveBasket(items, index);
    const result = applyCartEdit({ ...base, items, view, before: view.cart, after: { milk_15: 1, milk_15__k3x9a: 2 } });
    expect(result.items).toEqual([item("milk_15", 3)]);
  });

  it("keeps unverified items only in this browser", () => {
    const view = deriveBasket([], index);
    const added = applyCartEdit({ ...base, items: [], view, before: {}, after: { "review:x": 2 } });
    expect(added.items).toEqual([]);
    expect(added.localOnly).toEqual({ "review:x": 2 });
    const removed = applyCartEdit({ ...base, localOnly: added.localOnly, items: [], view, before: { "review:x": 2 }, after: {} });
    expect(removed.localOnly).toEqual({});
  });

  it("reopens an item that was checked in the app when it is added again", () => {
    const items = [item("bread_1", 1, true)];
    const view = deriveBasket(items, index);
    const result = applyCartEdit({ ...base, items, view, before: {}, after: { bread_1: 1 } });
    expect(result.items).toEqual([item("bread_1", 1)]);
  });

  it("takes a snapshot of what the basket shows, without checked or unknown items", () => {
    const items = [item("milk_15", 2), item(APP_ONLY), item("bread_1", 1, true)];
    expect(basketSnapshot(items, index, new Map([["milk_15", "milk_15__k3x9a"]]))).toEqual([item("milk_15", 2)]);
  });

  it("splits a local basket into list items and browser-only items", () => {
    expect(splitLocalCart({ milk_15: 1, milk_15__k3x9a: 2, "review:x": 1, [`article:${ARTICLE}`]: 1 }, index)).toEqual({
      items: [item("milk_15", 3), item(ARTICLE, 1)],
      localOnly: { "review:x": 1 }
    });
  });
});

describe("sign-in plan", () => {
  const remote = [item("milk_15", 2)];

  it("takes the server list when the local basket is empty", () => {
    expect(planSignIn({ userId: "u1", local: [], link: null, remote })).toEqual({ kind: "server" });
  });

  it("merges a basket made without an account by the larger quantity", () => {
    expect(planSignIn({ userId: "u1", local: [item("milk_15", 1), item("bread_1")], link: null, remote })).toEqual({
      kind: "merge",
      items: [item("milk_15", 2), item("bread_1")]
    });
  });

  it("does not take over the copy of another account", () => {
    const link = { userId: "u2", listId: "l9", base: [] };
    expect(planSignIn({ userId: "u1", local: [item("bread_1")], link, remote })).toEqual({ kind: "discard" });
  });

  it("takes the server list when the copy of the same list is unchanged", () => {
    const link = { userId: "u1", listId: "l1", base: [item("milk_15", 1)] };
    expect(planSignIn({ userId: "u1", local: [item("milk_15", 1)], link, remote })).toEqual({ kind: "server" });
  });

  it("keeps checked and unknown items when the copy in the browser was changed", () => {
    const serverList = [item("milk_15", 1), item(APP_ONLY, 2), item("bread_1", 1, true)];
    const link = { userId: "u1", listId: "l1", base: basketSnapshot(serverList, index) };
    const copy = splitLocalCart({ milk_15: 1, tea_1: 1 }, index).items;
    expect(planSignIn({ userId: "u1", local: copy, link, remote: serverList })).toEqual({
      kind: "merge",
      items: [item("milk_15", 1), item(APP_ONLY, 2), item("bread_1", 1, true), item("tea_1", 1)]
    });
  });

  it("keeps offline changes to the copy of the same list", () => {
    const link = { userId: "u1", listId: "l1", base: [item("milk_15", 1)] };
    expect(planSignIn({ userId: "u1", local: [item("milk_15", 1), item("bread_1")], link, remote })).toEqual({
      kind: "merge",
      items: [item("milk_15", 2), item("bread_1")]
    });
  });

  it("merges by quantity only once per browser and account; later only the changes to the copy count", () => {
    // Die Liste der Kopie gibt es nicht mehr; geöffnet ist eine andere eigene Liste.
    const link = { userId: "u1", listId: "gone", base: [item("milk_15", 1), item(ARTICLE, 1)] };
    const local = [item("milk_15", 1), item(ARTICLE, 1), item("tea_1", 2)];
    expect(planSignIn({ userId: "u1", local, link, remote: [item("bread_1")] })).toEqual({
      kind: "merge",
      items: [item("bread_1"), item("tea_1", 2)]
    });
  });

  it("reads only a valid stored link", () => {
    expect(readListLink(null)).toBeNull();
    expect(readListLink("{")).toBeNull();
    expect(readListLink(JSON.stringify({ userId: "u1", listId: 3, base: [] }))).toBeNull();
    expect(readListLink(JSON.stringify({ userId: "u1", listId: "l1", base: [{ productId: "milk_15", quantity: 400 }, { quantity: 1 }] }))).toEqual({
      userId: "u1",
      listId: "l1",
      base: [item("milk_15", 99)]
    });
    expect(readListLink(JSON.stringify({ userId: "u1", listId: "l1", base: [], variants: { milk_15: "milk_15__k3x9a", bad: 3 } }))).toEqual({
      userId: "u1",
      listId: "l1",
      base: [],
      variants: { milk_15: "milk_15__k3x9a" }
    });
  });
});
