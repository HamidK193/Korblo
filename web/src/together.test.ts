import { afterEach, describe, expect, it, vi } from "vitest";
import { PLUS_REQUIRED_TEXT, familyErrorText, type Overview, type SharedList } from "./cloudLists";
import {
  DEFAULT_GROUP_NAME,
  SHARE_HINT_KEY,
  authorsOf,
  initialsOf,
  markShareHintDone,
  otherAuthor,
  otherMembers,
  planTogether,
  readShareHintDone,
  readShareIntent,
  rememberShareIntent,
  shareInGroup,
  showShareHint,
  takeShareIntent,
  togetherText
} from "./together";

// Gemeinsam einkaufen sichtbar machen (docs/UX_V3_EINFACH.md): Logik hinter Blatt, Hinweis-Karte und „Gemeinsam mit Anna“.

function fakeStorage() {
  const store = new Map<string, string>();
  return {
    store,
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => void store.set(key, value),
    removeItem: (key: string) => void store.delete(key)
  };
}

const ME = "me";
const own: SharedList = { id: "l1", householdId: "privat", name: "Wocheneinkauf", emoji: "🛒" };
const family: SharedList = { id: "l2", householdId: "fam", name: "Wochenende", emoji: "🧺" };

function overview(groups: Array<{ id: string; name: string }>, lists: SharedList[] = [own]): Overview {
  return {
    households: [
      { id: "privat", name: "Meine Körbe", kind: "privat", emoji: "🧺" },
      ...groups.map((group) => ({ ...group, kind: "familie" as const, emoji: "🏠" }))
    ],
    members: [
      { householdId: "privat", userId: ME, displayName: "Sam", role: "admin" },
      ...groups.flatMap((group) => [
        { householdId: group.id, userId: ME, displayName: "Sam", role: "admin" as const },
        { householdId: group.id, userId: "anna", displayName: "Anna", role: "mitglied" as const },
        { householdId: group.id, userId: "ben", displayName: "Ben", role: "mitglied" as const },
        { householdId: group.id, userId: "cem", displayName: "Cem", role: "mitglied" as const }
      ])
    ],
    lists
  };
}

const account = (groups: Array<{ id: string; name: string }>, lists?: SharedList[]) => ({ personalId: "privat", overview: overview(groups, lists) });

afterEach(() => vi.unstubAllGlobals());

describe("„Gemeinsam mit Anna“", () => {
  it("names the first person and counts the rest", () => {
    expect(togetherText([])).toBe("");
    expect(togetherText(["Anna"])).toBe("Gemeinsam mit Anna");
    expect(togetherText(["Anna", "Ben", "Cem"])).toBe("Gemeinsam mit Anna und 2 weiteren");
  });

  it("builds initials for the small circles", () => {
    expect(initialsOf("anna")).toBe("A");
    expect(initialsOf("Anna Berg")).toBe("AB");
    expect(initialsOf("  ")).toBe("?");
  });

  it("lists the other members only for a basket in a group, never oneself", () => {
    const shared = account([{ id: "fam", name: "Familie" }], [own, family]);
    expect(otherMembers(shared, family, ME).map((member) => member.displayName)).toEqual(["Anna", "Ben", "Cem"]);
    expect(otherMembers(shared, own, ME)).toEqual([]);
    expect(otherMembers(null, family, ME)).toEqual([]);
  });

  it("shows „von Anna“ for items others added or checked, not for one's own", () => {
    const others = otherMembers(account([{ id: "fam", name: "Familie" }], [own, family]), family, ME);
    const authors = authorsOf([
      { productId: "milk", quantity: 1, checked: false, addedBy: "anna", checkedBy: null },
      { productId: "bread", quantity: 1, checked: false, addedBy: ME, checkedBy: null },
      { productId: "eggs", quantity: 1, checked: true, addedBy: ME, checkedBy: "ben" },
      { productId: "salt", quantity: 1, checked: false }
    ]);
    expect(otherAuthor(authors.milk, false, others)).toBe("Anna");
    expect(otherAuthor(authors.bread, false, others)).toBeUndefined();
    expect(otherAuthor(authors.eggs, true, others)).toBe("Ben");
    expect(otherAuthor(authors.salt, false, others)).toBeUndefined();
  });
});

describe("Hinweis-Karte „Zusammen einkaufen?“", () => {
  const base = { lineCount: 3, shared: false, done: false, otherHint: false };

  it("appears from 3 items on an unshared basket", () => {
    expect(showShareHint({ ...base, lineCount: 2 })).toBe(false);
    expect(showShareHint(base)).toBe(true);
    expect(showShareHint({ ...base, lineCount: 12 })).toBe(true);
  });

  it("never for a shared basket, after closing or next to another hint card", () => {
    expect(showShareHint({ ...base, shared: true })).toBe(false);
    expect(showShareHint({ ...base, done: true })).toBe(false);
    expect(showShareHint({ ...base, otherHint: true })).toBe(false);
  });

  it("stays closed for good (local storage)", () => {
    const storage = fakeStorage();
    vi.stubGlobal("window", { localStorage: storage });
    expect(readShareHintDone()).toBe(false);
    markShareHintDone();
    expect(storage.store.get(SHARE_HINT_KEY)).toBe("1");
    expect(readShareHintDone()).toBe(true);
  });
});

describe("„Gemeinsam bearbeiten“", () => {
  const input = { signedIn: true, mode: "list" as const, note: "" };

  it("without an account goes to sign-in and comes back once afterwards", () => {
    vi.stubGlobal("window", { localStorage: fakeStorage() });
    expect(planTogether({ ...input, signedIn: false, account: null, list: null })).toEqual({ kind: "sign-in" });
    const now = 1_000_000;
    rememberShareIntent(now);
    expect(readShareIntent(now + 60_000)).toBe(true);
    expect(takeShareIntent(now + 60_000)).toBe(true);
    expect(takeShareIntent(now + 60_000)).toBe(false);
    rememberShareIntent(now);
    expect(readShareIntent(now + 2 * 60 * 60 * 1000)).toBe(false);
  });

  it("waits while the account's baskets load", () => {
    expect(planTogether({ ...input, mode: "connecting", account: null, list: null })).toEqual({ kind: "wait" });
  });

  it("creates „Mein Haushalt“ without asking when there is no group", () => {
    expect(planTogether({ ...input, account: account([]), list: own })).toEqual({ kind: "create" });
  });

  it("uses the only group, lets the person choose between several", () => {
    expect(planTogether({ ...input, account: account([{ id: "fam", name: "Familie" }]), list: own })).toEqual({ kind: "move", groupId: "fam" });
    const plan = planTogether({ ...input, account: account([{ id: "fam", name: "Familie" }, { id: "wg", name: "WG" }]), list: own });
    expect(plan.kind).toBe("choose");
    expect(plan.kind === "choose" && plan.groups.map((group) => group.id)).toEqual(["fam", "wg"]);
  });

  it("invites straight away when the basket is already shared", () => {
    expect(planTogether({ ...input, account: account([{ id: "fam", name: "Familie" }], [own, family]), list: family })).toEqual({ kind: "invite", groupId: "fam" });
  });

  it("explains when the account has no baskets on this server", () => {
    expect(planTogether({ ...input, mode: "local", account: account([]), list: null, note: "Bald hier." })).toEqual({ kind: "unavailable", text: "Bald hier." });
  });

  it("founds „Mein Haushalt“, then moves the basket in; with a group only moves", async () => {
    const calls: string[] = [];
    const basket = {
      createGroup: vi.fn(async (name: string, kind: string, displayName: string) => {
        calls.push(`create ${name} ${kind} ${displayName}`);
        return "neu";
      }),
      moveList: vi.fn(async (listId: string, groupId: string) => {
        calls.push(`move ${listId} ${groupId}`);
      })
    };
    expect(await shareInGroup(basket, { listId: "l1", displayName: "Sam" })).toBe("neu");
    expect(calls).toEqual([`create ${DEFAULT_GROUP_NAME} familie Sam`, "move l1 neu"]);
    calls.length = 0;
    expect(await shareInGroup(basket, { listId: "l1", groupId: "fam", displayName: "Sam" })).toBe("fam");
    expect(calls).toEqual(["move l1 fam"]);
  });

  it("keeps the limits without Plus: the server error becomes the known Plus text", async () => {
    const basket = {
      createGroup: vi.fn(async () => "fam"),
      moveList: vi.fn(async () => {
        throw { message: "plus_required" };
      })
    };
    const failure = await shareInGroup(basket, { listId: "l1", groupId: "fam", displayName: "Sam" }).catch((error: unknown) => error);
    expect(familyErrorText(failure)).toBe(PLUS_REQUIRED_TEXT);
  });
});
