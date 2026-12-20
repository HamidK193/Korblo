import { groupsOf, type Household, type Member, type Overview, type SharedList } from "./cloudLists";
import type { ListItem } from "./listSync";

// Gemeinsam einkaufen sichtbar machen (docs/UX_V3_EINFACH.md, Abschnitt „Gemeinsam einkaufen sichtbar machen“):
// Blatt „Korb teilen“ mit dem gemeinsamen Weg zuerst, einmalige Hinweis-Karte im Korb,
// „Gemeinsam mit Anna“ am geteilten Korb und „von Anna“ an Artikeln anderer.

export const SHARE_TOGETHER_LABEL = "Gemeinsam bearbeiten";
export const SHARE_TOGETHER_TEXT = "Lade Partner, Familie oder WG ein. Neue Artikel und Haken seht ihr sofort. Zu zweit kostenlos.";
export const SHARE_COPY_LABEL = "Als Kopie senden";
export const SHARE_COPY_TEXT = "Spätere Änderungen kommen nicht an.";
// Ohne Gruppe entsteht diese ohne weitere Abfrage.
export const DEFAULT_GROUP_NAME = "Mein Haushalt";

export const SHARE_HINT_TITLE = "Zusammen einkaufen?";
export const SHARE_HINT_TEXT = "Teile den Korb mit jemandem aus deinem Haushalt. Neue Artikel und Haken seht ihr beide sofort.";
export const SHARE_HINT_MIN_ITEMS = 3;
export const SHARE_HINT_KEY = "korblo-share-hint-v1";

// „Gemeinsam bearbeiten“ ohne Konto: nach der Anmeldung geht es im Blatt „Korb teilen“ weiter.
export const SHARE_INTENT_KEY = "korblo-share-intent-v1";
const SHARE_INTENT_MAX_AGE_MS = 60 * 60 * 1000;

function storage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

// Hinweis-Karte: einmal geschlossen oder einmal eingeladen, bleibt sie weg.
export function readShareHintDone() {
  try {
    return storage()?.getItem(SHARE_HINT_KEY) === "1";
  } catch {
    return false;
  }
}

export function markShareHintDone() {
  try {
    storage()?.setItem(SHARE_HINT_KEY, "1");
  } catch {
    // Ohne Speicher bleibt die Karte nur für diesen Seitenaufruf weg.
  }
}

// Ab 3 Artikeln, nur ungeteilt, nur ohne andere Hinweis-Karte (der Einkaufsmodus zeigt die Korb-Seite nicht).
export function showShareHint(input: { lineCount: number; shared: boolean; done: boolean; otherHint: boolean }) {
  return input.lineCount >= SHARE_HINT_MIN_ITEMS && !input.shared && !input.done && !input.otherHint;
}

export function rememberShareIntent(now = Date.now()) {
  try {
    storage()?.setItem(SHARE_INTENT_KEY, String(now));
  } catch {
    // Ohne Speicher geht es nach der Anmeldung nicht von selbst weiter.
  }
}

export function readShareIntent(now = Date.now()) {
  try {
    const savedAt = Number(storage()?.getItem(SHARE_INTENT_KEY));
    return Number.isFinite(savedAt) && savedAt > 0 && now - savedAt <= SHARE_INTENT_MAX_AGE_MS;
  } catch {
    return false;
  }
}

// Gemerkten Wunsch einlösen (nur einmal).
export function takeShareIntent(now = Date.now()) {
  const pending = readShareIntent(now);
  try {
    storage()?.removeItem(SHARE_INTENT_KEY);
  } catch {
    // nichts zu tun
  }
  return pending;
}

type AccountLike = { personalId: string | null; overview: Overview };

// Liegt der Korb in einer Gruppe (nicht in den eigenen Körben)?
export function sharedGroupOf(account: AccountLike | null | undefined, list: SharedList | null | undefined): Household | undefined {
  if (!account || !list || list.householdId === account.personalId) return undefined;
  return groupsOf(account.overview, account.personalId).find((group) => group.id === list.householdId);
}

// Die anderen Mitglieder der Gruppe, in der der Korb liegt (ohne einen selbst).
export function otherMembers(account: AccountLike | null | undefined, list: SharedList | null | undefined, userId: string | null | undefined): Member[] {
  const group = sharedGroupOf(account, list);
  if (!group || !account) return [];
  return account.overview.members.filter((member) => member.householdId === group.id && member.userId !== userId);
}

// „Gemeinsam mit Anna“ bzw. „Gemeinsam mit Anna und 2 weiteren“.
export function togetherText(names: string[]) {
  const [first, ...rest] = names.map((name) => name.trim() || "Mitglied");
  if (!first) return "";
  return rest.length ? `Gemeinsam mit ${first} und ${rest.length} weiteren` : `Gemeinsam mit ${first}`;
}

// Initialen für die kleinen Kreise: „Anna“ → „A“, „Anna Berg“ → „AB“.
export function initialsOf(name: string) {
  const words = name.trim().split(/[\s._-]+/).filter(Boolean);
  const letters = words.slice(0, 2).map((word) => Array.from(word)[0] ?? "").join("");
  return letters.toLocaleUpperCase("de-DE") || "?";
}

// Wer einen Artikel hinzugefügt bzw. abgehakt hat (shared_list_items.added_by/checked_by), je Listen-ID.
export type ItemAuthors = Record<string, { addedBy: string | null; checkedBy: string | null }>;

export function authorsOf(items: ListItem[]): ItemAuthors {
  const result: ItemAuthors = {};
  for (const item of items) {
    if (item.addedBy || item.checkedBy) result[item.productId] = { addedBy: item.addedBy ?? null, checkedBy: item.checkedBy ?? null };
  }
  return result;
}

// Name eines anderen Mitglieds für „von Anna“: offene Artikel nach Hinzufügen, abgehakte nach Abhaken.
export function otherAuthor(entry: ItemAuthors[string] | undefined, checked: boolean, others: Member[]) {
  const userId = checked ? entry?.checkedBy : entry?.addedBy;
  if (!userId) return undefined;
  return others.find((member) => member.userId === userId)?.displayName.trim() || undefined;
}

// Was „Gemeinsam bearbeiten“ tut.
export type TogetherPlan =
  | { kind: "sign-in" }
  | { kind: "wait" }
  | { kind: "unavailable"; text: string }
  // Der Korb liegt schon in einer Gruppe: gleich einladen.
  | { kind: "invite"; groupId: string }
  // Noch keine Gruppe: „Mein Haushalt“ entsteht ohne Abfrage.
  | { kind: "create" }
  // Genau eine Gruppe: Korb dorthin.
  | { kind: "move"; groupId: string }
  // Mehrere Gruppen: wählen.
  | { kind: "choose"; groups: Household[] };

export const TOGETHER_UNAVAILABLE_TEXT = "Gemeinsame Körbe sind gerade nicht erreichbar. Versuch es gleich noch einmal.";

export function planTogether(input: {
  signedIn: boolean;
  mode: "local" | "connecting" | "list";
  account: AccountLike | null;
  list: SharedList | null;
  note: string;
}): TogetherPlan {
  if (!input.signedIn) return { kind: "sign-in" };
  if (input.mode === "connecting" || (!input.account && !input.note)) return { kind: "wait" };
  if (!input.account || !input.list) return { kind: "unavailable", text: input.note || TOGETHER_UNAVAILABLE_TEXT };
  const shared = sharedGroupOf(input.account, input.list);
  if (shared) return { kind: "invite", groupId: shared.id };
  if (input.list.householdId !== input.account.personalId) return { kind: "unavailable", text: TOGETHER_UNAVAILABLE_TEXT };
  const groups = groupsOf(input.account.overview, input.account.personalId);
  if (!groups.length) return { kind: "create" };
  if (groups.length === 1) return { kind: "move", groupId: groups[0].id };
  return { kind: "choose", groups };
}

// Korb in eine Gruppe legen (vorhandene Funktionen, keine neue Server-Logik); ohne Gruppe vorher „Mein Haushalt“ gründen.
export async function shareInGroup(
  basket: {
    createGroup: (name: string, kind: "familie", displayName: string) => Promise<string>;
    moveList: (listId: string, householdId: string) => Promise<void>;
  },
  input: { listId: string; groupId?: string; displayName: string }
) {
  const groupId = input.groupId ?? await basket.createGroup(DEFAULT_GROUP_NAME, "familie", input.displayName);
  await basket.moveList(input.listId, groupId);
  return groupId;
}
