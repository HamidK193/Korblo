import type { Cart } from "./comparison";
import { MAX_QUANTITY } from "./cart";
import { fromListProductId, toListProductId, type ProductIndex } from "./listIds";

// Reine Logik für Konto-Listen auf der Website: Korb aus einer Liste ableiten, Änderungen im Korb
// in die Liste übertragen, Abgleich mit dem Server (wie mobile/src/lib/cloud-lists.ts).

// addedBy/checkedBy nur beim Laden vom Server (wer hinzugefügt bzw. abgehakt hat); Abgleich und Senden ignorieren sie.
export type ListItem = { productId: string; quantity: number; checked: boolean; addedBy?: string | null; checkedBy?: string | null };

export const clampQuantity = (quantity: number) => Math.min(MAX_QUANTITY, Math.max(1, Math.round(quantity)));

type Entry = { quantity: number; checked: boolean };

function entries(items: ListItem[]) {
  return new Map(items.map((item) => [item.productId, { quantity: item.quantity, checked: item.checked }]));
}

function toItems(map: Map<string, Entry>, order: string[]): ListItem[] {
  return [...new Set([...order, ...map.keys()])]
    .filter((id) => map.has(id))
    .map((productId) => ({ productId, ...map.get(productId)! }));
}

const sameEntry = (a?: Entry, b?: Entry) => (!a || !b ? a === b : a.quantity === b.quantity && a.checked === b.checked);

export function sameItems(a: ListItem[], b: ListItem[]) {
  const left = entries(a);
  const right = entries(b);
  return left.size === right.size && [...left].every(([id, entry]) => sameEntry(entry, right.get(id)));
}

// Was sich lokal seit dem letzten gemeinsamen Stand geändert hat, gewinnt; alles andere kommt vom Server.
export function threeWayMerge(base: ListItem[], local: ListItem[], remote: ListItem[]): ListItem[] {
  const before = entries(base);
  const mine = entries(local);
  const theirs = entries(remote);
  const result = new Map<string, Entry>();
  for (const id of new Set([...before.keys(), ...mine.keys(), ...theirs.keys()])) {
    const value = sameEntry(mine.get(id), before.get(id)) ? theirs.get(id) : mine.get(id);
    if (value) result.set(id, value);
  }
  return toItems(result, [...remote, ...local].map((item) => item.productId));
}

// Erstes Anmelden: lokalen Korb in die Liste übernehmen, ohne etwas doppelt anzulegen. Größere Menge gewinnt.
// Was im Korb liegt, soll gekauft werden: War es in der Liste schon abgehakt, ist es danach wieder offen.
export function maxMerge(remote: ListItem[], local: ListItem[]): ListItem[] {
  const merged = entries(remote);
  for (const [id, entry] of entries(local)) {
    const other = merged.get(id);
    merged.set(id, other
      ? { quantity: Math.max(entry.quantity, other.quantity), checked: entry.checked && other.checked }
      : entry);
  }
  return toItems(merged, [...remote, ...local].map((item) => item.productId));
}

// Unterschiede für den Server: neue oder geänderte Zeilen und gelöschte Artikel.
export function diffItems(before: ListItem[], after: ListItem[]) {
  const old = entries(before);
  const next = entries(after);
  return {
    upserts: after.filter((item) => !sameEntry(old.get(item.productId), next.get(item.productId))),
    deletes: before.map((item) => item.productId).filter((id) => !next.has(id))
  };
}

export type BasketView = {
  // Offene Artikel, die die Website kennt (Korb-ID → Menge).
  cart: Cart;
  // Korb-ID → Listen-ID (für Änderungen im Korb).
  listIdByWebId: Map<string, string>;
  // Offene Artikel, die die Website nicht zuordnen kann: bleiben sichtbar als „Artikel aus der App“.
  unresolved: ListItem[];
  // In der App abgehakte Artikel (nur Anzeige).
  checked: ListItem[];
};

export function deriveBasket(items: ListItem[], index: ProductIndex, preferred: ReadonlyMap<string, string> = new Map()): BasketView {
  const cart: Cart = {};
  const listIdByWebId = new Map<string, string>();
  const unresolved: ListItem[] = [];
  const checked: ListItem[] = [];
  for (const item of items) {
    if (item.checked) {
      checked.push(item);
      continue;
    }
    const webId = fromListProductId(item.productId, index, { taken: listIdByWebId, preferred: preferred.get(item.productId) });
    if (!webId) {
      unresolved.push(item);
      continue;
    }
    cart[webId] = clampQuantity(item.quantity);
    listIdByWebId.set(webId, item.productId);
  }
  return { cart, listIdByWebId, unresolved, checked };
}

export type CartEditResult = {
  items: ListItem[];
  // Nicht abgleichbare Artikel (z. B. ungeprüfte Zuordnungen) bleiben nur in diesem Browser.
  localOnly: Cart;
  // Für die Anzeige gewählte Variante je Listenartikel.
  preferred: Map<string, string>;
};

// Eine Änderung am angezeigten Korb (vorher → nachher) in die Liste übertragen.
export function applyCartEdit(input: {
  items: ListItem[];
  view: BasketView;
  localOnly: Cart;
  before: Cart;
  after: Cart;
  index: ProductIndex;
  preferred: ReadonlyMap<string, string>;
}): CartEditResult {
  const { items, view, before, after, index } = input;
  const listIdOf = (webId: string) => view.listIdByWebId.get(webId) ?? toListProductId(webId, index.byId.get(webId));
  const localOnly: Cart = { ...input.localOnly };
  const preferred = new Map(input.preferred);
  const touched = new Set<string>();

  for (const webId of new Set([...Object.keys(before), ...Object.keys(after)])) {
    if ((before[webId] ?? 0) === (after[webId] ?? 0)) continue;
    const listId = listIdOf(webId);
    if (!listId) {
      if (after[webId]) localOnly[webId] = after[webId];
      else delete localOnly[webId];
      continue;
    }
    touched.add(listId);
    if (!view.listIdByWebId.has(webId) && after[webId]) preferred.set(listId, webId);
  }
  if (!touched.size) return { items, localOnly, preferred };

  // Neue Menge je Listenartikel: Summe aller Korbzeilen, die auf ihn zeigen (z. B. Variante + Basisprodukt).
  const totals = new Map<string, number>();
  for (const [webId, quantity] of Object.entries(after)) {
    const listId = listIdOf(webId);
    if (listId && touched.has(listId)) totals.set(listId, (totals.get(listId) ?? 0) + quantity);
  }
  const next: ListItem[] = [];
  const seen = new Set<string>();
  for (const item of items) {
    seen.add(item.productId);
    if (!touched.has(item.productId)) {
      next.push(item);
      continue;
    }
    const total = totals.get(item.productId) ?? 0;
    if (total > 0) next.push({ productId: item.productId, quantity: clampQuantity(total), checked: false });
  }
  for (const listId of touched) {
    const total = totals.get(listId) ?? 0;
    if (!seen.has(listId) && total > 0) next.push({ productId: listId, quantity: clampQuantity(total), checked: false });
  }
  return { items: next, localOnly, preferred };
}

// Lokalen Korb aufteilen: abgleichbare Artikel (in Listen-IDs, zusammengefasst) und nur lokale.
export function splitLocalCart(cart: Cart, index: ProductIndex): { items: ListItem[]; localOnly: Cart } {
  const totals = new Map<string, number>();
  const localOnly: Cart = {};
  for (const [webId, quantity] of Object.entries(cart)) {
    const listId = toListProductId(webId, index.byId.get(webId));
    if (listId) totals.set(listId, (totals.get(listId) ?? 0) + quantity);
    else localOnly[webId] = quantity;
  }
  return {
    items: [...totals].map(([productId, quantity]) => ({ productId, quantity: clampQuantity(quantity), checked: false })),
    localOnly
  };
}

// Was der Korb im Browser von einer Liste zeigt, wieder als Listenartikel. Grundlage, um Änderungen an der
// Kopie im Browser (offline oder abgemeldet) später zu erkennen; Abgehaktes und Unbekanntes bleiben außen vor.
export function basketSnapshot(items: ListItem[], index: ProductIndex, preferred: ReadonlyMap<string, string> = new Map()) {
  return splitLocalCart(deriveBasket(items, index, preferred).cart, index).items;
}

// Verbindung dieses Browsers zu einer Konto-Liste (Local Storage); bleibt nach dem Abmelden als Herkunft der Kopie.
// base: letzter mit dem Server abgeglichener Stand (als basketSnapshot); variants: gewählte Varianten je Listenartikel.
export type ListLink = { userId: string; listId: string; base: ListItem[]; variants?: Record<string, string> };

export type SignInPlan =
  | { kind: "server" }
  | { kind: "merge"; items: ListItem[] }
  | { kind: "discard" };

// Beim Anmelden: Was passiert mit dem Korb im Browser? Wie in der App wird er nur einmal je Browser und
// Konto zusammengeführt; danach zählen nur noch die Änderungen an der Kopie.
// - leer, oder unveränderte Kopie → Liste vom Server gilt
// - erstes Anmelden dieses Kontos in diesem Browser (keine Verbindung) → übernehmen, größere Menge gewinnt
// - geänderte Kopie desselben Kontos → nur die Änderungen seit dem letzten Abgleich (Dreiwege-Abgleich);
//   gibt es die Liste nicht mehr, landen nur diese Änderungen in der geöffneten Liste, nie die ganze Kopie
// - Kopie eines anderen Kontos → nicht übernehmen (geteilter Rechner)
export function planSignIn(input: { userId: string; local: ListItem[]; link: ListLink | null; remote: ListItem[] }): SignInPlan {
  const { userId, local, link, remote } = input;
  if (link && link.userId !== userId) return { kind: "discard" };
  if (!local.length) return { kind: "server" };
  if (!link) return { kind: "merge", items: maxMerge(remote, local) };
  if (sameItems(local, link.base)) return { kind: "server" };
  return { kind: "merge", items: threeWayMerge(link.base, local, remote) };
}

export function readListLink(value: string | null): ListLink | null {
  if (!value) return null;
  try {
    const parsed = JSON.parse(value) as Partial<ListLink>;
    if (typeof parsed.userId !== "string" || typeof parsed.listId !== "string" || !Array.isArray(parsed.base)) return null;
    const base = parsed.base
      .filter((item): item is ListItem => Boolean(item) && typeof item.productId === "string" && Number.isFinite(item.quantity))
      .slice(0, 200)
      .map((item) => ({ productId: item.productId.slice(0, 80), quantity: clampQuantity(item.quantity), checked: Boolean(item.checked) }));
    const variants = parsed.variants && typeof parsed.variants === "object" && !Array.isArray(parsed.variants)
      ? Object.fromEntries(Object.entries(parsed.variants)
        .filter((entry): entry is [string, string] => typeof entry[1] === "string" && entry[0].length <= 80 && entry[1].length <= 200)
        .slice(0, 200))
      : undefined;
    return { userId: parsed.userId, listId: parsed.listId, base, ...(variants ? { variants } : {}) };
  } catch {
    return null;
  }
}
