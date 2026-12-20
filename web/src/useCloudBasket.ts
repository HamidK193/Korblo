import { useEffect, useMemo, useRef, useState } from "react";
import type { Cart } from "./comparison";
import type { GroceryProduct } from "./data";
import { persistCart, persistReplacedCart, readInitialCart, readReplacedCart, readSharedCart, readStoredCart, sameCart } from "./cartShare";
import { catalogArticleId, fromListProductId, indexProducts, isTypeId } from "./listIds";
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
  type ListItem,
  type ListLink
} from "./listSync";
import {
  GROUP_KINDS,
  copyListForShopping,
  LIST_NAME_MAX,
  isPlusRequiredError,
  isRelevantListChange,
  openAccountLists,
  usableLists,
  personalDisplayName,
  type GroupKind,
  type HouseholdLimits,
  type InvitePreview,
  type ListService,
  type Member,
  type Overview,
  type SharedList
} from "./cloudLists";
import { authorsOf, otherAuthor, otherMembers, type ItemAuthors } from "./together";

// Korb der Website: abgemeldet im Browser (wie bisher), angemeldet die Liste aus dem Konto (wie in der App).
// Änderungen gehen kurz verzögert an den Server; Änderungen aus der App kommen live (Realtime) und beim
// Zurückkehren in den Tab. Beim Abmelden bleibt eine Kopie im Browser.

export const LIST_LINK_STORAGE_KEY = "preisfuchs-list-link-v1";
const PUSH_DELAY_MS = 400;
const RETRY_DELAY_MS = 15_000;
const FOCUS_THROTTLE_MS = 2_000;

export type BasketMode = "local" | "connecting" | "list";
export type SyncStatus = "saved" | "saving" | "offline";
export type AccountState = { personalId: string | null; personalUnavailable: boolean; overview: Overview };

export const NOTE_NO_PERSONAL_LISTS = "Deine Körbe aus der App kommen bald auch hierher. Bis dahin bleibt dein Korb in diesem Browser.";
// Gruppenliste ohne Plus (nicht die älteste der Gruppe): Hinzufügen und Ändern lehnt der Server ab.
export const NOTE_READ_ONLY = "Dieser Korb ist ohne Plus nur lesbar. Entfernen geht, Hinzufügen und Ändern nicht.";
const NOTE_CONNECT_FAILED = "Deine Körbe konnten gerade nicht geladen werden. Dein Korb bleibt vorerst in diesem Browser.";

export type CloudBasket = {
  mode: BasketMode;
  // Angezeigter Korb (Korb-IDs der Website → Menge).
  cart: Cart;
  updateCart: (update: (cart: Cart) => Cart) => void;
  // Nachgeladene Listenartikel aus der App (ohne Preise).
  extraProducts: GroceryProduct[];
  // Artikel, die nur in diesem Browser liegen (nicht abgleichbar).
  localOnlyIds: ReadonlySet<string>;
  // Offene Listenartikel, die die Website nicht kennt („Artikel aus der App“).
  unresolved: ListItem[];
  removeUnresolved: (productId: string) => void;
  // In der App abgehakt (nur Anzeige), mit Produkt, falls bekannt; by: Name, wenn jemand anderes abgehakt hat.
  checked: Array<{ item: ListItem; product?: GroceryProduct; by?: string }>;
  status: SyncStatus;
  syncedAt: number | null;
  note: string;
  account: AccountState | null;
  activeList: SharedList | null;
  // Angemeldet: eigene Nutzer-ID.
  userId: string | null;
  // Geteilter Korb: die anderen Mitglieder der Gruppe (sonst leer).
  others: Member[];
  // Offene Artikel, die jemand anderes hinzugefügt hat: Korb-ID → Name („von Anna“).
  byOthers: ReadonlyMap<string, string>;
  selectList: (listId: string | null) => Promise<boolean>;
  copyForShopping: (listId: string) => Promise<string | undefined>;
  // Geteilter Korb aus einem Link, während man angemeldet ist.
  sharedOffer: Cart | null;
  acceptShared: () => void;
  dismissShared: () => void;
  // Abgemeldet: eigener Korb, den ein geöffneter Link ersetzt hat (zurückholen, zusammenführen oder verwerfen).
  replacedCart: Cart | null;
  restoreReplaced: (merge: boolean) => void;
  dismissReplaced: () => void;
  previewInvite: (code: string) => Promise<InvitePreview | undefined>;
  joinGroup: (code: string, displayName: string) => Promise<string>;
  refreshOverview: () => Promise<Overview | undefined>;
  createGroup: (name: string, kind: GroupKind, displayName: string) => Promise<string>;
  // Neue Liste (eigene oder in einer Gruppe); wird danach im Korb geöffnet.
  createList: (name: string, emoji: string, householdId: string, requestId?: string) => Promise<SharedList>;
  renameList: (listId: string, name: string, emoji: string) => Promise<void>;
  // Plus-Grenzen je Gruppe (my_household_limits); null = unbekannt (abgemeldet, Server ohne Funktion, Fehler).
  limits: HouseholdLimits | null;
  // Gruppen-Tab: Einladungen per Adresse und Artikelzahlen der Listen (ohne Konto: leer).
  groupApi: Pick<ListService, "inviteByEmail" | "loadMyInvites" | "declineInvite" | "loadGroupInvites" | "revokeInvite" | "loadListCounts"> | null;
  // Die letzte eigene Liste bleibt (sie ist der Korb, wenn keine andere offen ist).
  deleteList: (listId: string) => Promise<void>;
  createInvite: (householdId: string) => Promise<string>;
  // Eigene Liste in eine Gruppe verschieben: alle Mitglieder sehen und bearbeiten sie live.
  moveList: (listId: string, householdId: string) => Promise<void>;
  // Als letztes Mitglied: Listen der Gruppe vorher zu den eigenen Listen holen (sonst gelöscht).
  leaveGroup: (householdId: string, keepLists: boolean) => Promise<void>;
  // Offene Änderungen sofort senden (vor dem Abmelden).
  flush: () => Promise<void>;
  // Nach dem Löschen des Kontos: Herkunft der Kopie vergessen.
  forgetLink: () => void;
};

function readLink() {
  try {
    return readListLink(window.localStorage.getItem(LIST_LINK_STORAGE_KEY));
  } catch {
    return null;
  }
}

function writeLink(link: ListLink | null) {
  try {
    if (link) window.localStorage.setItem(LIST_LINK_STORAGE_KEY, JSON.stringify(link));
    else window.localStorage.removeItem(LIST_LINK_STORAGE_KEY);
  } catch {
    // Ohne Speicher gibt es nur keine Kopie für später.
  }
}

function removeSharedParam() {
  const url = new URL(window.location.href);
  if (!url.searchParams.has("cart")) return;
  url.searchParams.delete("cart");
  window.history.replaceState(window.history.state, "", url);
}

function maxCart(left: Cart, right: Cart): Cart {
  const result = { ...left };
  for (const [id, quantity] of Object.entries(right)) result[id] = Math.max(result[id] ?? 0, quantity);
  return result;
}

export function useCloudBasket(input: {
  service: ListService | null;
  user: { id: string; email: string | null } | null;
  authReady: boolean;
  products: GroceryProduct[];
  productsReady: boolean;
}): CloudBasket {
  const { service, user, authReady, products, productsReady } = input;
  const userId = user?.id ?? null;
  const email = user?.email ?? null;

  const [browserCart, setBrowserCart] = useState<Cart>(readInitialCart);
  // Korb vor einem geteilten Link (der Link ersetzt abgemeldet den Korb, angemeldet wird er angeboten).
  // Im State gelesen (nicht im Ref-Initialisierer): StrictMode verwirft sonst den Wert beim doppelten Rendern.
  const [cartBeforeShare] = useState<Cart | null>(() => (readSharedCart() ? readStoredCart() : null));
  const storedAtStart = useRef<Cart | null>(cartBeforeShare);
  const [sharedOffer, setSharedOffer] = useState<Cart | null>(() => {
    const shared = readSharedCart();
    return shared && Object.keys(shared).length ? shared : null;
  });
  const [replacedCart, setReplacedCart] = useState<Cart | null>(() => (readSharedCart() ? null : readReplacedCart()));
  const [mode, setMode] = useState<BasketMode>("local");
  const [account, setAccount] = useState<AccountState | null>(null);
  const [activeListId, setActiveListId] = useState<string | null>(null);
  const [items, setItems] = useState<ListItem[]>([]);
  const [base, setBase] = useState<ListItem[]>([]);
  const [localOnly, setLocalOnly] = useState<Cart>({});
  const [preferred, setPreferred] = useState<Map<string, string>>(() => new Map());
  const [extraProducts, setExtraProducts] = useState<GroceryProduct[]>([]);
  const [status, setStatus] = useState<SyncStatus>("saved");
  // Letzter erfolgreicher Abgleich mit dem Server (für „synchronisiert HH:MM“ wie in der App).
  const [syncedAt, setSyncedAt] = useState<number | null>(null);
  const [note, setNote] = useState("");
  const [connectAttempt, setConnectAttempt] = useState(0);
  const [limits, setLimits] = useState<HouseholdLimits | null>(null);
  // Wer welchen Artikel hinzugefügt bzw. abgehakt hat (letzter Stand vom Server, je Listen-ID).
  const [authors, setAuthors] = useState<ItemAuthors>({});

  const index = useMemo(() => indexProducts([...products, ...extraProducts]), [products, extraProducts]);
  const view = useMemo(() => deriveBasket(items, index, preferred), [items, index, preferred]);
  // Im Notbetrieb (Server ohne eigene Listen) gehört der Korb im Browser nicht zu einer Gruppenliste.
  const fallbackList = mode === "list" && Boolean(account?.personalUnavailable);
  const cart = useMemo(() => (mode === "list" ? { ...view.cart, ...localOnly } : browserCart), [mode, view.cart, localOnly, browserCart]);

  // Spiegel für asynchrone Abläufe (immer der neueste Stand).
  const refs = useRef({
    mode, listId: activeListId, items, base, localOnly, preferred, index, view, cart, browserCart, account, userId, sharedOffer
  });
  refs.current.index = index;
  refs.current.view = view;
  refs.current.cart = cart;
  refs.current.browserCart = browserCart;
  refs.current.account = account;
  refs.current.userId = userId;
  refs.current.sharedOffer = sharedOffer;
  const queue = useRef<Promise<void>>(Promise.resolve());
  const pushTimer = useRef<number | undefined>(undefined);
  const retryTimer = useRef<number | undefined>(undefined);
  const lastFocusPull = useRef(0);
  const requested = useRef(new Set<string>());
  // Zählt Anmeldungen; Antworten aus einer früheren Sitzung werden verworfen.
  const session = useRef(0);
  const listRegistration = useRef(0);

  function setModeNow(next: BasketMode) {
    refs.current.mode = next;
    setMode(next);
  }

  function setListState(next: { items?: ListItem[]; base?: ListItem[]; localOnly?: Cart; preferred?: Map<string, string> }) {
    const current = refs.current;
    if (next.items) {
      current.items = next.items;
      setItems(next.items);
    }
    if (next.base) {
      current.base = next.base;
      setBase(next.base);
    }
    if (next.localOnly) {
      current.localOnly = next.localOnly;
      setLocalOnly(next.localOnly);
    }
    if (next.preferred) {
      current.preferred = next.preferred;
      setPreferred(next.preferred);
    }
    current.view = deriveBasket(current.items, current.index, current.preferred);
    current.cart = { ...current.view.cart, ...current.localOnly };
  }

  // Abläufe nacheinander (nie Senden und Laden gleichzeitig); Fehler gehen an den Aufrufer, die Kette läuft weiter.
  function enqueue<Result>(task: () => Promise<Result>) {
    const run = queue.current.then(task);
    queue.current = run.then(() => undefined, () => undefined);
    return run;
  }

  function schedulePush(delay = PUSH_DELAY_MS) {
    window.clearTimeout(pushTimer.current);
    setStatus("saving");
    pushTimer.current = window.setTimeout(() => {
      pushTimer.current = undefined;
      void enqueue(pushNow);
    }, delay);
  }

  function markSynced(settled: boolean) {
    setSyncedAt(Date.now());
    if (settled && !pushTimer.current) setStatus("saved");
  }

  function scheduleRetry() {
    window.clearTimeout(retryTimer.current);
    retryTimer.current = window.setTimeout(() => void enqueue(pullNow), RETRY_DELAY_MS);
  }

  async function pushNow() {
    const listId = refs.current.listId;
    if (!service || !listId || refs.current.mode !== "list") return;
    const sent = refs.current.items;
    const { upserts, deletes } = diffItems(refs.current.base, sent);
    if (!upserts.length && !deletes.length) {
      if (!pushTimer.current) setStatus("saved");
      return;
    }
    try {
      await service.pushChanges(listId, upserts, deletes);
    } catch (error) {
      // Liste ohne Plus nur lesbar: Hinzufügen und Ändern zurücknehmen (Entfernen ist schon durch).
      if (isPlusRequiredError(error) && refs.current.listId === listId) {
        const removed = new Set(deletes);
        const server = refs.current.base.filter((item) => !removed.has(item.productId));
        setListState({ base: server, items: server });
        setNote(NOTE_READ_ONLY);
        markSynced(true);
        return;
      }
      if (refs.current.listId === listId) {
        setStatus("offline");
        scheduleRetry();
      }
      return;
    }
    if (refs.current.listId !== listId) return;
    setListState({ base: sent });
    const settled = sameItems(refs.current.items, sent);
    markSynced(settled);
    if (!settled) schedulePush(0);
  }

  async function pullNow() {
    const listId = refs.current.listId;
    if (!service || !listId || refs.current.mode !== "list") return;
    let remote: ListItem[];
    try {
      remote = await service.loadItems(listId);
    } catch {
      if (refs.current.listId === listId) {
        setStatus("offline");
        scheduleRetry();
      }
      return;
    }
    if (refs.current.listId !== listId || refs.current.mode !== "list") return;
    const merged = threeWayMerge(refs.current.base, refs.current.items, remote);
    setAuthors(authorsOf(remote));
    setListState({ base: remote, items: merged });
    const settled = sameItems(merged, remote);
    markSynced(settled);
    if (!settled) schedulePush(0);
  }

  async function flush() {
    if (pushTimer.current) {
      window.clearTimeout(pushTimer.current);
      pushTimer.current = undefined;
      await enqueue(pushNow);
    }
    await queue.current;
  }

  // Liste öffnen. Beim Anmelden wird der Korb im Browser übernommen (siehe planSignIn).
  async function enterList(listId: string, token: number, options: { loadedItems?: ListItem[]; signIn?: { link: ListLink | null; userId: string } } = {}) {
    if (!service) return;
    const remote = options.loadedItems ?? await service.loadItems(listId);
    if (token !== session.current) return;
    const current = refs.current;
    let nextItems = remote;
    let nextLocalOnly: Cart = current.account?.personalUnavailable ? {} : current.localOnly;
    let nextPreferred = new Map<string, string>();
    const signIn = options.signIn;
    if (signIn && !current.account?.personalUnavailable) {
      const source = current.sharedOffer ? storedAtStart.current ?? {} : current.browserCart;
      const local = splitLocalCart(source, current.index);
      const plan = planSignIn({ userId: signIn.userId, local: local.items, link: signIn.link, remote });
      if (plan.kind === "merge") nextItems = plan.items;
      nextLocalOnly = local.localOnly;
      if (signIn.link?.userId === signIn.userId && signIn.link.variants) nextPreferred = new Map(Object.entries(signIn.link.variants));
    }
    current.listId = listId;
    setActiveListId(listId);
    setAuthors(authorsOf(remote));
    setNote((shown) => (shown === NOTE_READ_ONLY ? "" : shown));
    setListState({ items: nextItems, base: remote, localOnly: nextLocalOnly, preferred: nextPreferred });
    setModeNow("list");
    const settled = sameItems(nextItems, remote);
    markSynced(settled);
    if (!settled) schedulePush(0);
  }

  // Anmelden: eigene Listen öffnen. Abmelden (oder Sitzung weg): Kopie im Browser behalten.
  useEffect(() => {
    if (!service || !userId || !productsReady) return;
    let cancelled = false;
    const token = ++session.current;
    setModeNow("connecting");
    setNote("");
    void (async () => {
      try {
        const link = readLink();
        const lists = await openAccountLists(service, {
          displayName: personalDisplayName(email),
          preferredListId: link?.userId === userId ? link.listId : null
        });
        if (cancelled) return;
        const nextAccount = { personalId: lists.personalId, personalUnavailable: lists.personalUnavailable, overview: lists.overview };
        refs.current.account = nextAccount;
        setAccount(nextAccount);
        if (lists.personalUnavailable) setNote(NOTE_NO_PERSONAL_LISTS);
        if (!lists.activeListId) {
          setModeNow("local");
          return;
        }
        await enqueue(() => enterList(lists.activeListId!, token, { signIn: { link, userId } }));
      } catch {
        if (cancelled) return;
        setModeNow("local");
        setNote(NOTE_CONNECT_FAILED);
      }
    })();
    return () => {
      cancelled = true;
      session.current += 1;
      const current = refs.current;
      window.clearTimeout(pushTimer.current);
      window.clearTimeout(retryTimer.current);
      pushTimer.current = undefined;
      if (current.mode === "list" && !current.account?.personalUnavailable) {
        // Kopie der Liste bleibt im Browser; die Verbindung (LIST_LINK_STORAGE_KEY) bleibt als Herkunft.
        current.browserCart = current.cart;
        setBrowserCart(current.cart);
      }
      current.listId = null;
      current.account = null;
      setModeNow("local");
      setAccount(null);
      setActiveListId(null);
      setListState({ items: [], base: [], localOnly: {}, preferred: new Map() });
      setAuthors({});
      setStatus("saved");
    };
    // email ändert sich nur mit userId.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [service, userId, productsReady, connectAttempt]);

  // Abgemeldet geöffneter Link: der geteilte Korb ist der Korb im Browser (wie bisher), nicht mehr die Kopie einer Liste.
  // Die Verbindung bleibt (kein zweites Zusammenführen nach Menge), aber ohne Stand: beim nächsten Anmelden
  // kommen die Artikel des Links dazu, und nichts aus der Liste wird gelöscht.
  useEffect(() => {
    if (!authReady || userId || !sharedOffer) return;
    setSharedOffer(null);
    // Link nur einmal übernehmen: sonst ersetzt jedes Neuladen den Korb erneut.
    removeSharedParam();
    const before = storedAtStart.current;
    if (before && Object.keys(before).length && !sameCart(before, sharedOffer)) {
      persistReplacedCart(before);
      setReplacedCart(before);
    }
    const link = readLink();
    if (link) writeLink({ userId: link.userId, listId: link.listId, base: [] });
  }, [authReady, userId, sharedOffer]);

  // Korb im Browser speichern: abgemeldet der Korb, angemeldet die Kopie der Liste.
  useEffect(() => {
    if (fallbackList) return;
    persistCart(mode === "list" ? cart : browserCart);
  }, [mode, cart, browserCart, fallbackList]);

  // Herkunft der Kopie: Konto, Liste und letzter abgeglichener Stand.
  useEffect(() => {
    if (mode !== "list" || !userId || !activeListId || account?.personalUnavailable) return;
    const variants = Object.fromEntries([...preferred].filter(([listItemId]) => items.some((item) => item.productId === listItemId)));
    writeLink({ userId, listId: activeListId, base: basketSnapshot(base, index, preferred), ...(Object.keys(variants).length ? { variants } : {}) });
  }, [mode, userId, activeListId, base, items, index, preferred, account?.personalUnavailable]);

  // Änderungen aus der App live übernehmen.
  useEffect(() => {
    if (mode !== "list" || !activeListId || !service) return;
    let timer: number | undefined;
    const unsubscribe = service.subscribe(activeListId, () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => void enqueue(pullNow), 300);
    });
    return () => {
      window.clearTimeout(timer);
      unsubscribe();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, activeListId, service]);

  // Listen angelegt, umbenannt, gelöscht oder zwischen „Meine Listen“ und einer Gruppe verschoben.
  const hasAccount = account !== null;
  useEffect(() => {
    if (!service || !userId || !hasAccount) return;
    let timer: number | undefined;
    const unsubscribe = service.subscribeLists((change) => {
      if (!isRelevantListChange(change, refs.current.account?.overview)) return;
      window.clearTimeout(timer);
      timer = window.setTimeout(() => void refreshOverview(), 300);
    });
    return () => {
      window.clearTimeout(timer);
      unsubscribe();
    };
    // Nur neu abonnieren, wenn das Konto wechselt, nicht bei jeder neuen Übersicht.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [service, userId, hasAccount]);

  // Zurück im Tab oder wieder online: Liste und Gruppen neu laden (bzw. erneut verbinden).
  useEffect(() => {
    if (!service || !userId) return;
    const onReturn = () => {
      if (document.visibilityState === "hidden") return;
      const now = Date.now();
      if (now - lastFocusPull.current < FOCUS_THROTTLE_MS) return;
      lastFocusPull.current = now;
      if (refs.current.mode === "local" && !refs.current.account) {
        setConnectAttempt((attempt) => attempt + 1);
        return;
      }
      void enqueue(pullNow);
      void refreshOverview();
    };
    window.addEventListener("focus", onReturn);
    window.addEventListener("online", onReturn);
    document.addEventListener("visibilitychange", onReturn);
    return () => {
      window.removeEventListener("focus", onReturn);
      window.removeEventListener("online", onReturn);
      document.removeEventListener("visibilitychange", onReturn);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [service, userId]);

  // Listenartikel, die die Website nicht geladen hat (Katalogartikel und Produkttypen), einmal nachladen,
  // damit sie mit Name und Bild statt als „Artikel aus der App“ erscheinen.
  useEffect(() => {
    if (!service || !productsReady) return;
    const wanted = mode === "list"
      ? [...view.unresolved, ...view.checked].map((item) => item.productId)
      : Object.keys(browserCart).filter((id) => !index.byId.has(id)).map((id) => (id.startsWith("article:") ? id.slice("article:".length) : id));
    const missing = wanted.filter((id) =>
      (catalogArticleId(id) ? !index.byId.has(`article:${id}`) : isTypeId(id) && !index.byId.has(id)) && !requested.current.has(id));
    if (!missing.length) return;
    missing.forEach((id) => requested.current.add(id));
    service.loadListProducts(missing)
      .then((loaded) => {
        if (!loaded.length) return;
        setExtraProducts((current) => [...current, ...loaded.filter((product) => !current.some((known) => known.id === product.id))]);
      })
      .catch(() => {
        missing.forEach((id) => requested.current.delete(id));
      });
  }, [service, productsReady, mode, view.unresolved, view.checked, browserCart, index]);

  async function refreshOverview() {
    const current = refs.current.account;
    const token = session.current;
    const registration = listRegistration.current;
    if (!service || !current) return;
    let overview: Overview;
    try {
      overview = await service.loadOverview();
    } catch {
      return;
    }
    // Eine ältere Übersicht darf einen seither bestätigten Korb nicht aus dem Konto entfernen.
    if (token !== session.current || registration !== listRegistration.current || !refs.current.account) return;
    const nextAccount = { ...refs.current.account, overview };
    refs.current.account = nextAccount;
    setAccount(nextAccount);
    // Aktive Liste gelöscht oder Gruppe verlassen (z. B. in der App): eigene Liste öffnen.
    const listId = refs.current.listId;
    const usable = usableLists(overview, nextAccount.personalId);
    if (listId && !usable.some((list) => list.id === listId)) {
      const fallback = usable.find((list) => list.householdId === nextAccount.personalId);
      await selectList(fallback?.id ?? null);
    }
    return overview;
  }

  async function selectList(listId: string | null) {
    if (listId === refs.current.listId) return true;
    const token = session.current;
    await flush();
    if (token !== session.current) return false;
    window.clearTimeout(retryTimer.current);
    if (!listId) {
      // Nur im Notbetrieb: zurück zum Korb in diesem Browser.
      refs.current.listId = null;
      setActiveListId(null);
      setListState({ items: [], base: [], localOnly: {}, preferred: new Map() });
      setModeNow("local");
      setStatus("saved");
      return true;
    }
    try {
      await enqueue(() => enterList(listId, token));
      return token === session.current && refs.current.listId === listId;
    } catch {
      if (token === session.current) setStatus("offline");
      return false;
    }
  }

  function updateCart(update: (cart: Cart) => Cart) {
    const current = refs.current;
    if (current.mode !== "list") {
      const next = update(current.browserCart);
      current.browserCart = next;
      setBrowserCart(next);
      return;
    }
    const before = current.cart;
    const result = applyCartEdit({
      items: current.items,
      view: current.view,
      localOnly: current.localOnly,
      before,
      after: update(before),
      index: current.index,
      preferred: current.preferred
    });
    const changed = !sameItems(result.items, current.items);
    setListState({ items: result.items, localOnly: result.localOnly, preferred: result.preferred });
    if (changed) schedulePush();
  }

  function removeUnresolved(productId: string) {
    const current = refs.current;
    if (current.mode !== "list") return;
    setListState({ items: current.items.filter((item) => item.productId !== productId) });
    schedulePush();
  }

  function acceptShared() {
    const offer = refs.current.sharedOffer;
    setSharedOffer(null);
    removeSharedParam();
    if (!offer) return;
    const current = refs.current;
    if (current.mode !== "list") {
      updateCart((cart) => maxCart(cart, offer));
      return;
    }
    const shared = splitLocalCart(offer, current.index);
    setListState({ items: maxMerge(current.items, shared.items), localOnly: maxCart(current.localOnly, shared.localOnly) });
    schedulePush(0);
  }

  function dismissShared() {
    setSharedOffer(null);
    removeSharedParam();
  }

  function restoreReplaced(merge: boolean) {
    const before = replacedCart;
    persistReplacedCart(null);
    setReplacedCart(null);
    if (!before) return;
    updateCart((cart) => (merge ? maxCart(cart, before) : before));
  }

  function dismissReplaced() {
    persistReplacedCart(null);
    setReplacedCart(null);
  }

  async function createGroup(name: string, kind: GroupKind, displayName: string) {
    if (!service) throw new Error("not authenticated");
    const emoji = GROUP_KINDS.find((entry) => entry.kind === kind)?.emoji ?? "🏠";
    const householdId = await service.createGroup(name, kind, emoji, displayName);
    await refreshOverview();
    return householdId;
  }

  async function createList(name: string, emoji: string, householdId: string, requestId?: string) {
    if (!service) throw new Error("not authenticated");
    const token = session.current;
    await flush();
    const list = await enqueue(async () => {
      if (token !== session.current || !refs.current.account) throw new Error("not authenticated");
      const created = await service.createList(householdId, name.trim().slice(0, LIST_NAME_MAX) || "Korb", emoji || "🛒", requestId);
      if (!registerList(created, token)) throw new Error("not authenticated");
      // Der Server hat den leeren Korb angelegt. Er lässt sich vor dem ersten Artikelabgleich öffnen.
      await enterList(created.id, token, { loadedItems: [] });
      return created;
    });
    void enqueue(async () => {
      if (token === session.current && refs.current.listId === list.id) await pullNow();
    });
    return list;
  }

  function registerList(list: SharedList, token: number) {
    const account = refs.current.account;
    if (token !== session.current || !account) return false;
    const overview = {
      ...account.overview,
      lists: [...account.overview.lists.filter((entry) => entry.id !== list.id), list]
    };
    const next = { ...account, overview };
    listRegistration.current += 1;
    refs.current.account = next;
    setAccount(next);
    return true;
  }

  async function copyForShopping(listId: string) {
    if (!service) throw new Error("not authenticated");
    const token = session.current;
    await flush();
    return enqueue(async () => {
      const current = refs.current;
      const account = current.account;
      if (token !== session.current || !account?.personalId) throw new Error("not authenticated");
      const source = usableLists(account.overview, account.personalId).find((list) => list.id === listId);
      if (!source) throw new Error("list unavailable");
      const { list, items } = await copyListForShopping(service, {
        personalId: account.personalId,
        source,
        currentItems: current.listId === source.id ? current.items : undefined,
        existingNames: account.overview.lists.filter((list) => list.householdId === account.personalId).map((list) => list.name)
      });
      if (!registerList(list, token)) return;
      await enterList(list.id, token, { loadedItems: items });
      return token === session.current ? list.id : undefined;
    });
  }

  async function renameList(listId: string, name: string, emoji: string) {
    if (!service) throw new Error("not authenticated");
    await service.renameList(listId, name.trim().slice(0, LIST_NAME_MAX) || "Korb", emoji || "🛒");
    await refreshOverview();
  }

  async function deleteList(listId: string) {
    const current = refs.current.account;
    if (!service || !current) throw new Error("not authenticated");
    const personal = current.overview.lists.filter((list) => list.householdId === current.personalId);
    if (personal.length === 1 && personal[0].id === listId) throw new Error("last personal list");
    // Offene Liste: vorher zu einer anderen eigenen Liste wechseln, damit nichts mehr an die gelöschte geht.
    if (refs.current.listId === listId) {
      const fallback = personal.find((list) => list.id !== listId)
        ?? usableLists(current.overview, current.personalId).find((list) => list.id !== listId);
      await selectList(fallback?.id ?? null);
    }
    await service.deleteList(listId);
    await refreshOverview();
  }

  async function moveList(listId: string, householdId: string) {
    if (!service) throw new Error("not authenticated");
    await flush();
    await service.moveList(listId, householdId);
    await refreshOverview();
  }

  async function leaveGroup(householdId: string, keepLists: boolean) {
    if (!service) throw new Error("not authenticated");
    const current = refs.current.account;
    if (keepLists && current?.personalId) {
      await flush();
      for (const list of current.overview.lists.filter((entry) => entry.householdId === householdId)) {
        await service.moveList(list.id, current.personalId);
      }
    }
    await service.leaveGroup(householdId);
    await refreshOverview();
  }

  async function joinGroup(code: string, displayName: string) {
    if (!service) throw new Error("not authenticated");
    const token = session.current;
    const householdId = await service.joinGroup(code, displayName);
    if (token === session.current) await refreshOverview();
    return householdId;
  }

  // Plus-Grenzen nach jedem Laden der Übersicht (neue Gruppe, Liste verschoben, Beitritt).
  useEffect(() => {
    if (!service || !account) {
      setLimits(null);
      return;
    }
    let cancelled = false;
    service.loadHouseholdLimits().then(
      (result) => {
        if (!cancelled) setLimits(result);
      },
      () => {
        if (!cancelled) setLimits(null);
      }
    );
    return () => {
      cancelled = true;
    };
  }, [service, account]);

  const activeList = account?.overview.lists.find((list) => list.id === activeListId) ?? null;
  const others = useMemo(() => otherMembers(account, activeList, userId), [account, activeList, userId]);
  const checked = useMemo(
    () => view.checked.map((item) => {
      const webId = fromListProductId(item.productId, index);
      const by = otherAuthor(authors[item.productId], true, others);
      return { item, product: webId ? index.byId.get(webId) : undefined, ...(by ? { by } : {}) };
    }),
    [view.checked, index, authors, others]
  );
  const byOthers = useMemo(() => {
    const result = new Map<string, string>();
    for (const [webId, listId] of view.listIdByWebId) {
      const name = otherAuthor(authors[listId], false, others);
      if (name) result.set(webId, name);
    }
    return result;
  }, [view.listIdByWebId, authors, others]);
  const localOnlyIds = useMemo(() => new Set(mode === "list" ? Object.keys(localOnly) : []), [mode, localOnly]);

  return {
    mode,
    cart,
    updateCart,
    extraProducts,
    localOnlyIds,
    unresolved: mode === "list" ? view.unresolved : [],
    removeUnresolved,
    checked: mode === "list" ? checked : [],
    status,
    syncedAt,
    note,
    account,
    activeList,
    userId,
    others: mode === "list" ? others : [],
    byOthers: mode === "list" ? byOthers : new Map(),
    selectList,
    copyForShopping,
    sharedOffer: userId && authReady ? sharedOffer : null,
    acceptShared,
    dismissShared,
    replacedCart: userId ? null : replacedCart,
    restoreReplaced,
    dismissReplaced,
    previewInvite: (code) => (service ? service.previewInvite(code) : Promise.resolve(undefined)),
    joinGroup,
    refreshOverview,
    createGroup,
    createList,
    renameList,
    deleteList,
    limits: account ? limits : null,
    groupApi: service && account ? service : null,
    createInvite: (householdId) => (service ? service.createInvite(householdId) : Promise.reject(new Error("not authenticated"))),
    moveList,
    leaveGroup,
    flush,
    forgetLink: () => writeLink(null)
  };
}
