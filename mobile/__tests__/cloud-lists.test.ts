import {
  applyLocalPlan,
  applyPull,
  clampQuantity,
  detachLists,
  displayNameFor,
  hasLocalChanges,
  listRoute,
  mergeContents,
  planReconcile,
  sameContent,
  serverListEmoji,
  serverListName,
  threeWayMerge,
  type CloudList,
  type ListContent,
  type ReconcileInput,
} from '@/lib/cloud-lists';
import type { SharedList } from '@/lib/family';

// Listen im Konto (Migration 20261208150000_personal_lists): eigene Listen im persönlichen
// Haushalt, Gruppenlisten in anderen Haushalten. Hier nur die reine Logik ohne Server.

const PERSONAL = 'hh-privat';
const GROUP = 'hh-familie';
const ME = 'user-a';

const content = (lines: [string, number][], checked: string[] = []): ListContent => ({
  lines: lines.map(([productId, quantity]) => ({ productId, quantity })),
  checked,
});

const list = (id: string, overrides: Partial<CloudList> = {}): CloudList => ({
  id,
  name: id,
  emoji: '🛒',
  ...content([['milk_15', 1]]),
  ...overrides,
});

const remote = (id: string, householdId = PERSONAL, name = id, emoji = '🛒'): SharedList => ({ id, householdId, name, emoji });

const plan = (overrides: Partial<ReconcileInput>) =>
  planReconcile({ lists: [], remote: [], personalId: PERSONAL, userId: ME, pendingDeletes: [], firstSync: false, ...overrides });

const sorted = (value: ListContent) => ({
  lines: [...value.lines].sort((a, b) => a.productId.localeCompare(b.productId)),
  checked: [...value.checked].sort(),
});

describe('first-login merge (mergeContents)', () => {
  test('keeps the larger quantity and a check from either side', () => {
    const local = content([['milk_15', 3], ['butter_250', 1]], ['butter_250']);
    const server = content([['milk_15', 2], ['butter_250', 4], ['bananas_1kg', 1]], ['bananas_1kg']);
    expect(sorted(mergeContents(local, server))).toEqual(
      sorted(content([['milk_15', 3], ['butter_250', 4], ['bananas_1kg', 1]], ['butter_250', 'bananas_1kg'])),
    );
  });

  test('nothing is lost or doubled', () => {
    const merged = mergeContents(content([['a', 1]]), content([['a', 1], ['b', 2]]));
    expect(merged.lines.map((line) => line.productId).sort()).toEqual(['a', 'b']);
    expect(mergeContents(content([]), content([]))).toEqual(content([]));
  });
});

describe('sync merge (threeWayMerge, applyPull)', () => {
  const base = content([['milk_15', 1], ['butter_250', 1], ['pasta_500', 1]]);

  test('local edits since the last sync win, everything else comes from the server', () => {
    // Lokal (offline): Milch auf 2, Butter abgehakt, Brot neu.
    const local = content([['milk_15', 2], ['butter_250', 1], ['pasta_500', 1], ['bread', 1]], ['butter_250']);
    // Server (Website): Milch auf 5, Pasta gelöscht, Kaffee neu.
    const server = content([['milk_15', 5], ['butter_250', 1], ['coffee_500', 1]]);
    expect(sorted(threeWayMerge(base, local, server))).toEqual(
      sorted(content([['milk_15', 2], ['butter_250', 1], ['bread', 1], ['coffee_500', 1]], ['butter_250'])),
    );
  });

  test('a local delete stays deleted, a server delete of an untouched item is accepted', () => {
    const local = content([['milk_15', 1], ['pasta_500', 1]]);
    const server = content([['milk_15', 1], ['butter_250', 1]]);
    expect(sorted(threeWayMerge(base, local, server))).toEqual(sorted(content([['milk_15', 1]])));
  });

  test('applyPull without a base takes the server state and remembers it', () => {
    const linked = list('l', { shared: { listId: 'r', householdId: PERSONAL, personal: true } });
    const server = content([['coffee_500', 2]], ['coffee_500']);
    const pulled = applyPull(linked, server);
    expect(pulled.lines).toEqual(server.lines);
    expect(pulled.shared?.base).toEqual({ ...server, name: 'l', emoji: '🛒' });
  });

  test('applyPull keeps unsent local edits and moves the base to the server state', () => {
    const linked = list('l', {
      ...content([['milk_15', 4]]),
      shared: { listId: 'r', householdId: PERSONAL, personal: true, base: { ...content([['milk_15', 1]]), name: 'l', emoji: '🛒' } },
    });
    const server = content([['milk_15', 1], ['bread', 1]]);
    const pulled = applyPull(linked, server);
    expect(sorted(pulled)).toEqual(sorted(content([['milk_15', 4], ['bread', 1]])));
    expect(pulled.shared?.base?.lines).toEqual(server.lines);
    expect(hasLocalChanges(pulled)).toBe(true);
  });

  test('an empty base (new or mirrored list) never drops local items', () => {
    const fresh = list('l', { shared: { listId: 'r', householdId: PERSONAL, personal: true, base: { ...content([]), name: 'l', emoji: '🛒' } } });
    const pulled = applyPull(fresh, content([['bread', 1]]));
    expect(sorted(pulled)).toEqual(sorted(content([['milk_15', 1], ['bread', 1]])));
  });

  test('nothing new from the server returns the same list (no extra render or sync)', () => {
    const base = { ...content([['milk_15', 1]]), name: 'l', emoji: '🛒' };
    const linked = list('l', { ...content([['milk_15', 2]]), shared: { listId: 'r', householdId: PERSONAL, personal: true, base } });
    expect(applyPull(linked, content([['milk_15', 1]]))).toBe(linked);
  });

  test('sameContent ignores order', () => {
    expect(sameContent(content([['a', 1], ['b', 2]], ['b']), content([['b', 2], ['a', 1]], ['b']))).toBe(true);
    expect(sameContent(content([['a', 1]]), content([['a', 2]]))).toBe(false);
    expect(sameContent(content([['a', 1]]), content([['a', 1]], ['a']))).toBe(false);
  });
});

describe('routing: personal vs group list', () => {
  test('unlinked lists are local', () => {
    expect(listRoute(list('l'), PERSONAL)).toBe('local');
    expect(listRoute(list('l'))).toBe('local');
  });

  test('the personal household decides once it is known', () => {
    expect(listRoute(list('l', { shared: { listId: 'r', householdId: PERSONAL } }), PERSONAL)).toBe('personal');
    expect(listRoute(list('l', { shared: { listId: 'r', householdId: GROUP, personal: true } }), PERSONAL)).toBe('group');
  });

  test('before it is known, the stored flag decides (older group links have none)', () => {
    expect(listRoute(list('l', { shared: { listId: 'r', householdId: PERSONAL, personal: true } }))).toBe('personal');
    expect(listRoute(list('l', { shared: { listId: 'r', householdId: GROUP } }))).toBe('group');
  });
});

describe('planReconcile', () => {
  test('first login: same-named lists merge, new ones are created, missing ones are mirrored', () => {
    const result = plan({
      firstSync: true,
      lists: [list('local-1', { name: 'Wocheneinkauf ' }), list('local-2', { name: 'Party' })],
      remote: [remote('r-1', PERSONAL, 'wocheneinkauf'), remote('r-2', PERSONAL, 'Grillen'), remote('g-1', GROUP, 'Party')],
    });
    expect(result.merge).toEqual([{ localId: 'local-1', remoteId: 'r-1', householdId: PERSONAL }]);
    expect(result.create).toEqual(['local-2']);
    expect(result.mirror.map((item) => item.id)).toEqual(['r-2']);
    expect(result.removeLocal).toEqual([]);
  });

  test('later syncs do not merge by name (two lists may share a name)', () => {
    const result = plan({ lists: [list('local-1', { name: 'Party' })], remote: [remote('r-1', PERSONAL, 'Party')] });
    expect(result.merge).toEqual([]);
    expect(result.create).toEqual(['local-1']);
    expect(result.mirror.map((item) => item.id)).toEqual(['r-1']);
  });

  test('the untouched demo list is dropped when the account already has lists', () => {
    const result = plan({ firstSync: true, seedListId: 'seed', lists: [list('seed', { name: 'Wocheneinkauf' })], remote: [remote('r-1', PERSONAL, 'Einkauf')] });
    expect(result.removeLocal).toEqual(['seed']);
    expect(result.create).toEqual([]);
    expect(result.mirror.map((item) => item.id)).toEqual(['r-1']);
  });

  test('the demo list is uploaded into an empty account', () => {
    const result = plan({ firstSync: true, seedListId: 'seed', lists: [list('seed')], remote: [] });
    expect(result.create).toEqual(['seed']);
  });

  test('local deletes are sent only for lists still in the personal household', () => {
    const result = plan({
      pendingDeletes: ['r-1', 'g-1', 'gone'],
      remote: [remote('r-1'), remote('g-1', GROUP)],
    });
    expect(result.deleteRemote).toEqual(['r-1']);
    expect(result.mirror).toEqual([]);
  });

  test("another account's copies stay local, own copies find their list again (also group lists)", () => {
    const foreign = list('foreign', { origin: { userId: 'user-b', listId: 'rb' } });
    const own = list('own', { name: 'Umbenannt', origin: { userId: ME, listId: 'r-1' } });
    const group = list('group', { origin: { userId: ME, listId: 'g-1' } });
    const result = plan({ lists: [foreign, own, group], remote: [remote('r-1', PERSONAL, 'Alt'), remote('g-1', GROUP)] });
    expect(result.create).toEqual([]);
    expect(result.merge).toEqual([
      { localId: 'own', remoteId: 'r-1', householdId: PERSONAL },
      { localId: 'group', remoteId: 'g-1', householdId: GROUP },
    ]);
    expect(result.mirror).toEqual([]);
  });

  test('a first login never merges into a group list by name', () => {
    const result = plan({ firstSync: true, lists: [list('l', { name: 'Familie' })], remote: [remote('g-1', GROUP, 'Familie')] });
    expect(result.merge).toEqual([]);
    expect(result.create).toEqual(['l']);
  });

  test('a personal list deleted elsewhere disappears unless it has unsent changes', () => {
    const synced = { ...content([['milk_15', 1]]), name: 'clean', emoji: '🛒' };
    const clean = list('clean', { shared: { listId: 'r-1', householdId: PERSONAL, personal: true, base: synced } });
    const dirty = list('dirty', { ...content([['milk_15', 3]]), shared: { listId: 'r-2', householdId: PERSONAL, personal: true, base: { ...synced, name: 'dirty' } } });
    const result = plan({ lists: [clean, dirty], remote: [] });
    expect(result.removeLocal).toEqual(['clean']);
    expect(result.unlink).toEqual(['dirty']);
  });

  test('a group list that is gone (left or deleted) stays as a local copy', () => {
    const group = list('g', { shared: { listId: 'g-1', householdId: GROUP } });
    expect(plan({ lists: [group], remote: [] }).unlink).toEqual(['g']);
  });

  test('moves between personal and group are relinked, server renames applied', () => {
    const base = { ...content([['milk_15', 1]]), name: 'Alt', emoji: '🛒' };
    const moved = list('m', { shared: { listId: 'r-1', householdId: PERSONAL, personal: true, base: { ...base, name: 'm' } } });
    const renamed = list('Alt', { shared: { listId: 'r-2', householdId: PERSONAL, personal: true, base } });
    const result = plan({ lists: [moved, renamed], remote: [remote('r-1', GROUP, 'm'), remote('r-2', PERSONAL, 'Neu', '🎉')] });
    expect(result.relink).toEqual([{ localId: 'm', householdId: GROUP, personal: false }]);
    expect(result.rename).toEqual([{ localId: 'Alt', name: 'Neu', emoji: '🎉' }]);
  });

  test('a local rename not yet sent is not overwritten by the server name', () => {
    const base = { ...content([['milk_15', 1]]), name: 'Alt', emoji: '🛒' };
    const local = list('Lokal', { shared: { listId: 'r-1', householdId: PERSONAL, personal: true, base } });
    expect(plan({ lists: [local], remote: [remote('r-1', PERSONAL, 'Server')] }).rename).toEqual([]);
  });
});

describe('applyLocalPlan', () => {
  const makeList = (item: SharedList): CloudList => ({
    id: `local-${item.id}`,
    name: item.name,
    emoji: item.emoji,
    lines: [],
    checked: [],
    shared: { listId: item.id, householdId: item.householdId, personal: true },
  });

  test('removes, unlinks, relinks, renames and mirrors in one step', () => {
    const base = { ...content([['milk_15', 1]]), name: 'b', emoji: '🛒' };
    const lists = [
      list('a', { shared: { listId: 'r-a', householdId: PERSONAL, personal: true } }),
      list('b', { shared: { listId: 'r-b', householdId: PERSONAL, personal: true, base } }),
      list('c', { shared: { listId: 'r-c', householdId: GROUP } }),
      list('d', { shared: { listId: 'r-d', householdId: PERSONAL, personal: true } }),
    ];
    const result = applyLocalPlan(lists, {
      removeLocal: ['a'],
      unlink: ['c'],
      relink: [{ localId: 'd', householdId: GROUP, personal: false }],
      rename: [{ localId: 'b', name: 'Neu', emoji: '🎉' }],
      deleteRemote: [],
      merge: [],
      create: [],
      mirror: [remote('r-new', PERSONAL, 'Grillen')],
    }, makeList);
    expect(result.map((item) => item.id)).toEqual(['b', 'c', 'd', 'local-r-new']);
    expect(result[0]).toMatchObject({ name: 'Neu', emoji: '🎉', shared: { base: { name: 'Neu', emoji: '🎉' } } });
    expect(result[1].shared).toBeUndefined();
    expect(result[1].lines).toEqual(lists[2].lines);
    expect(result[2].shared).toMatchObject({ householdId: GROUP, personal: false });
  });

  test('an account list already on this device is not mirrored twice', () => {
    const lists = [list('a', { shared: { listId: 'r-a', householdId: PERSONAL, personal: true } })];
    const empty = { removeLocal: [], unlink: [], relink: [], rename: [], deleteRemote: [], merge: [], create: [] };
    expect(applyLocalPlan(lists, { ...empty, mirror: [remote('r-a')] }, makeList)).toHaveLength(1);
  });

  test('an empty plan keeps the same array', () => {
    const lists = [list('a')];
    const empty = { removeLocal: [], unlink: [], relink: [], rename: [], deleteRemote: ['x'], merge: [], create: ['a'], mirror: [] };
    expect(applyLocalPlan(lists, empty, makeList)).toBe(lists);
  });

  test('at least one (empty, local) list always remains', () => {
    const lists = [list('a', { shared: { listId: 'r-a', householdId: PERSONAL, personal: true } })];
    const result = applyLocalPlan(lists, { removeLocal: ['a'], unlink: [], relink: [], rename: [], deleteRemote: [], merge: [], create: [], mirror: [] }, makeList);
    expect(result).toHaveLength(1);
    expect(result[0].shared).toBeUndefined();
    expect(result[0].lines).toEqual([]);
  });
});

describe('sign-out (detachLists)', () => {
  test('keeps every list as a local copy that remembers its list and user', () => {
    const lists = [
      list('own', { shared: { listId: 'r-1', householdId: PERSONAL, personal: true, owner: ME } }),
      list('group', { shared: { listId: 'g-1', householdId: GROUP, owner: ME } }),
      list('legacy', { shared: { listId: 'g-2', householdId: GROUP } }),
      list('local'),
    ];
    const result = detachLists(lists);
    expect(result.every((item) => !item.shared)).toBe(true);
    expect(result.map((item) => item.lines)).toEqual(lists.map((item) => item.lines));
    expect(result[0].origin).toEqual({ userId: ME, listId: 'r-1' });
    expect(result[1].origin).toEqual({ userId: ME, listId: 'g-1' });
    // Ältere Verbindungen ohne Besitzer: bekannter Nutzer, sonst keine Herkunft.
    expect(result[2].origin).toBeUndefined();
    expect(detachLists([lists[2]], { userId: ME })[0].origin).toEqual({ userId: ME, listId: 'g-2' });
    expect(result[3]).toBe(lists[3]);
  });

  test('after deleting the account the copies belong to no account', () => {
    const result = detachLists([list('own', { shared: { listId: 'r-1', householdId: PERSONAL, personal: true, owner: ME } })], { forget: true });
    expect(result[0].origin).toBeUndefined();
    expect(result[0].shared).toBeUndefined();
  });
});

describe('server limits', () => {
  test('quantities, names, emojis and display names fit the table checks', () => {
    expect(clampQuantity(0)).toBe(1);
    expect(clampQuantity(250)).toBe(99);
    expect(serverListName('  ')).toBe('Liste');
    expect(serverListName('x'.repeat(60))).toHaveLength(40);
    expect(serverListEmoji('')).toBe('🛒');
    expect(displayNameFor('anna.muster@example.org')).toBe('anna.muster');
    expect(displayNameFor(undefined)).toBe('Ich');
  });
});
