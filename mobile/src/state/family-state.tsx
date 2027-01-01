import type { RealtimeChannel, Session } from '@supabase/supabase-js';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState as RNAppState } from 'react-native';

import {
  applyLocalPlan,
  applyPull,
  detachLists,
  displayNameFor,
  listRoute,
  mergeContents,
  planReconcile,
  sameContent,
  serverListEmoji,
  serverListName,
  type ListContent,
  type SyncBase,
} from '@/lib/cloud-lists';
import {
  createHousehold,
  createSharedList,
  deleteMyAccount,
  deleteSharedList,
  ensurePersonalHousehold,
  isReadOnlyList,
  joinHousehold,
  leaveHousehold,
  loadHouseholdLimits,
  loadHouseholds,
  loadSharedItems,
  loadSharedLists,
  moveSharedList,
  pushListChanges,
  removalsOnly,
  renameSharedList,
  type Household,
  type HouseholdKind,
  type HouseholdLimit,
  type Member,
  type SharedList,
} from '@/lib/family';
import { releasePurchaseAccount } from '@/lib/plus-purchases';
import { supabase } from '@/lib/supabase';
import { isUntouchedSeed, useAppState, type ShoppingList } from '@/state/app-state';

type ItemMeta = Record<string, { addedBy: string | null; checkedBy: string | null }>;
export type SyncStatus = { syncedAt?: string; error?: boolean };

// Nach einem Fehler (z. B. offline) wird es nach dieser Zeit erneut versucht.
const RETRY_MS = 15_000;

type FamilyState = {
  available: boolean;
  session: Session | null;
  authReady: boolean;
  // Nur Gruppen; der persönliche Haushalt („Meine Körbe“) erscheint nie als Gruppe.
  households: Household[];
  members: Member[];
  sharedLists: SharedList[];
  // Grenzen je Gruppe (my_household_limits); leer, solange unbekannt oder ohne die Server-Funktion.
  limits: Record<string, HouseholdLimit>;
  confirmedGroupsWithoutPlus: boolean;
  // Gruppenliste ohne Plus, die nicht die Live-Liste ist: nur lesen.
  isReadOnly: (list: Pick<ShoppingList, 'shared'>) => boolean;
  loading: boolean;
  // ID des persönlichen Haushalts, sobald angemeldet und geladen.
  personalHouseholdId?: string;
  // Zuletzt erfolgreich abgeglichen bzw. Fehler, je Server-Liste.
  syncStatus: Record<string, SyncStatus>;
  itemMeta: Record<string, ItemMeta>;
  memberName: (userId: string | null | undefined) => string | undefined;
  refresh: () => Promise<void>;
  sendCode: (email: string) => Promise<void>;
  verifyCode: (email: string, code: string) => Promise<void>;
  signInWithPassword: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  deleteAccount: () => Promise<void>;
  createGroup: (name: string, kind: HouseholdKind, emoji: string, displayName: string) => Promise<string>;
  joinGroup: (code: string, displayName: string) => Promise<string>;
  leaveGroup: (householdId: string) => Promise<void>;
  createGroupBasket: (householdId: string, name: string, requestId: string) => Promise<void>;
  shareListWithGroup: (list: ShoppingList, householdId: string) => Promise<void>;
  openSharedList: (shared: SharedList) => Promise<void>;
};

const FamilyContext = createContext<FamilyState | null>(null);

const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
const contentOf = (list: ListContent): ListContent => ({ lines: list.lines, checked: list.checked });
const emptyBase = (name: string, emoji: string): SyncBase => ({ lines: [], checked: [], name, emoji });

// Konto und Listen: Gruppenlisten wie bisher, dazu die eigenen Listen im persönlichen Haushalt.
// Angemeldet gehen alle Änderungen an Listen ins Konto (App und Website sehen dasselbe);
// abgemeldet bleibt alles auf dem Gerät.
export function FamilyProvider({ children }: { children: ReactNode }) {
  const { lists, pendingCloudDeletes, cloudMigrated, listsReady, createList, updateCloud: updateCloudState, setActiveList } = useAppState();
  // Stabile Hülle, damit Abgleich-Effekte nicht bei jedem Rendern neu starten.
  const updateCloudRef = useRef(updateCloudState);
  useEffect(() => {
    updateCloudRef.current = updateCloudState;
  }, [updateCloudState]);
  const updateCloud = useCallback((change: Parameters<typeof updateCloudState>[0]) => updateCloudRef.current(change), []);
  const [session, setSession] = useState<Session | null>(null);
  const authSession = useRef<Session | null>(null);
  const signedInUser = useRef<string | undefined>(undefined);
  // true, sobald feststeht, ob jemand angemeldet ist.
  const [authReady, setAuthReady] = useState(!supabase);
  const [households, setHouseholds] = useState<Household[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [sharedLists, setSharedLists] = useState<SharedList[]>([]);
  // Nutzer, fuer den die Gruppen zuletzt geladen wurden.
  const [loadedFor, setLoadedFor] = useState<string | undefined>();
  const [personal, setPersonal] = useState<{ userId: string; id: string } | undefined>();
  const [syncStatus, setSyncStatus] = useState<Record<string, SyncStatus>>({});
  const [itemMeta, setItemMeta] = useState<Record<string, ItemMeta>>({});
  const [limits, setLimits] = useState<{ userId?: string; value: Record<string, HouseholdLimit> }>({ value: {} });
  const [groupsWithoutPlusFor, setGroupsWithoutPlusFor] = useState<Session>();
  const groupLoads = useRef({ started: 0, applied: 0 });
  // Erhöht sich nach Fehlern bzw. beim Wechsel in den Vordergrund: erneut versuchen.
  const [retryTick, setRetryTick] = useState(0);
  const listsRef = useRef(lists);
  const readyRef = useRef(listsReady);
  const pendingRef = useRef(pendingCloudDeletes);
  const migratedRef = useRef(cloudMigrated);
  const pushing = useRef(new Set<string>());
  // Alle Server-Listen des letzten Ladens (für gelöschte Listen im Live-Kanal).
  const remoteIds = useRef(new Set<string>());
  const reconciling = useRef<{ running: boolean; again: boolean }>({ running: false, again: false });
  useEffect(() => {
    listsRef.current = lists;
    readyRef.current = listsReady;
    pendingRef.current = pendingCloudDeletes;
    migratedRef.current = cloudMigrated;
  }, [lists, listsReady, pendingCloudDeletes, cloudMigrated]);

  const userId = session?.user.id;
  const personalId = personal && personal.userId === userId ? personal.id : undefined;
  const personalRef = useRef<{ userId?: string; id?: string }>({});
  useEffect(() => {
    personalRef.current = { userId, id: personalId };
  }, [userId, personalId]);

  // Abgemeldet (auch abgelaufene oder anderswo beendete Sitzung), aber noch verbundene Listen:
  // Sie bleiben als Kopie auf dem Gerät und merken sich ihre Herkunft (siehe detachLists).
  // Nach dem Löschen des Kontos gehören sie keinem Konto mehr.
  const forgetOrigin = useRef(false);
  const linkedWhileSignedOut = authReady && !userId && listsReady && lists.some((list) => list.shared);
  useEffect(() => {
    if (userId) forgetOrigin.current = false;
  }, [userId]);
  useEffect(() => {
    if (!linkedWhileSignedOut) return;
    const forget = forgetOrigin.current;
    updateCloud((state) => ({
      ...state,
      lists: detachLists(state.lists, { forget }),
      pendingCloudDeletes: forget ? [] : state.pendingCloudDeletes,
    }));
  }, [linkedWhileSignedOut, updateCloud]);

  // Höchstens ein geplanter neuer Versuch zur Zeit, egal wie viele Aufrufe scheitern.
  const retryTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const retryLater = useCallback(() => {
    if (retryTimer.current) return;
    retryTimer.current = setTimeout(() => {
      retryTimer.current = undefined;
      setRetryTick((tick) => tick + 1);
    }, RETRY_MS);
  }, []);
  useEffect(() => () => clearTimeout(retryTimer.current), []);
  const markSynced = useCallback((listId: string) => {
    setSyncStatus((current) => ({ ...current, [listId]: { syncedAt: new Date().toISOString() } }));
  }, []);
  const markFailed = useCallback((listId: string) => {
    setSyncStatus((current) => ({ ...current, [listId]: { ...current[listId], error: true } }));
  }, []);

  useEffect(() => {
    if (!supabase) return;
    const { data } = supabase.auth.onAuthStateChange((event, next) => {
      if (event === 'SIGNED_OUT') releasePurchaseAccount();
      if (authSession.current !== next) {
        groupLoads.current.started++;
        setGroupsWithoutPlusFor(undefined);
      }
      authSession.current = next;
      signedInUser.current = next?.user.id;
      setSession(next);
      setAuthReady(true);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  // Eigene Listen mit dem Konto abgleichen (nach dem Laden der Server-Listen). Ein weiterer Lauf
  // geht über reconcileRef, weil sich ein useCallback für den React Compiler nicht selbst aufrufen darf.
  const reconcileRef = useRef<(remote: SharedList[]) => Promise<void>>(async () => undefined);
  const reconcile = useCallback(async (remote: SharedList[]) => {
    const { userId: uid, id: pid } = personalRef.current;
    // Erst mit den gespeicherten Listen abgleichen, nie mit dem Startzustand.
    if (!uid || !pid || !readyRef.current) return;
    if (reconciling.current.running) {
      reconciling.current.again = true;
      return;
    }
    reconciling.current = { running: true, again: false };
    let failed = false;
    // Zwischendurch abgemeldet: nichts mehr mit diesem Konto verbinden.
    const signedIn = () => personalRef.current.userId === uid && personalRef.current.id === pid;
    // Aufräumen wie in einem finally-Block, auch nach einem unerwarteten Fehler (als .finally(),
    // weil der React Compiler try/finally nicht optimiert).
    const finish = () => {
      const again = reconciling.current.again;
      reconciling.current = { running: false, again: false };
      if (failed) retryLater();
      if (again) void loadSharedLists().then((next) => reconcileRef.current(next)).catch(() => undefined);
    };
    const steps = async () => {
      const current = listsRef.current;
      // Erstes Anmelden auf diesem Gerät: Listen des Geräts mit gleichnamigen Konto-Listen zusammenführen.
      const firstSync = !migratedRef.current.includes(uid);
      const finalPlan = planReconcile({
        lists: current,
        remote,
        personalId: pid,
        userId: uid,
        pendingDeletes: pendingRef.current,
        firstSync,
        seedListId: current.find(isUntouchedSeed)?.id,
      });

      // 1. Lokale Schritte in einem Zug (fehlende Konto-Listen anlegen, Gelöschtes entfernen …).
      updateCloud((state) => ({
        ...state,
        lists: applyLocalPlan(state.lists, finalPlan, (list) => ({
          id: newId(),
          name: list.name,
          emoji: list.emoji,
          lines: [],
          checked: [],
          createdAt: new Date().toISOString(),
          // Leere Basis: Änderungen vor dem ersten Laden bleiben beim Zusammenführen erhalten.
          shared: { listId: list.id, householdId: list.householdId, personal: true, owner: uid, base: emptyBase(list.name, list.emoji) },
        })),
      }));

      // 2. Lokal gelöschte eigene Listen im Konto löschen; Erledigtes aus der Warteschlange nehmen.
      const done = new Set(pendingRef.current.filter((id) => !finalPlan.deleteRemote.includes(id)));
      for (const id of finalPlan.deleteRemote) {
        try {
          await deleteSharedList(id);
          done.add(id);
        } catch {
          failed = true;
        }
      }
      if (done.size) updateCloud((state) => ({ ...state, pendingCloudDeletes: state.pendingCloudDeletes.filter((id) => !done.has(id)) }));

      // 3. Gleichnamige bzw. zugehörige Listen zusammenführen (größere Menge, abgehakt bleibt).
      for (const { localId, remoteId, householdId } of finalPlan.merge) {
        try {
          const items = await loadSharedItems(remoteId);
          const remoteContent: ListContent = {
            lines: items.map(({ productId, quantity }) => ({ productId, quantity })),
            checked: items.filter((item) => item.checked).map((item) => item.productId),
          };
          const target = remote.find((list) => list.id === remoteId);
          updateCloud((state) => ({
            ...state,
            lists: state.lists.map((list) => {
              if (list.id !== localId || list.shared || !signedIn()) return list;
              const merged = mergeContents(list, remoteContent);
              const { origin: _origin, ...rest } = list;
              return {
                ...rest,
                ...merged,
                // Basis = Server-Stand; die Unterschiede lädt der normale Abgleich hoch.
                shared: {
                  listId: remoteId,
                  householdId,
                  personal: householdId === pid,
                  owner: uid,
                  base: { ...remoteContent, name: target?.name ?? list.name, emoji: target?.emoji ?? list.emoji },
                },
              };
            }),
          }));
        } catch {
          failed = true;
        }
      }

      // 4. Neue lokale Listen im Konto anlegen; die Artikel lädt danach der normale Abgleich hoch.
      // Noch gewollt = weiter angemeldet und lokal noch ohne Konto-Liste (außerhalb von try für den Compiler).
      const stillWanted = (localId: string) => signedIn() && listsRef.current.some((item) => item.id === localId && !item.shared);
      for (const localId of finalPlan.create) {
        const list = listsRef.current.find((item) => item.id === localId);
        if (!list || list.shared) continue;
        try {
          const name = serverListName(list.name);
          const emoji = serverListEmoji(list.emoji);
          const remoteId = await createSharedList(pid, name, emoji);
          // Während des Anlegens gelöscht oder abgemeldet: im Konto wieder entfernen.
          if (!stillWanted(localId)) {
            if (signedIn()) await deleteSharedList(remoteId).catch(() => undefined);
            continue;
          }
          updateCloud((state) => ({
            ...state,
            lists: state.lists.map((item) => {
              if (item.id !== localId || item.shared || !signedIn()) return item;
              const { origin: _origin, ...rest } = item;
              return { ...rest, shared: { listId: remoteId, householdId: pid, personal: true, owner: uid, base: emptyBase(name, emoji) } };
            }),
          }));
        } catch {
          failed = true;
        }
      }

      if (!failed && signedIn()) {
        updateCloud((state) => (state.cloudMigrated.includes(uid) ? state : { ...state, cloudMigrated: [...state.cloudMigrated, uid] }));
      }
    };
    await steps().finally(finish);
  }, [updateCloud, retryLater]);
  useEffect(() => {
    reconcileRef.current = reconcile;
  }, [reconcile]);

  const refresh = useCallback(async () => {
    if (!supabase || !session || session !== authSession.current) return;
    const loadId = ++groupLoads.current.started;
    setGroupsWithoutPlusFor(undefined);
    const [groups, shared] = await Promise.all([loadHouseholds(), loadSharedLists()]);
    // Ein älterer Start-/Live-Abgleich darf den Stand nach einem Beitritt nicht überschreiben.
    if (session !== authSession.current || loadId < groupLoads.current.applied) return;
    groupLoads.current.applied = loadId;
    remoteIds.current = new Set(shared.map((list) => list.id));
    setHouseholds(groups.households);
    setMembers(groups.members);
    setSharedLists(shared);
    setLoadedFor(session.user.id);
    void loadHouseholdLimits(session.access_token).then((result) => {
      if (!result || session !== authSession.current || loadId !== groupLoads.current.applied) return;
      setLimits({ userId: session.user.id, value: result.value });
      const visibleGroups = groups.households.filter((household) => household.kind !== 'privat');
      if (RNAppState.currentState === 'active' && loadId === groupLoads.current.started && result.allWithoutPlus
        && visibleGroups.length === Object.keys(result.value).length
        && visibleGroups.every(({ id }) => result.value[id]?.plus === false)) {
        setGroupsWithoutPlusFor(session);
      }
    });
    await reconcile(shared);
  }, [session, reconcile]);

  // Persönlichen Haushalt holen (einmal je Anmeldung; bei Fehler später erneut).
  useEffect(() => {
    if (!supabase || !userId || personalId) return;
    let active = true;
    ensurePersonalHousehold(displayNameFor(session?.user.email))
      .then((id) => {
        if (active) setPersonal({ userId, id });
      })
      .catch(() => {
        if (active) retryLater();
      });
    return () => {
      active = false;
    };
  }, [userId, personalId, session?.user.email, retryTick, retryLater]);

  // Gruppen und Listen laden; sobald der persönliche Haushalt bekannt ist, auch abgleichen.
  // Nach Fehlern (retryTick) erneut, z. B. wenn eine Liste inzwischen im Konto gelöscht wurde.
  useEffect(() => {
    if (!supabase || !userId) return;
    void refresh().catch(() => {
      setLoadedFor(userId);
      retryLater();
    });
  }, [userId, personalId, listsReady, retryTick, refresh, retryLater]);

  // Neue, gelöschte oder umbenannte Listen (z. B. auf der Website) live übernehmen.
  useEffect(() => {
    if (!supabase || !userId) return;
    const db = supabase;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const later = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => void refresh().catch(() => undefined), 500);
    };
    const channel = db
      .channel(`lists-of-${userId}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'shared_lists' }, later)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'shared_lists' }, later)
      // Gelöschte Zeilen kommen ohne Rechteprüfung bei allen an: nur bekannte Listen beachten.
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'shared_lists' }, (payload) => {
        const id = (payload.old as { id?: string }).id;
        if (id && (remoteIds.current.has(id) || listsRef.current.some((list) => list.shared?.listId === id))) later();
      })
      .subscribe();
    // Im Vordergrund: alles neu laden und Liegengebliebenes senden.
    const appState = RNAppState.addEventListener('change', (state) => {
      groupLoads.current.started++;
      setGroupsWithoutPlusFor(undefined);
      if (state === 'active') setRetryTick((tick) => tick + 1);
    });
    return () => {
      if (timer) clearTimeout(timer);
      db.removeChannel(channel);
      appState.remove();
    };
  }, [userId, refresh]);

  // Lokal neue Listen oder gelöschte eigene Listen: kurz warten, dann mit dem Konto abgleichen.
  const needsReconcile = Boolean(personalId) && listsReady && (
    pendingCloudDeletes.length > 0
    || lists.some((list) => !list.shared && (!list.origin || list.origin.userId === userId))
  );
  useEffect(() => {
    if (!needsReconcile) return;
    const timer = setTimeout(() => void refresh().catch(() => retryLater()), 600);
    return () => clearTimeout(timer);
  }, [needsReconcile, lists, pendingCloudDeletes, refresh, retryLater]);

  // Stand einer Server-Liste laden und lokal einarbeiten (lokale, noch nicht hochgeladene
  // Änderungen bleiben erhalten).
  const pull = useCallback(
    async (sharedListId: string) => {
      if (!listsRef.current.some((list) => list.shared?.listId === sharedListId)) return;
      try {
        const items = await loadSharedItems(sharedListId);
        const remote: ListContent = {
          lines: items.map(({ productId, quantity }) => ({ productId, quantity })),
          checked: items.filter((item) => item.checked).map((item) => item.productId),
        };
        updateCloud((state) => {
          const lists = state.lists.map((list) => (list.shared?.listId === sharedListId ? applyPull(list, remote) : list));
          return lists.every((list, index) => list === state.lists[index]) ? state : { ...state, lists };
        });
        setItemMeta((current) => ({
          ...current,
          [sharedListId]: Object.fromEntries(items.map((item) => [item.productId, { addedBy: item.addedBy, checkedBy: item.checkedBy }])),
        }));
        markSynced(sharedListId);
      } catch {
        markFailed(sharedListId);
      }
    },
    [updateCloud, markSynced, markFailed],
  );

  const sharedIds = session
    ? lists
        .map((list) => list.shared?.listId)
        .filter((id): id is string => Boolean(id))
        .sort()
        .join(',')
    : '';

  // Live-Abgleich: bei jeder Aenderung auf dem Server die Liste neu laden.
  useEffect(() => {
    if (!supabase || !sharedIds) return;
    const db = supabase;
    const ids = sharedIds.split(',');
    const channels: RealtimeChannel[] = ids.map((id) =>
      db
        .channel(`shared-list-${id}`)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'shared_list_items', filter: `list_id=eq.${id}` }, () => pull(id))
        .subscribe(),
    );
    // Geloeschte Zeilen lassen sich nicht filtern; sie tragen aber die list_id.
    channels.push(
      db
        .channel('shared-list-deletes')
        .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'shared_list_items' }, (payload) => {
          const listId = (payload.old as { list_id?: string }).list_id;
          if (listId && ids.includes(listId)) pull(listId);
        })
        .subscribe(),
    );
    ids.forEach((id) => pull(id));
    // Nach dem Wechsel in den Vordergrund verpasste Aenderungen nachholen.
    const appState = RNAppState.addEventListener('change', (state) => {
      if (state === 'active') ids.forEach((id) => pull(id));
    });
    return () => {
      channels.forEach((channel) => db.removeChannel(channel));
      appState.remove();
    };
  }, [sharedIds, pull]);

  // Lokale Änderungen kurz sammeln und hochladen: Artikel als Unterschied zum letzten
  // abgeglichenen Stand, Name und Emoji direkt. Scheitert es (offline), bleibt der Unterschied
  // stehen und wird später erneut gesendet; es geht nichts verloren.
  useEffect(() => {
    if (!session) return;
    const groupLimits = limits.userId === session.user.id ? limits.value : {};
    const timer = setTimeout(() => {
      for (const list of lists) {
        const link = list.shared;
        const base = link?.base;
        if (!link || !base || pushing.current.has(link.listId)) continue;
        // Nur-lesen-Liste (Gruppe ohne Plus): nur Entfernen senden, sonst lehnt der Server ab.
        const target = isReadOnlyList(groupLimits[link.householdId], link.listId) ? removalsOnly(base, list) : contentOf(list);
        const contentChanged = !sameContent(base, target);
        const metaChanged = base.name !== list.name || base.emoji !== list.emoji;
        if (!contentChanged && !metaChanged) continue;
        const listId = link.listId;
        const after: SyncBase = { ...target, name: list.name, emoji: list.emoji };
        pushing.current.add(listId);
        (async () => {
          if (contentChanged) await pushListChanges(listId, base, after);
          if (metaChanged) await renameSharedList(listId, after.name, after.emoji);
        })()
          .then(() => {
            // Hat ein Laden die Basis inzwischen ersetzt, bleibt sie; Unterschiede werden dann
            // einfach noch einmal gesendet (gleiche Werte, unschädlich).
            updateCloud((state) => ({
              ...state,
              lists: state.lists.map((item) =>
                item.shared?.listId === listId && item.shared.base === base ? { ...item, shared: { ...item.shared, base: after } } : item,
              ),
            }));
            markSynced(listId);
          })
          .catch(() => {
            markFailed(listId);
            retryLater();
          })
          .finally(() => pushing.current.delete(listId));
      }
    }, 400);
    return () => clearTimeout(timer);
  }, [lists, session, limits, retryTick, updateCloud, markSynced, markFailed, retryLater]);

  const groupHouseholds = households.filter((household) => household.kind !== 'privat');
  const groupIds = new Set(groupHouseholds.map((household) => household.id));
  const current = loadedFor && loadedFor === userId;
  const currentLimits = userId && limits.userId === userId ? limits.value : {};

  const openSharedList = async (shared: SharedList) => {
    const existing = listsRef.current.find((list) => list.shared?.listId === shared.id);
    if (existing) {
      setActiveList(existing.id);
      return;
    }
    // Leere lokale Liste anlegen; der Live-Abgleich laedt danach die Artikel.
    createList(shared.name, shared.emoji, [], {
      listId: shared.id,
      householdId: shared.householdId,
      personal: false,
      owner: userId,
      base: emptyBase(shared.name, shared.emoji),
    });
  };

  const value: FamilyState = {
    available: supabase !== null,
    session,
    authReady,
    // Nach dem Abmelden keine Gruppen des vorherigen Kontos zeigen; nie den persönlichen Haushalt.
    households: current ? groupHouseholds : [],
    members: current ? members.filter((member) => groupIds.has(member.householdId)) : [],
    sharedLists: current ? sharedLists.filter((list) => groupIds.has(list.householdId)) : [],
    limits: currentLimits,
    confirmedGroupsWithoutPlus: authReady && session !== null && groupsWithoutPlusFor === session,
    isReadOnly: (list) => Boolean(list.shared && isReadOnlyList(currentLimits[list.shared.householdId], list.shared.listId)),
    loading: Boolean(userId) && loadedFor !== userId,
    personalHouseholdId: personalId,
    syncStatus,
    itemMeta,
    memberName: (id) => (current ? members : []).find((member) => member.userId === id)?.displayName,
    refresh,
    sendCode: async (email) => {
      if (!supabase) throw new Error('not configured');
      const { error } = await supabase.auth.signInWithOtp({ email: email.trim(), options: { shouldCreateUser: true } });
      if (error) throw error;
    },
    signInWithPassword: async (email, password) => {
      if (!supabase) throw new Error('not configured');
      const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (error || !data.session) throw new Error('sign-in failed');
    },
    verifyCode: async (email, code) => {
      if (!supabase) throw new Error('not configured');
      const { error } = await supabase.auth.verifyOtp({ email: email.trim(), token: code.trim(), type: 'email' });
      if (error) throw error;
    },
    // Die Listen behält das Gerät (siehe Abmelde-Effekt oben).
    signOut: async () => {
      await supabase?.auth.signOut();
    },
    deleteAccount: async () => {
      await deleteMyAccount();
      // Das Konto und seine Listen sind weg; die Kopien auf dem Gerät gehören keinem Konto mehr.
      forgetOrigin.current = true;
      await supabase?.auth.signOut({ scope: 'local' });
    },
    createGroup: async (name, kind, emoji, displayName) => {
      const id = await createHousehold(name, kind, emoji, displayName);
      await refresh();
      return id;
    },
    joinGroup: async (code, displayName) => {
      const id = await joinHousehold(code, displayName);
      await refresh();
      return id;
    },
    leaveGroup: async (householdId) => {
      await leaveHousehold(householdId);
      // Gruppenlisten bleiben als eigene Listen (angemeldet: im Konto) erhalten.
      updateCloud((state) => ({
        ...state,
        lists: state.lists.map((list) => {
          if (list.shared?.householdId !== householdId) return list;
          const { shared: _shared, ...rest } = list;
          return rest;
        }),
      }));
      await refresh();
    },
    createGroupBasket: async (householdId, name, requestId) => {
      if (!userId || !current || !groupIds.has(householdId)) throw new Error('not authenticated');
      const basketName = serverListName(name);
      const emoji = '🛒';
      const id = await createSharedList(householdId, basketName, emoji, requestId);
      if (signedInUser.current !== userId) throw new Error('not authenticated');
      const basket = { id, name: basketName, emoji, householdId };
      await openSharedList(basket);
      // Ein Ladefehler nach dem Speichern löst keinen zweiten Schreibversuch aus.
      setSharedLists((existing) => existing.some((list) => list.id === id) ? existing : [...existing, basket]);
      void refresh().catch(retryLater);
    },
    shareListWithGroup: async (list, householdId) => {
      if (list.shared && listRoute(list, personalId) === 'personal') {
        // Eigene Konto-Liste: in die Gruppe verschieben, Artikel bleiben, keine Kopie.
        await moveSharedList(list.shared.listId, householdId);
        const listId = list.shared.listId;
        updateCloud((state) => ({
          ...state,
          lists: state.lists.map((item) => (item.shared?.listId === listId ? { ...item, shared: { ...item.shared, householdId, personal: false } } : item)),
        }));
      } else {
        // Neue Gruppenliste; die Artikel lädt danach der normale Abgleich hoch.
        const name = serverListName(list.name);
        const emoji = serverListEmoji(list.emoji);
        const sharedId = await createSharedList(householdId, name, emoji);
        updateCloud((state) => ({
          ...state,
          lists: state.lists.map((item) => {
            if (item.id !== list.id) return item;
            const { origin: _origin, ...rest } = item;
            return { ...rest, shared: { listId: sharedId, householdId, personal: false, owner: userId, base: emptyBase(name, emoji) } };
          }),
        }));
      }
      await refresh();
    },
    openSharedList,
  };

  return <FamilyContext.Provider value={value}>{children}</FamilyContext.Provider>;
}

export function useFamily(): FamilyState {
  const context = useContext(FamilyContext);
  if (!context) {
    throw new Error('useFamily muss innerhalb von FamilyProvider genutzt werden.');
  }
  return context;
}
