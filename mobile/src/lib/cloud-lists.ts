import type { SharedList } from '@/lib/family';
import type { CartLine } from '@/lib/pricing';

// Listen im Konto (Supabase-Migration 20261208150000_personal_lists): Angemeldete Nutzer haben
// einen persönlichen Haushalt (kind 'privat'); ihre eigenen Listen liegen dort als shared_lists.
// Listen in anderen Haushalten sind Gruppenlisten. Diese Datei enthält nur reine Logik
// (Zusammenführen, Zuordnen, Abgleich-Plan); die Serveraufrufe macht state/family-state.tsx.

export type ListContent = { lines: CartLine[]; checked: string[] };
// Letzter mit dem Server abgeglichener Stand. Unterschiede dazu sind lokale, noch nicht
// hochgeladene Änderungen (die Warteschlange, auch über einen Neustart hinweg).
export type SyncBase = ListContent & { name: string; emoji: string };
// Verbindung einer lokalen Liste mit einer Liste auf dem Server. `owner` = angemeldeter Nutzer,
// der die Verbindung hergestellt hat (für die Kopie nach dem Abmelden, auch bei abgelaufener Sitzung).
export type ListLink = { listId: string; householdId: string; personal?: boolean; owner?: string; base?: SyncBase };
// Nach dem Abmelden: aus welcher Server-Liste (eigene oder Gruppe) die lokale Kopie stammt.
export type ListOrigin = { userId: string; listId: string };

export type CloudList = ListContent & {
  id: string;
  name: string;
  emoji: string;
  shared?: ListLink;
  origin?: ListOrigin;
};

export type ListRoute = 'local' | 'personal' | 'group';

// Wohin gehört eine Liste? Ohne Verbindung lokal, im persönlichen Haushalt „eigene Liste“,
// sonst Gruppenliste. Solange die ID des persönlichen Haushalts noch lädt, zählt die Markierung.
export function listRoute(list: { shared?: ListLink }, personalHouseholdId?: string): ListRoute {
  if (!list.shared) return 'local';
  if (personalHouseholdId) return list.shared.householdId === personalHouseholdId ? 'personal' : 'group';
  return list.shared.personal ? 'personal' : 'group';
}

// Höchstmenge je Artikel (Server und Mengenwahl der Produktseite).
export const MAX_QUANTITY = 99;
export const clampQuantity = (quantity: number) => Math.min(MAX_QUANTITY, Math.max(1, Math.round(quantity)));

// Grenzen der Tabelle shared_lists (Name 1–40 Zeichen, Emoji höchstens 8).
const MAX_LIST_NAME_LENGTH = 40;
export function serverListName(name: string): string {
  return name.trim().slice(0, MAX_LIST_NAME_LENGTH) || 'Korb';
}
export function serverListEmoji(emoji: string): string {
  return emoji && emoji.length <= 8 ? emoji : '🛒';
}

// Anzeigename für den persönlichen Haushalt: Teil der E-Mail vor dem @.
export function displayNameFor(email?: string | null): string {
  return ((email ?? '').split('@')[0].trim() || 'Ich').slice(0, 30);
}

const normalizeName = (name: string) => name.trim().toLocaleLowerCase('de-DE');

// Name für eine Arbeitskopie innerhalb der Längengrenze der Kontolisten.
export function shoppingCopyName(source: string, lists: readonly Pick<CloudList, 'name'>[]): string {
  const names = new Set(lists.map((list) => normalizeName(list.name)));
  const title = serverListName(source);
  for (let number = 1; ; number++) {
    const suffix = number === 1 ? ' (Einkauf)' : ` (Einkauf ${number})`;
    const name = title.slice(0, MAX_LIST_NAME_LENGTH - suffix.length).trimEnd() + suffix;
    if (!names.has(normalizeName(name))) return name;
  }
}

type Entry = { quantity: number; checked: boolean };

function entries(content: ListContent): Map<string, Entry> {
  return new Map(content.lines.map((line) => [line.productId, { quantity: line.quantity, checked: content.checked.includes(line.productId) }]));
}

function toContent(map: Map<string, Entry>, order: string[]): ListContent {
  const ids = [...new Set([...order, ...map.keys()])].filter((id) => map.has(id));
  return {
    lines: ids.map((productId) => ({ productId, quantity: map.get(productId)!.quantity })),
    checked: ids.filter((productId) => map.get(productId)!.checked),
  };
}

const sameEntry = (a?: Entry, b?: Entry) => (!a || !b ? a === b : a.quantity === b.quantity && a.checked === b.checked);

// Gleicher Inhalt unabhängig von der Reihenfolge.
export function sameContent(a: ListContent, b: ListContent): boolean {
  const left = entries(a);
  const right = entries(b);
  return left.size === right.size && [...left].every(([id, entry]) => sameEntry(entry, right.get(id)));
}

// Erstes Anmelden: gleichnamige Listen zusammenführen. Größere Menge gewinnt,
// abgehakt bleibt abgehakt; nichts wird doppelt angelegt.
export function mergeContents(local: ListContent, remote: ListContent): ListContent {
  const merged = entries(remote);
  for (const [id, entry] of entries(local)) {
    const other = merged.get(id);
    merged.set(id, other ? { quantity: Math.max(entry.quantity, other.quantity), checked: entry.checked || other.checked } : entry);
  }
  return toContent(merged, [...local.lines, ...remote.lines].map((line) => line.productId));
}

// Abgleich mit dem Server: Was sich lokal seit dem letzten gemeinsamen Stand geändert hat,
// gewinnt; alles andere kommt vom Server. So gehen Offline-Änderungen nie verloren.
export function threeWayMerge(base: ListContent, local: ListContent, remote: ListContent): ListContent {
  const before = entries(base);
  const mine = entries(local);
  const theirs = entries(remote);
  const result = new Map<string, Entry>();
  for (const id of new Set([...before.keys(), ...mine.keys(), ...theirs.keys()])) {
    const value = sameEntry(mine.get(id), before.get(id)) ? theirs.get(id) : mine.get(id);
    if (value) result.set(id, value);
  }
  return toContent(result, [...local.lines, ...remote.lines].map((line) => line.productId));
}

// Hat die Liste lokale Änderungen, die noch nicht auf dem Server sind?
export function hasLocalChanges(list: CloudList): boolean {
  const base = list.shared?.base;
  if (!base) return list.lines.length > 0;
  return !sameContent(base, list) || base.name !== list.name || base.emoji !== list.emoji;
}

// Stand vom Server übernehmen. Erstes Laden ohne gemeinsamen Stand: Server gilt.
export function applyPull<T extends CloudList>(list: T, remote: ListContent): T {
  const link = list.shared;
  if (!link) return list;
  // Nichts Neues: dieselbe Liste zurückgeben (vermeidet unnötiges Neuzeichnen und Abgleichen).
  if (link.base && sameContent(link.base, remote)) return list;
  if (!link.base) {
    return { ...list, lines: remote.lines, checked: remote.checked, shared: { ...link, base: { ...remote, name: list.name, emoji: list.emoji } } };
  }
  const merged = threeWayMerge(link.base, list, remote);
  return {
    ...list,
    lines: merged.lines,
    checked: merged.checked,
    shared: { ...link, base: { ...remote, name: link.base.name, emoji: link.base.emoji } },
  };
}

export type ReconcileInput = {
  lists: CloudList[];
  // Frisch geladene Listen, auf die der Nutzer Zugriff hat (eigene und Gruppen).
  remote: SharedList[];
  personalId: string;
  userId: string;
  pendingDeletes: string[];
  // Dieses Gerät wurde für diesen Nutzer noch nie abgeglichen (erstes Anmelden).
  firstSync: boolean;
  // Unveränderte Beispielliste einer frischen Installation.
  seedListId?: string;
};

export type ReconcilePlan = {
  // Lokal entfernen: im Konto gelöscht und hier unverändert (bzw. unveränderte Beispielliste).
  removeLocal: string[];
  // Verbindung lösen, Inhalt behalten (Gruppe weg, oder lokal geändert → wird neu hochgeladen).
  unlink: string[];
  // Liste wurde verschoben (eigene Liste ↔ Gruppe).
  relink: { localId: string; householdId: string; personal: boolean }[];
  // Auf dem Server umbenannt, lokal unverändert.
  rename: { localId: string; name: string; emoji: string }[];
  // Lokal gelöschte eigene Listen, die noch im Konto liegen.
  deleteRemote: string[];
  // Lokale Liste mit vorhandener Server-Liste zusammenführen (eigene Liste oder, für Kopien
  // nach dem Abmelden, wieder die Gruppenliste).
  merge: { localId: string; remoteId: string; householdId: string }[];
  // Lokale Liste neu im Konto anlegen.
  create: string[];
  // Konto-Listen, die auf diesem Gerät noch fehlen.
  mirror: SharedList[];
};

// Abgleich der Listen eines angemeldeten Nutzers mit seinem Konto (nur Planung, ohne Serveraufrufe).
export function planReconcile(input: ReconcileInput): ReconcilePlan {
  const { lists, remote, personalId, userId, pendingDeletes, firstSync, seedListId } = input;
  const plan: ReconcilePlan = { removeLocal: [], unlink: [], relink: [], rename: [], deleteRemote: [], merge: [], create: [], mirror: [] };
  const remoteById = new Map(remote.map((list) => [list.id, list]));
  const personalRemote = remote.filter((list) => list.householdId === personalId);
  const linked = new Set(lists.flatMap((list) => (list.shared ? [list.shared.listId] : [])));

  for (const list of lists) {
    const link = list.shared;
    if (!link) continue;
    const found = remoteById.get(link.listId);
    if (!found) {
      // Gruppenlisten bleiben als Kopie; eigene Listen nur, wenn sie hier geändert wurden.
      if (listRoute(list, personalId) === 'group' || hasLocalChanges(list)) plan.unlink.push(list.id);
      else plan.removeLocal.push(list.id);
      continue;
    }
    const personal = found.householdId === personalId;
    if (link.householdId !== found.householdId || Boolean(link.personal) !== personal) {
      plan.relink.push({ localId: list.id, householdId: found.householdId, personal });
    }
    const base = link.base;
    if (base && list.name === base.name && list.emoji === base.emoji && (found.name !== base.name || found.emoji !== base.emoji)) {
      plan.rename.push({ localId: list.id, name: found.name, emoji: found.emoji });
    }
  }

  plan.deleteRemote = pendingDeletes.filter((id) => remoteById.get(id)?.householdId === personalId);

  const linkable = remote.filter((list) => !linked.has(list.id) && !pendingDeletes.includes(list.id));
  const available = linkable.filter((list) => list.householdId === personalId);
  const taken = new Set<string>();
  // Nur Listen ohne Konto oder aus dem eigenen Konto hochladen; Kopien eines anderen Kontos bleiben lokal.
  const candidates = lists.filter((list) => !list.shared && (!list.origin || list.origin.userId === userId));
  for (const list of candidates) {
    if (firstSync && list.id === seedListId && personalRemote.length > 0) {
      plan.removeLocal.push(list.id);
      continue;
    }
    const sameUser = list.origin?.userId === userId;
    // Eigene Kopie: zurück zu ihrer Liste (auch Gruppenliste), sonst zu einer gleichnamigen eigenen.
    const byOrigin = sameUser ? linkable.find((item) => item.id === list.origin?.listId && !taken.has(item.id)) : undefined;
    const byName = firstSync || sameUser
      ? available.find((item) => !taken.has(item.id) && normalizeName(item.name) === normalizeName(list.name))
      : undefined;
    const match = byOrigin ?? byName;
    if (match) {
      taken.add(match.id);
      plan.merge.push({ localId: list.id, remoteId: match.id, householdId: match.householdId });
    } else {
      plan.create.push(list.id);
    }
  }
  plan.mirror = available.filter((list) => !taken.has(list.id));
  return plan;
}

// Rein lokale Teile des Plans anwenden. Neue Listen für fehlende Konto-Listen baut `makeList`.
// Mindestens eine Liste bleibt immer bestehen.
export function applyLocalPlan<T extends CloudList>(lists: T[], plan: ReconcilePlan, makeList: (remote: SharedList) => T): T[] {
  const { removeLocal, unlink: unlinkIds, relink: relinkItems, rename: renameItems, mirror } = plan;
  if (removeLocal.length + unlinkIds.length + relinkItems.length + renameItems.length + mirror.length === 0) return lists;
  const unlink = new Set(plan.unlink);
  const relink = new Map(plan.relink.map((item) => [item.localId, item]));
  const rename = new Map(plan.rename.map((item) => [item.localId, item]));
  const next = lists.map((list) => {
    let result: T = list;
    if (unlink.has(list.id)) {
      const { shared: _shared, origin: _origin, ...rest } = list;
      return rest as T;
    }
    const moved = relink.get(list.id);
    if (moved && result.shared) {
      result = { ...result, shared: { ...result.shared, householdId: moved.householdId, personal: moved.personal } };
    }
    const renamed = rename.get(list.id);
    if (renamed && result.shared?.base) {
      result = {
        ...result,
        name: renamed.name,
        emoji: renamed.emoji,
        shared: { ...result.shared, base: { ...result.shared.base, name: renamed.name, emoji: renamed.emoji } },
      };
    }
    return result;
  });
  // Schon verbundene Konto-Listen nicht doppelt anlegen (Plan kann einen älteren Stand kennen).
  const linked = new Set(lists.flatMap((list) => (list.shared ? [list.shared.listId] : [])));
  const withMirrors = [...next, ...plan.mirror.filter((remote) => !linked.has(remote.id)).map(makeList)];
  if (withMirrors.length === 0) return lists;
  const remove = new Set(plan.removeLocal);
  const kept = withMirrors.filter((list) => !remove.has(list.id));
  if (kept.length > 0) return kept;
  // Alles wäre weg: eine leere Liste ohne Verbindung behalten (die App braucht mindestens eine).
  const { shared: _shared, origin: _origin, ...first } = withMirrors[0];
  return [{ ...first, lines: [], checked: [] } as unknown as T];
}

// Beim Abmelden bleiben Kopien. Sie merken sich, aus welcher Liste welches Nutzers sie stammen:
// Beim nächsten Anmelden desselben Nutzers finden sie wieder zusammen statt doppelt anzukommen,
// ein anderes Konto übernimmt sie nicht. Nach dem Löschen des Kontos (`forget`) gehören sie keinem.
export function detachLists<T extends CloudList>(lists: T[], options: { userId?: string; forget?: boolean } = {}): T[] {
  return lists.map((list) => {
    if (!list.shared) return list;
    const { shared, origin: _origin, ...rest } = list;
    const owner = options.forget ? undefined : (shared.owner ?? options.userId);
    return (owner ? { ...rest, origin: { userId: owner, listId: shared.listId } } : rest) as T;
  });
}
