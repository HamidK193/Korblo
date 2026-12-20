import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState as AppLifecycle } from 'react-native';

import { chainForStoredId, getChain, nearbyMarketKeys, type Branch, type Store, type StoreId } from '@/data/stores';
import { addRealProducts, currentCategoryId, getProduct, productsFor, rememberCatalogProducts, type Product } from '@/data/products';
import { listRoute, sameContent, shoppingCopyName, type ListLink, type ListOrigin } from '@/lib/cloud-lists';
import { notifyPriceAlarms, onNotificationsAllowed } from '@/lib/alarm-notifications';
import { clearBasicsCache } from '@/lib/basics';
import { buildInbox, type InboxItem } from '@/lib/inbox';
import { scopedToNearby, tripSummary, type CartLine, type CompletedTrip } from '@/lib/pricing';
import type { ListPlan, PlanChoice } from '@/lib/list-plan';
import { readStoredPriceCache, writeStoredPriceCache } from '@/lib/price-cache';
import { clearOftenBought, noteBought } from '@/lib/often-bought';
import { clearRecentProducts } from '@/lib/recent-products';
import { clearShareHint, SHARE_HINT_KEY } from '@/lib/share-hint';
import { loadRealProducts } from '@/lib/prices';
import { hydrateCatalogProducts } from '@/lib/catalog';
import { waitForStartGate } from '@/lib/start-gate';
import { supabase } from '@/lib/supabase';
import { withTimeout } from '@/lib/timeout';
import { DEFAULT_RADIUS_KM, nearestRadius } from '@/lib/search-filters';

export type Location = {
  street: string;
  plz: string;
  city: string;
  radiusKm: number;
  latitude: number;
  longitude: number;
};

export type NotificationSettings = {
  priceAlerts: boolean;
  cartChanges: boolean;
  weeklyOffers: boolean;
  weekday: 'Mo' | 'Di' | 'Mi' | 'Do' | 'Fr' | 'Sa';
  quietHours: boolean;
};

export type ConsentSettings = {
  personalizedAds: boolean;
  analytics: boolean;
};

export type PriceAlarm = {
  productId: string;
  targetPrice: number;
  storeIds: StoreId[];
  push: boolean;
};

// Eine Einkaufsliste; der Warenkorb zeigt immer die aktive Liste.
export type ShoppingList = {
  id: string;
  name: string;
  emoji: string;
  lines: CartLine[];
  checked: string[];
  createdAt: string;
  // Gesetzt, wenn die Liste auf dem Server liegt und live abgeglichen wird: als eigene Liste im
  // Konto (persönlicher Haushalt) oder als Gruppenliste. `base` ist der zuletzt abgeglichene Stand.
  shared?: ListLink;
  // Nach dem Abmelden: Kopie dieser Konto-Liste (findet beim nächsten Anmelden wieder zusammen).
  origin?: ListOrigin;
};

type PersistedState = {
  lists: ShoppingList[];
  activeListId: string;
  favorites: string[];
  location: Location;
  // Naechste Filiale je Kette und alle Filialen am gewaehlten Standort.
  stores: Store[];
  branches: Branch[];
  // true, sobald ein Standort festgelegt und seine Maerkte gesucht wurden.
  storesFromOsm: boolean;
  activeStoreIds: StoreId[];
  notifications: NotificationSettings;
  consent: ConsentSettings;
  alarms: PriceAlarm[];
  // true nach dem Onboarding (Intro, Einwilligung, Standort, Maerkte, Mitteilungen).
  onboarded: boolean;
  // true, sobald die kurze Einführung angesehen oder angeboten wurde (Ende des Onboardings,
  // Hinweis „Neu: Kurze Einführung“ geschlossen). Ältere Stände haben das Feld nicht: false.
  tutorialSeen: boolean;
  // Fassung der Einführung, die zuletzt angesehen oder angeboten wurde (0 = noch keine).
  tutorialVersion: number;
  recentSearches: string[];
  trips: CompletedTrip[];
  // Gelesene bzw. entfernte Eintraege der Benachrichtigungs-Inbox.
  inboxRead: string[];
  inboxDismissed: string[];
  // Nutzer, deren Konto-Listen auf diesem Gerät schon einmal abgeglichen wurden (erstes Anmelden erledigt).
  cloudMigrated: string[];
  // Lokal gelöschte eigene Listen, die im Konto noch gelöscht werden müssen (auch offline sicher).
  pendingCloudDeletes: string[];
  // Marktwahl je Liste (automatisch, ein Markt, zwei Märkte); fehlt = automatisch.
  planChoices: Record<string, PlanChoice>;
};

// Teil des Zustands, den der Konto-Abgleich (state/family-state.tsx) ändert.
export type CloudState = Pick<PersistedState, 'lists' | 'activeListId' | 'cloudMigrated' | 'pendingCloudDeletes'>;

// Herkunft der angezeigten echten Preise:
// live = gerade geladen, cached = aus dem Zwischenspeicher (ohne Verbindung oder beim Start, bis die
// neuen Preise da sind), offline = keine Verbindung und kein Zwischenspeicher (nur Demo-Daten),
// demo = ohne Supabase-Konfiguration. `background`: beim Start wird im Hintergrund nachgeladen
// (kein Offline-Hinweis, die gespeicherten Preise sind sofort sichtbar).
// Neues Objekt bei jeder Änderung an products/catalogProducts; Seiten geben priceData als Argument an
// ihre Selektoren (z. B. productsFor(priceData)), damit der React Compiler neu rechnet.
export type PriceDataStatus = { kind: 'live' | 'cached' | 'offline' | 'demo'; loadedAt?: string; reloading: boolean; background?: boolean };

type AppState = PersistedState & {
  // Artikel und erledigte Artikel der aktiven Liste.
  cart: CartLine[];
  checked: string[];
  activeList: ShoppingList;
  // Märkte im Umkreis je Kette und je Händler („netto“, „netto:netto_md“) für scopedToNearby;
  // null ohne Standort (dann zählen alle Preise).
  nearby: ReadonlySet<string> | null;
  createList: (name: string, emoji: string, lines?: CartLine[], shared?: ShoppingList['shared']) => string;
  copyForShopping: (id: string) => void;
  updateList: (id: string, changes: Partial<Pick<ShoppingList, 'name' | 'emoji' | 'shared'>>) => void;
  // Uebernimmt den Stand einer gemeinsamen Liste vom Server.
  replaceListContent: (id: string, lines: CartLine[], checked: string[]) => void;
  // Für den Konto-Abgleich: Listen, Merker und Warteschlange in einem Schritt ändern.
  updateCloud: (change: (state: CloudState) => CloudState) => void;
  // Entfernt alle Artikel und Haken einer Liste (Standard: die aktive); die Liste selbst bleibt.
  clearList: (listId?: string) => void;
  deleteList: (id: string) => void;
  setActiveList: (id: string) => void;
  // Speichert die erledigten Artikel als abgeschlossenen Einkauf und entfernt sie aus der Liste.
  // `plan`: der Einkaufsplan, den der Einkaufsmodus angezeigt hat (Märkte und Preise).
  finishShopping: (plan: ListPlan, priced: Product[]) => CompletedTrip | undefined;
  // Marktwahl der aktiven Liste.
  planChoice: PlanChoice;
  setPlanChoice: (choice: PlanChoice, listId?: string) => void;
  inbox: InboxItem[];
  unreadCount: number;
  markInboxRead: (ids: string[]) => void;
  dismissInboxItem: (id: string) => void;
  addToCart: (productId: string, quantity?: number) => void;
  setQuantity: (productId: string, quantity: number) => void;
  toggleChecked: (productId: string) => void;
  clearChecked: () => void;
  toggleFavorite: (productId: string) => void;
  setLocation: (location: Location, nearby: { stores: Store[]; branches: Branch[] }) => void;
  getStore: (id: StoreId) => Store;
  toggleStore: (storeId: StoreId) => void;
  updateNotifications: (changes: Partial<NotificationSettings>) => void;
  updateConsent: (changes: Partial<ConsentSettings>) => void;
  saveAlarm: (alarm: PriceAlarm) => void;
  removeAlarm: (productId: string) => void;
  resetAllData: () => void;
  completeOnboarding: () => void;
  markTutorialSeen: () => void;
  // Hinweis auf Start für alle, die schon eingerichtet waren und die aktuelle Fassung der
  // Einführung noch nicht kennen: „new“ = nie gesehen, „updated“ = ältere Fassung gesehen.
  tutorialHint: false | 'new' | 'updated';
  // Zeigt das Onboarding beim naechsten Rendern erneut (Standort und Daten bleiben).
  restartOnboarding: () => void;
  addRecentSearch: (term: string) => void;
  removeRecentSearch: (term: string) => void;
  priceData: PriceDataStatus;
  reloadPrices: () => void;
  cartCount: number;
  // true, sobald der gespeicherte Zustand geladen ist (wartet nie auf das Netz).
  loaded: boolean;
  // true, sobald die gespeicherten Listen da sind (zusammen mit `loaded`, ohne Preise). Erst dann
  // gleicht der Konto-Abgleich ab, sonst würde er die Beispielliste statt der echten Listen sehen.
  listsReady: boolean;
};

// Kostenlose Version: hoechstens 3 Preisalarme (siehe docs/MONETARISIERUNG.md).
export const FREE_ALARM_LIMIT = 3;

const STORAGE_KEY = 'preisfuchs-state-v1';
const MAX_RECENT_SEARCHES = 8;
const MAX_TRIPS = 50;
const MAX_INBOX_IDS = 200;
const FIRST_LIST_ID = 'wocheneinkauf';
// Speichern höchstens so oft (mehrere Änderungen kurz hintereinander werden einmal geschrieben).
const SAVE_DEBOUNCE_MS = 300;
// Eigene Module mit eigenem Speicher („Zuletzt angesehen“, Ansicht Kacheln/Liste, Bitte um Bewertung): „Alle Daten löschen“
// entfernt auch sie, nur über die Schlüssel.
const OTHER_STORAGE_KEYS = ['korblo-recent-products-v1', 'korblo-view-v1', 'korblo-review-v1', 'korblo-often-bought-v1', SHARE_HINT_KEY];
// Standard-Marktwahl einer Liste: immer dasselbe Objekt, damit sich der Kontextwert nicht ohne Grund ändert.
const AUTO_CHOICE: PlanChoice = { kind: 'auto' };

function newId(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}

// Zuletzt geladene echte Preise für die Nutzung ohne Verbindung (als Datei, lib/price-cache.ts).
export type PriceCache = { loadedAt: string; products: Product[]; reviewedImages?: true };

async function readPriceCache(): Promise<PriceCache | undefined> {
  const raw = await readStoredPriceCache();
  if (!raw) return undefined;
  try {
    const cache = JSON.parse(raw) as PriceCache;
    if (!Array.isArray(cache.products) || !cache.loadedAt) return undefined;
    if (!cache.reviewedImages) {
      cache.products = cache.products.map((product) => ({
        ...product, imageUrl: '', imageThumbUrl: undefined, imageCredit: undefined, imageSourcePage: undefined, imageAi: undefined,
      }));
    }
    // Ältere Zwischenspeicher tragen noch die früheren Kategorie-IDs.
    cache.products = cache.products.map((product) => ({ ...product, categoryId: currentCategoryId(product.categoryId) }));
    return cache;
  } catch {
    return undefined;
  }
}

// Höchstens so lange auf die echten Preise warten; danach gelten Zwischenspeicher oder Demo-Daten.
export const PRICE_TIMEOUT_MS = 12_000;
// Unbekannte Artikel der Listen nachschlagen (im Hintergrund): höchstens so lange.
const HYDRATE_TIMEOUT_MS = 8_000;

// Echte Preise laden (mit Zeitlimit); ohne Verbindung die zuletzt gespeicherten verwenden.
export async function fetchPrices(
  previousCache?: PriceCache,
  load: (signal: AbortSignal) => Promise<Product[]> = loadRealProducts,
  timeoutMs = PRICE_TIMEOUT_MS,
): Promise<Omit<PriceDataStatus, 'reloading'>> {
  const controller = new AbortController();
  try {
    const real = await withTimeout(load(controller.signal), timeoutMs, () => controller.abort());
    if (real.length === 0) return { kind: 'demo' };
    addRealProducts(real);
    const cache: PriceCache = { loadedAt: new Date().toISOString(), products: real, reviewedImages: true };
    void writeStoredPriceCache(JSON.stringify(cache));
    return { kind: 'live', loadedAt: cache.loadedAt };
  } catch {
    const cache = previousCache ?? await readPriceCache();
    if (!cache) return { kind: 'offline' };
    addRealProducts(cache.products);
    return { kind: 'cached', loadedAt: cache.loadedAt };
  }
}

// Bis 0.0.11 begann der Korb mit vier Beispielartikeln; so steht er noch auf Geräten, die ihn nie geändert haben.
const LEGACY_SEED_LINES: CartLine[] = [
  { productId: 'butter_250', quantity: 1 },
  { productId: 'milk_15', quantity: 2 },
  { productId: 'bananas_1kg', quantity: 1 },
  { productId: 'pasta_500', quantity: 2 },
];

// Der Korb startet leer, ohne Beispielartikel und ohne vorgegebene Favoriten (Durchgang 13.12.2026);
// der leere Korb zeigt Vorschläge.
const initialState: PersistedState = {
  lists: [
    {
      id: FIRST_LIST_ID,
      name: 'Wocheneinkauf',
      emoji: '🛒',
      lines: [],
      checked: [],
      createdAt: '2026-10-02T00:00:00.000Z',
    },
  ],
  activeListId: FIRST_LIST_ID,
  favorites: [],
  // Kein Standard-Standort: die App fragt beim ersten Start danach.
  location: { street: '', plz: '', city: '', radiusKm: DEFAULT_RADIUS_KM, latitude: 0, longitude: 0 },
  stores: [],
  branches: [],
  storesFromOsm: false,
  activeStoreIds: [],
  notifications: { priceAlerts: true, cartChanges: true, weeklyOffers: true, weekday: 'Mo', quietHours: true },
  consent: { personalizedAds: false, analytics: false },
  alarms: [],
  onboarded: false,
  tutorialSeen: false,
  tutorialVersion: 0,
  recentSearches: [],
  trips: [],
  inboxRead: [],
  inboxDismissed: [],
  cloudMigrated: [],
  pendingCloudDeletes: [],
  planChoices: {},
};

// Unveränderte Liste einer frischen Installation, leer oder mit den alten Beispielartikeln (wird beim
// ersten Anmelden nicht in ein Konto geladen, das schon Listen hat).
export function isUntouchedSeed(list: ShoppingList): boolean {
  const seed = initialState.lists[0];
  return list.id === seed.id && !list.shared && !list.origin && list.name === seed.name
    && (sameContent(list, seed) || sameContent(list, { ...seed, lines: LEGACY_SEED_LINES }));
}

export type SavedState = Partial<PersistedState> & { cart?: CartLine[]; checked?: string[]; catalog?: Product[] };

// Aeltere Versionen hatten nur einen Warenkorb: er wird zur ersten Liste.
function restoreLists(saved: SavedState): Pick<PersistedState, 'lists' | 'activeListId'> {
  if (saved.lists && saved.lists.length > 0) {
    const active = saved.lists.find((list) => list.id === saved.activeListId) ?? saved.lists[0];
    return { lists: saved.lists, activeListId: active.id };
  }
  const first = initialState.lists[0];
  return {
    lists: [{ ...first, lines: saved.cart ?? first.lines, checked: saved.checked ?? [] }],
    activeListId: first.id,
  };
}

// Uebernimmt gespeicherte Werte und fuellt fehlende Felder aus aelteren Versionen auf.
// Ohne gesuchten Standort („Standort später einrichten“ oder ältere Stände mit Beispielmärkten)
// fallen nur Standort und Märkte auf den Anfang zurück; Onboarding, Alarme, Einkäufe,
// Einwilligungen, Mitteilungen und letzte Suchen bleiben erhalten.
export function restore(data: SavedState): PersistedState {
  const { cart, checked, catalog: _catalog, ...saved } = data;
  const lists = restoreLists({ ...saved, cart, checked });
  const withStores = Boolean(saved.storesFromOsm);
  return {
    ...initialState,
    ...saved,
    ...lists,
    // Wer schon vor dem Onboarding einen Standort hatte, sieht es nicht noch einmal.
    onboarded: saved.onboarded ?? withStores,
    tutorialVersion: restoreTutorialVersion(saved),
    // Umkreis immer eine der Stufen 2/5/10/15/25 km (ältere oder fremde Werte: die nächste).
    location: withStores ? { ...initialState.location, ...saved.location, radiusKm: nearestRadius(saved.location?.radiusKm) } : initialState.location,
    stores: withStores ? saved.stores ?? initialState.stores : initialState.stores,
    branches: withStores ? (saved.branches ?? initialState.branches).map(withMember) : initialState.branches,
    storesFromOsm: withStores,
    activeStoreIds: withStores ? storedChains(saved.activeStoreIds ?? initialState.activeStoreIds) : initialState.activeStoreIds,
    planChoices: Object.fromEntries(Object.entries(saved.planChoices ?? {}).map(([listId, choice]) => [listId, storedChoice(choice)])),
    notifications: { ...initialState.notifications, ...saved.notifications },
    consent: { ...initialState.consent, ...saved.consent },
  };
}

// Gespeicherte Märkte als Standardketten (Händler-Kennungen wie netto_dansk → netto, wie Web und iPhone).
function storedChains(ids: readonly unknown[]): StoreId[] {
  return [...new Set(ids.flatMap((id) => chainForStoredId(id) ?? []))];
}

function storedChoice(choice: PlanChoice): PlanChoice {
  if (choice.kind !== 'store') return choice;
  const storeId = chainForStoredId(choice.storeId);
  return storeId ? { kind: 'store', storeId } : { kind: 'auto' };
}

// Ältere Stände kennen bei Netto keinen Händler; damals gehörte nur Netto Marken-Discount zur Kette.
function withMember(branch: Branch): Branch {
  return branch.chainId === 'netto' && !branch.member ? { ...branch, member: 'netto_md' } : branch;
}

// Leert eine Liste: keine Artikel, keine Haken. Name, Symbol und Teilen bleiben, andere Listen auch.
export function clearListContent(lists: ShoppingList[], listId: string): ShoppingList[] {
  return lists.map((list) => (list.id === listId ? { ...list, lines: [], checked: [] } : list));
}

// Stand der Einführung. Steigt, wenn eine wichtige Karte dazukommt; wer nur eine ältere
// Fassung kennt, bekommt den Hinweis auf Start dann noch einmal.
// 1: erste Fassung (8 Karten). 2: Karte „Dein Konto“ (Listen in App und auf korblo.de).
// 3: kürzere Einführung (5 Karten, ohne Darstellungswahl).
// 4: Karte „Gemeinsam einkaufen“ statt „Teilen und Konto“ (docs/UX_V3_EINFACH.md, 19.12.2026).
export const TUTORIAL_VERSION = 4;

// Ältere Stände kennen nur „gesehen ja/nein“: gesehen heißt Fassung 1.
function restoreTutorialVersion(saved: SavedState): number {
  return saved.tutorialVersion ?? (saved.tutorialSeen ? 1 : 0);
}

// Hinweis auf Start: nur für eingerichtete Nutzer, die die aktuelle Fassung noch nicht kennen.
export function showTutorialHint(state: Pick<PersistedState, 'onboarded' | 'tutorialVersion'>): false | 'new' | 'updated' {
  if (!state.onboarded || state.tutorialVersion >= TUTORIAL_VERSION) return false;
  return state.tutorialVersion > 0 ? 'updated' : 'new';
}

function selectedProductIds(state: PersistedState): string[] {
  return [...new Set([
    ...state.lists.flatMap((list) => list.lines.map((line) => line.productId)),
    ...state.favorites,
    ...state.alarms.map((alarm) => alarm.productId),
  ])];
}

function catalogSnapshot(product: Product): Product {
  return { ...product, prices: [], history: [] };
}

const AppStateContext = createContext<AppState | null>(null);

export function AppStateProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<PersistedState>(initialState);
  const [loaded, setLoaded] = useState(false);
  const [listsReady, setListsReady] = useState(false);
  const [priceData, setPriceData] = useState<PriceDataStatus>({ kind: 'demo', reloading: false });

  useEffect(() => {
    const controller = new AbortController();
    const initialize = async () => {
      const stateRead = AsyncStorage.getItem(STORAGE_KEY)
        .then((raw) => raw ? JSON.parse(raw) as SavedState : undefined)
        .catch(() => undefined);
      const [saved, cache] = await Promise.all([stateRead, readPriceCache()]);
      if (controller.signal.aborted) return;
      const restored = saved ? restore(saved) : initialState;
      const ids = selectedProductIds(restored);
      // Schnappschüsse aus saved.catalog vor dem ersten Speichern merken, sonst gingen unbekannte
      // Artikel der Listen verloren, bis der Katalog sie nachgeschlagen hat.
      const legacy = cache?.products.filter((product) => ids.includes(product.id)).map(catalogSnapshot) ?? [];
      rememberCatalogProducts([...legacy, ...(saved?.catalog ?? [])]);
      setState(restored);
      setListsReady(true);
      // Nie auf das Netz warten: gespeicherte Preise sofort zeigen, sonst Demo-Daten mit dem Hinweis
      // „Preise werden geladen …“. Neue Preise und unbekannte Artikel kommen im Hintergrund dazu.
      if (cache) {
        addRealProducts(cache.products);
        setPriceData({ kind: 'cached', loadedAt: cache.loadedAt, reloading: true, background: true });
      } else {
        setPriceData({ kind: 'demo', reloading: true, background: true });
      }
      setLoaded(true);
      // Mit Standort lädt Start zuerst seine Reihen (start_page); alle Preise kommen danach (lib/start-gate.ts).
      if (restored.storesFromOsm && supabase) await waitForStartGate();
      if (controller.signal.aborted) return;
      const status = await fetchPrices(cache);
      if (controller.signal.aborted) return;
      // Neue Preise sind da: neues Objekt, damit alle Seiten neu rechnen (noch im Hintergrund).
      setPriceData({ ...status, reloading: true, background: true });
      await withTimeout(hydrateCatalogProducts(ids, controller.signal), HYDRATE_TIMEOUT_MS).catch(() => undefined);
      if (controller.signal.aborted) return;
      setPriceData({ ...status, reloading: false });
    };
    void initialize();
    return () => controller.abort();
  }, []);

  const refreshInFlight = useRef(false);
  const reloadPrices = () => {
    if (priceData.reloading || refreshInFlight.current) return;
    refreshInFlight.current = true;
    clearBasicsCache();
    setPriceData((current) => ({ ...current, reloading: true }));
    void fetchPrices().then((status) => {
      refreshInFlight.current = false;
      setPriceData({ ...status, reloading: false });
    });
  };

  // Gespeichert wird entprellt (300 ms) und sofort, wenn die App in den Hintergrund geht.
  const saveNow = useRef<() => void>(() => undefined);
  useEffect(() => {
    if (!loaded) return;
    const write = () => {
      const catalog = selectedProductIds(state).flatMap((id) => {
        const product = getProduct(id);
        return product && !product.prices.some((price) => price.demo) ? [catalogSnapshot(product)] : [];
      });
      AsyncStorage.setItem(STORAGE_KEY, JSON.stringify({ ...state, catalog })).catch(() => undefined);
      saveNow.current = () => undefined;
    };
    saveNow.current = write;
    const timer = setTimeout(write, SAVE_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [state, loaded, priceData]);
  useEffect(() => {
    const subscription = AppLifecycle.addEventListener('change', (status) => {
      if (status === 'background' || status === 'inactive') saveNow.current();
    });
    return () => subscription.remove();
  }, []);

  // Aendert nur die aktive Liste.
  const updateActive = (change: (list: ShoppingList) => ShoppingList) =>
    setState((current) => ({
      ...current,
      lists: current.lists.map((list) => (list.id === current.activeListId ? change(list) : list)),
    }));

  const setQuantity = (productId: string, quantity: number) =>
    updateActive((list) => ({
      ...list,
      lines:
        quantity <= 0
          ? list.lines.filter((line) => line.productId !== productId)
          : list.lines.map((line) => (line.productId === productId ? { ...line, quantity } : line)),
      checked: quantity <= 0 ? list.checked.filter((id) => id !== productId) : list.checked,
    }));

  const activeList = state.lists.find((list) => list.id === state.activeListId) ?? state.lists[0];

  // Inbox aus ausgeloesten Preisalarmen und Wochenangeboten; nur gelesen/entfernt wird gespeichert.
  const { alarms, activeStoreIds, notifications, inboxRead, inboxDismissed, storesFromOsm, branches } = state;
  const nearby = useMemo(() => (storesFromOsm ? nearbyMarketKeys(branches) : null), [storesFromOsm, branches]);
  // productsFor(priceData): die Produkte ändern sich nur mit neuen Preisen (dann neues priceData).
  const inbox = useMemo(
    () =>
      buildInbox({ products: productsFor(priceData).map((product) => scopedToNearby(product, nearby)), alarms, activeStoreIds, notifications })
        .filter((item) => !inboxDismissed.includes(item.id))
        .map((item) => ({ ...item, read: inboxRead.includes(item.id) })),
    [alarms, activeStoreIds, notifications, inboxRead, inboxDismissed, priceData, nearby],
  );

  // Preisalarme als lokale Mitteilung (lib/alarm-notifications.ts): nach dem Laden der Preise, nach
  // Änderungen an Alarmen, Märkten oder Einstellungen, wenn Korblo wieder in den Vordergrund kommt und
  // gleich nachdem Mitteilungen erlaubt wurden.
  const [recheck, setRecheck] = useState(0);
  useEffect(() => {
    const again = () => setRecheck((count) => count + 1);
    const subscription = AppLifecycle.addEventListener('change', (status) => {
      if (status === 'active') again();
    });
    const unsubscribe = onNotificationsAllowed(again);
    return () => {
      subscription.remove();
      unsubscribe();
    };
  }, []);
  useEffect(() => {
    if (!loaded) return;
    void notifyPriceAlarms({ products: productsFor(priceData).map((product) => scopedToNearby(product, nearby)), alarms, activeStoreIds, notifications });
  }, [loaded, alarms, activeStoreIds, notifications, priceData, nearby, recheck]);

  const value: AppState = {
    ...state,
    loaded,
    listsReady,
    cart: activeList.lines,
    checked: activeList.checked,
    activeList,
    nearby,
    // Zahl am Tab „Korb“: verschiedene Artikel (wie „4 Artikel“ auf Start), nicht die Summe der Mengen.
    cartCount: activeList.lines.length,
    // „Oft gekauft“ auf Start zählt jedes Hineinlegen und Abhaken, nur auf dem Gerät (lib/often-bought.ts).
    addToCart: (productId, quantity = 1) => {
      noteBought(productId);
      updateActive((list) => {
        const existing = list.lines.find((line) => line.productId === productId);
        const lines = existing
          ? list.lines.map((line) =>
              line.productId === productId ? { ...line, quantity: line.quantity + quantity } : line,
            )
          : [...list.lines, { productId, quantity }];
        return { ...list, lines };
      });
    },
    setQuantity,
    toggleChecked: (productId) => {
      if (!activeList.checked.includes(productId)) noteBought(productId, Date.now(), true);
      updateActive((list) => ({
        ...list,
        checked: list.checked.includes(productId)
          ? list.checked.filter((id) => id !== productId)
          : [...list.checked, productId],
      }));
    },
    clearChecked: () =>
      updateActive((list) => ({
        ...list,
        lines: list.lines.filter((line) => !list.checked.includes(line.productId)),
        checked: [],
      })),
    createList: (name, emoji, lines = [], shared) => {
      const list: ShoppingList = { id: newId(), name, emoji, lines, checked: [], createdAt: new Date().toISOString(), shared };
      setState((current) => ({ ...current, lists: [...current.lists, list], activeListId: list.id }));
      return list.id;
    },
    copyForShopping: (id) => {
      const copyId = newId();
      const createdAt = new Date().toISOString();
      setState((current) => {
        const source = current.lists.find((list) => list.id === id);
        if (!source?.lines.length) return current;
        const copy: ShoppingList = {
          id: copyId, createdAt, name: shoppingCopyName(source.name, current.lists), emoji: source.emoji,
          lines: source.lines.map((line) => ({ ...line })), checked: [],
        };
        const choice = current.planChoices[source.id];
        return {
          ...current,
          lists: [...current.lists, copy],
          activeListId: copy.id,
          planChoices: choice ? { ...current.planChoices, [copy.id]: choice } : current.planChoices,
        };
      });
    },
    updateList: (id, changes) =>
      setState((current) => ({
        ...current,
        lists: current.lists.map((list) => (list.id === id ? { ...list, ...changes } : list)),
      })),
    replaceListContent: (id, lines, checked) =>
      setState((current) => ({
        ...current,
        lists: current.lists.map((list) => (list.id === id ? { ...list, lines, checked } : list)),
      })),
    updateCloud: (change) =>
      setState((current) => {
        const next = change({
          lists: current.lists,
          activeListId: current.activeListId,
          cloudMigrated: current.cloudMigrated,
          pendingCloudDeletes: current.pendingCloudDeletes,
        });
        if (next.lists.length === 0) return current;
        if (
          next.lists === current.lists && next.activeListId === current.activeListId
          && next.cloudMigrated === current.cloudMigrated && next.pendingCloudDeletes === current.pendingCloudDeletes
        ) {
          return current;
        }
        const activeListId = next.lists.some((list) => list.id === next.activeListId) ? next.activeListId : next.lists[0].id;
        return { ...current, ...next, activeListId };
      }),
    // Gemeinsame Listen gleicht der FamilyProvider wie jede andere Änderung ab (Artikel werden entfernt).
    clearList: (listId) =>
      setState((current) => ({ ...current, lists: clearListContent(current.lists, listId ?? current.activeListId) })),
    deleteList: (id) =>
      setState((current) => {
        // Mindestens eine Liste bleibt bestehen.
        if (current.lists.length <= 1) return current;
        const removed = current.lists.find((list) => list.id === id);
        const lists = current.lists.filter((list) => list.id !== id);
        // Eigene Konto-Listen auch im Konto löschen (sicher auch offline, über die Warteschlange).
        // Gruppenlisten und abgemeldete Kopien nur hier: abgemeldet bleibt alles auf dem Gerät.
        const remoteId = removed?.shared && listRoute(removed) === 'personal' ? removed.shared.listId : undefined;
        return {
          ...current,
          lists,
          activeListId: current.activeListId === id ? lists[0].id : current.activeListId,
          pendingCloudDeletes: remoteId ? [...new Set([...current.pendingCloudDeletes, remoteId])] : current.pendingCloudDeletes,
        };
      }),
    setActiveList: (id) => setState((current) => ({ ...current, activeListId: id })),
    planChoice: state.planChoices[activeList.id] ?? AUTO_CHOICE,
    setPlanChoice: (choice, listId) =>
      setState((current) => {
        const id = listId ?? current.activeListId;
        const rest = Object.fromEntries(Object.entries(current.planChoices).filter(([key]) => key !== id));
        return { ...current, planChoices: choice.kind === 'auto' ? rest : { ...rest, [id]: choice } };
      }),
    finishShopping: (plan, priced) => {
      const done = activeList.lines.filter((line) => activeList.checked.includes(line.productId));
      if (done.length === 0 || !plan.storeIds.length) return undefined;
      const assignments = Object.fromEntries(plan.items.flatMap((item) => item.storeId ? [[item.productId, item.storeId]] : []));
      const trip: CompletedTrip = {
        id: newId(),
        listName: activeList.name,
        storeId: plan.storeIds[0],
        storeIds: plan.storeIds.length > 1 ? plan.storeIds : undefined,
        finishedAt: new Date().toISOString(),
        ...tripSummary(done, priced, plan.storeIds[0], activeStoreIds, assignments),
      };
      setState((current) => ({
        ...current,
        trips: [trip, ...current.trips].slice(0, MAX_TRIPS),
        lists: current.lists.map((list) =>
          list.id === activeList.id
            ? { ...list, lines: list.lines.filter((line) => !list.checked.includes(line.productId)), checked: [] }
            : list,
        ),
      }));
      return trip;
    },
    inbox,
    unreadCount: inbox.filter((item) => !item.read).length,
    markInboxRead: (ids) =>
      setState((current) => ({
        ...current,
        inboxRead: [...new Set([...current.inboxRead, ...ids])].slice(-MAX_INBOX_IDS),
      })),
    dismissInboxItem: (id) =>
      setState((current) => ({ ...current, inboxDismissed: [...current.inboxDismissed, id].slice(-MAX_INBOX_IDS) })),
    toggleFavorite: (productId) =>
      setState((current) => ({
        ...current,
        favorites: current.favorites.includes(productId)
          ? current.favorites.filter((id) => id !== productId)
          : [...current.favorites, productId],
      })),
    // Neuer Standort: gefundene Ketten ersetzen die bisherigen Maerkte und werden aktiv.
    setLocation: (location, nearby) =>
      setState((current) => ({
        ...current,
        location,
        stores: nearby.stores,
        branches: nearby.branches,
        storesFromOsm: true,
        activeStoreIds: nearby.stores.map((store) => store.id),
      })),
    getStore: (id) =>
      state.stores.find((store) => store.id === id) ?? {
        id,
        name: getChain(id).name,
        address: 'Nicht im Umkreis',
        latitude: state.location.latitude,
        longitude: state.location.longitude,
        distanceKm: Number.NaN,
        branchCount: 0,
      },
    toggleStore: (storeId) =>
      setState((current) => {
        const active = current.activeStoreIds.includes(storeId);
        // Mindestens ein Markt bleibt aktiv, sonst gibt es nichts zu vergleichen.
        if (active && current.activeStoreIds.length === 1) {
          return current;
        }
        return {
          ...current,
          activeStoreIds: active
            ? current.activeStoreIds.filter((id) => id !== storeId)
            : [...current.activeStoreIds, storeId],
        };
      }),
    updateNotifications: (changes) =>
      setState((current) => ({ ...current, notifications: { ...current.notifications, ...changes } })),
    updateConsent: (changes) => setState((current) => ({ ...current, consent: { ...current.consent, ...changes } })),
    saveAlarm: (alarm) =>
      setState((current) => ({
        ...current,
        alarms: [...current.alarms.filter((item) => item.productId !== alarm.productId), alarm],
      })),
    removeAlarm: (productId) =>
      setState((current) => ({ ...current, alarms: current.alarms.filter((item) => item.productId !== productId) })),
    resetAllData: () => {
      AsyncStorage.multiRemove(OTHER_STORAGE_KEYS).catch(() => undefined);
      // „Zuletzt angesehen“ auch in der laufenden App leeren, nicht erst nach dem Neustart.
      clearRecentProducts();
      clearOftenBought();
      clearShareHint();
      setState(initialState);
    },
    completeOnboarding: () => setState((current) => ({ ...current, onboarded: true })),
    markTutorialSeen: () => setState((current) => (current.tutorialVersion >= TUTORIAL_VERSION && current.tutorialSeen
      ? current
      : { ...current, tutorialSeen: true, tutorialVersion: TUTORIAL_VERSION })),
    tutorialHint: showTutorialHint(state),
    restartOnboarding: () => setState((current) => ({ ...current, onboarded: false })),
    addRecentSearch: (term) => {
      const clean = term.trim();
      if (clean.length < 2) return;
      setState((current) => ({
        ...current,
        recentSearches: [clean, ...current.recentSearches.filter((item) => item.toLowerCase() !== clean.toLowerCase())].slice(
          0,
          MAX_RECENT_SEARCHES,
        ),
      }));
    },
    removeRecentSearch: (term) =>
      setState((current) => ({ ...current, recentSearches: current.recentSearches.filter((item) => item !== term) })),
    priceData,
    reloadPrices,
  };

  return <AppStateContext.Provider value={value}>{children}</AppStateContext.Provider>;
}

export function useAppState(): AppState {
  const context = useContext(AppStateContext);
  if (!context) {
    throw new Error('useAppState muss innerhalb von AppStateProvider genutzt werden.');
  }
  return context;
}
