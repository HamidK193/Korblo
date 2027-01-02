import { Fragment, StrictMode, Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { BookOpen, ChevronDown, ChevronRight, Clock, Home, LayoutGrid, List, Moon, Search, ShieldCheck, ShoppingBasket, SlidersHorizontal, Sun, Tag, UserRound, X, type LucideIcon } from "lucide-react";
import { useTheme } from "./theme";
import { categories, demoProducts, type GroceryProduct } from "./data";
import {
  buildCartLines,
  filterProductsForComparison,
  getBestRetailerPrices,
  getCheapest,
  getFeaturedOffers,
  isObservationActive,
  nearestChainStore,
  nearestStoreForPrice,
  type Cart,
  type StoreScope
} from "./comparison";
import { buildCartShareUrl } from "./cartShare";
import { addItem, cartItemCount, changeQuantity, clearCart, removeItem, restoreItems } from "./cart";
import { BarcodeSearch } from "./BarcodeSearch";
import { useCatalogSearch } from "./useCatalogSearch";
import { HouseholdBasicSuggestion } from "./HouseholdBasicSuggestion";
import { browserBasicProduct } from "./householdBasics";
import { browserBasicTypeId, isBrowserBasicId } from "./listIds";
import { MAX_CATALOG_SEARCH_LENGTH, type CatalogArticle } from "./articleCatalog";
import { lowestBasicOffers, pricedFirst } from "./unpriced";
import { formatReferenceAmount, loadAllBasicOffers, loadBasicOffers, loadBasicSummaries, type BasicOffer, type BasicSummary } from "./basics";
import { basicProduct, onlyBasicProducts } from "./basicProducts";
import { useBasicImagesVersion } from "./kiBasics";
import { BasicsSection } from "./BasicsSection";
import { loadProducts, supabase, type ProductLoadResult } from "./supabase";
import { loadNearbyStores, locationErrorText, type GeoPoint, type StoreInfo } from "./stores";
import { chainForRetailer, chainName, chains, type ChainId } from "./chains";
import { CategoryIcon, categoryTint } from "./categoryIcons";
import { NBSP, formatEuro } from "./format";
import { effectiveSortMode, isFresh, isSortMode, sortOptions, sortProducts, unitGroups, type SortMode } from "./productSort";
import {
  DEFAULT_RADIUS_KM,
  MAX_AGE_DAYS,
  RADIUS_OPTIONS,
  isBioProduct,
  isOfferPrice,
  isPrivateLabel,
  nearestRadius,
  withRecentPrices
} from "./searchFilters";
import { allMarkets, inMyMarkets, isAllMarkets, loadMyMarkets, offersInMyMarkets, saveMyMarkets } from "./myMarkets";
import { MyMarkets } from "./MyMarkets";
import { matchingCategory, searchItems } from "./searchWords";
import { searchKindSuggestions } from "./searchKinds";
import { displayTitle } from "./productTitle";
import type { BasketListParts, BasketModel } from "./CartPanel";
import { basketCountText, distanceLabel } from "./basketText";
import type { BasketView } from "./CheckoutPage";
import { favoriteProducts, loadChecked, loadFavorites, saveChecked, saveFavorites, toggleChecked, toggleFavorite, tripSummary, type TripSummary } from "./shopping";
import { HomeBasket } from "./HomeBasket";
import { ShareHint } from "./ShareBasket";
import type { ShareStart } from "./ShareBasketDialog";
import { markShareHintDone, readShareHintDone, rememberShareIntent, sharedGroupOf, showShareHint, takeShareIntent } from "./together";
import { loadShoppingHistory, noteShopping, oftenBoughtIds, saveShoppingHistory } from "./oftenBought";
import { CategoryCircles, SectionHead } from "./HomeSections";
import { ScrollRail } from "./ScrollRail";
import { ProductCard } from "./ProductCard";
import { detailCartId, resolveDetailProduct } from "./detailProduct";
import { hasPendingImage, imageState, preloadImages, useImageStates, withLoadedImage } from "./imageReady";
import { RowPlaceholder } from "./RowPlaceholder";
import { HOME_CANDIDATES, HOME_ROW_LIMIT, hasImage, reducedRow } from "./homeRows";
import type { PriceWithStore } from "./comparison";
import { loadStartPage, startQueryKey, type StartItem, type StartPage } from "./startPage";
import { ChainLogo, Wordmark, plural } from "./ui";
import { ErrorBoundary } from "./ErrorBoundary";
import { AccountButton } from "./AccountButton";
import { LocationPicker } from "./LocationPicker";
import { ShopHeader, chainFromUrl, type ShopChain } from "./ShopHeader";
import { takeInviteFromUrl } from "./invite";
import { useLinkInvite } from "./useLinkInvite";
import { authPreviewMode, lazyAuthService, lazyListService, useAuth, type AuthController } from "./useAccount";
import { lazyService, loadSupabaseClient, supabaseConfigured } from "./supabaseClient";
import { usePlusStatus } from "./plus";
import { supabasePriceAlertService, usePriceAlerts, type PriceAlertService } from "./priceAlerts";
import { useCloudBasket } from "./useCloudBasket";
import { articleProduct, personalDisplayName } from "./cloudLists";
import { loadPlanChoices, planForList, savePlanChoices, withPlanChoice, type PlanChoice } from "./listPlan";
import {
  MAX_RECENT_PRODUCTS,
  MAX_RECENT_SEARCHES,
  loadRecentProducts,
  loadRecentSearches,
  loadViewMode,
  pushRecent,
  sameTerm,
  saveRecentProducts,
  saveRecentSearches,
  saveViewMode,
  type ViewMode
} from "./recent";
import "./shop.css";

type StoreLoadState = "idle" | "loading" | "loaded" | "failed";
// Tabs wie in den Apps: Start · Suche („products“) · Angebote · Korb · Profil; der Artikelkatalog hängt an der Suche.
type Section = "start" | "products" | "offers" | "catalog" | "basket" | "profile" | "plus";
type CompletedTrip = { summary: TripSummary; remaining: number };
type PlusReturnTarget = {
  section: Exclude<Section, "plus">;
  hash: string;
  shoppingState?: { userId: string | undefined; shopping: boolean; trip: CompletedTrip | null };
};
type PriceNotice = "demo" | "observed" | "mixed";
type Removal = { label: string; items: Cart };

const LOCATION_STORAGE_KEY = "preisfuchs-location-v1";
// Seiten und Dialoge, die Start nicht zeigt, kommen erst bei Bedarf (Start-Paket klein halten, Messung 14.12.2026).
const CatalogBrowser = lazy(() => import("./CatalogBrowser").then((module) => ({ default: module.CatalogBrowser })));
const CheckoutPage = lazy(() => import("./CheckoutPage").then((module) => ({ default: module.CheckoutPage })));
const ShoppingMode = lazy(() => import("./ShoppingMode").then((module) => ({ default: module.ShoppingMode })));
const TripDone = lazy(() => import("./ShoppingMode").then((module) => ({ default: module.TripDone })));
const FavoritesView = lazy(() => import("./FavoritesView").then((module) => ({ default: module.FavoritesView })));
const ReceiptScanDialog = lazy(() => import("./ReceiptScanDialog").then((module) => ({ default: module.ReceiptScanDialog })));
const ProductDetailDialog = lazy(() => import("./ProductDetailDialog").then((module) => ({ default: module.ProductDetailDialog })));
const ProfilePage = lazy(() => import("./ProfilePage").then((module) => ({ default: module.ProfilePage })));
const CartPanel = lazy(() => import("./CartPanel").then((module) => ({ default: module.CartPanel })));
const ListBar = lazy(() => import("./BasketList").then((module) => ({ default: module.ListBar })));
const ListExtras = lazy(() => import("./BasketList").then((module) => ({ default: module.ListExtras })));
const PlusPage = lazy(() => import("./PlusPage").then((module) => ({ default: module.PlusPage })));
const ShareBasketDialog = lazy(() => import("./ShareBasketDialog").then((module) => ({ default: module.ShareBasketDialog })));

const AUTO_CHOICE: PlanChoice = { kind: "auto" };
// Einmal pro Seite: Supabase-Anmeldung (oder die Vorschau ohne Netz, siehe useAccount.ts).
// Der volle Supabase-Client kommt erst nach dem Start (supabaseClient.ts); die Dienste laden ihn beim ersten Aufruf.
const authService = lazyAuthService();
const listService = lazyListService();
// Preisalarme (docs/PREISALARME.md); die Vorschau ohne Netz hat keine.
const alertService = supabaseConfigured && !authPreviewMode
  ? lazyService<PriceAlertService>((client) => supabasePriceAlertService(client!), [], ["load"])
  : null;
// Einladungslink (?einladung=CODE): Code merken, Adresse aufräumen, Profil öffnen.
const invitedAtStart = takeInviteFromUrl();

function initialSection(): Section {
  if (new URLSearchParams(window.location.search).has("cart")) return "basket";
  if (window.location.hash === "#plus") return "plus";
  if (window.location.hash === "#preise" || window.location.hash === "#suche") return "products";
  if (window.location.hash === "#angebote") return "offers";
  if (["#profil", "#anmelden", "#gruppen", "#listen", "#alarme"].includes(window.location.hash) || invitedAtStart) return "profile";
  // Rückkehr von Google/Apple: ?code= bzw. ?error= gehört zur Anmeldung im Profil.
  const params = new URLSearchParams(window.location.search);
  if (params.has("code") || params.has("error_description")) return "profile";
  if (window.location.hash === "#korb") return "basket";
  if (chainFromUrl()) return "products";
  return "start";
}

// PLZ aus der Erklärungsseite (/app/?plz=12345): übernehmen und aus der Adresse entfernen.
const postcodeFromUrl = (() => {
  const url = new URL(window.location.href);
  const raw = url.searchParams.get("plz");
  if (raw === null) return null;
  url.searchParams.delete("plz");
  window.history.replaceState(window.history.state, "", url);
  const digits = raw.replace(/\D/g, "");
  return digits.length === 5 ? digits : null;
})();

const LISTING_PREFS_KEY = "korblo-listing-v1";
// Lange Listen (mit „Auch Artikel ohne Preis“ mehrere Tausend) in Schritten zeigen.
const LIST_PAGE_SIZE = 60;
const SEARCH_GROUP_SIZE = 6;
const categoryIds = new Set(categories.map((category) => category.id));
const searchCategories = categories.filter((category) => category.id !== "Sonstiges");

// Suchtext eines Produkts: Marke, Name, Produktart und Packung, aber nicht der Kategoriename.
function searchText(product: GroceryProduct) {
  const type = product.productType && !categoryIds.has(product.productType) ? product.productType : "";
  return [product.brand, product.name, type, product.packageSize].filter(Boolean).join(" ");
}

type ListingPrefs = {
  onlyNearby: boolean;
  onlyRecent: boolean;
  onlyBasics: boolean;
  onlyOffers: boolean;
  onlyBio: boolean;
  onlyPrivateLabel: boolean;
  sort: SortMode;
};

function readListingPrefs(): ListingPrefs {
  try {
    const stored = JSON.parse(window.localStorage.getItem(LISTING_PREFS_KEY) ?? "{}") as Partial<Record<keyof ListingPrefs, unknown>>;
    return {
      onlyNearby: stored.onlyNearby !== false,
      onlyRecent: stored.onlyRecent === true,
      onlyBasics: stored.onlyBasics === true,
      onlyOffers: stored.onlyOffers === true,
      onlyBio: stored.onlyBio === true,
      onlyPrivateLabel: stored.onlyPrivateLabel === true,
      sort: isSortMode(stored.sort) ? stored.sort : "recommended"
    };
  } catch {
    return {
      onlyNearby: true, onlyRecent: false, onlyBasics: false, onlyOffers: false, onlyBio: false, onlyPrivateLabel: false, sort: "recommended"
    };
  }
}

// Standort nur im eigenen Browser merken (keine feste Region als Vorgabe). Ältere Umkreise (z. B. 30 km)
// gelten als nächste Stufe (searchFilters.ts).
function readLocation() {
  try {
    const stored = JSON.parse(window.localStorage.getItem(LOCATION_STORAGE_KEY) ?? "{}") as { postcode?: unknown; radiusKm?: unknown };
    return {
      postcode: postcodeFromUrl ?? (typeof stored.postcode === "string" && /^\d{0,5}$/.test(stored.postcode) ? stored.postcode : ""),
      radiusKm: nearestRadius(stored.radiusKm)
    };
  } catch {
    return { postcode: postcodeFromUrl ?? "", radiusKm: DEFAULT_RADIUS_KM };
  }
}

function App() {
  const [query, setQuery] = useState("");
  const [postcode, setPostcode] = useState(() => readLocation().postcode);
  const [radiusKm, setRadiusKm] = useState(() => readLocation().radiusKm);
  const [locationOpen, setLocationOpen] = useState(false);
  // Kassenbon scannen aus der Mitmach-Karte auf Start.
  const [scanning, setScanning] = useState(false);
  // Am Handy stehen die Schalter hinter „Filter (n)“, damit die ersten Artikel sofort sichtbar sind.
  const [filtersOpen, setFiltersOpen] = useState(false);
  // Markt-Ansicht: nur Artikel mit beobachtetem Preis bei dieser Kette (?markt=edeka).
  const [activeChain, setActiveChain] = useState<ChainId | null>(chainFromUrl);
  const [products, setProducts] = useState<GroceryProduct[]>(demoProducts);
  const [stores, setStores] = useState<StoreInfo[]>([]);
  // Märkte des zuletzt geladenen Standorts; null = kein Standort, dann zählt jede Kette.
  const [storeScope, setStoreScope] = useState<StoreScope>(null);
  const [storeState, setStoreState] = useState<StoreLoadState>("idle");
  const [storeError, setStoreError] = useState("");
  const [locationLabel, setLocationLabel] = useState("");
  // Mitte der PLZ für die Karte mit Filialen; null ohne geladenen Standort.
  const [storeCenter, setStoreCenter] = useState<GeoPoint | null>(null);
  // Beim Öffnen sofort suchen; danach erst nach einer Tipp-Pause.
  const firstStoreLookup = useRef(true);
  const [loadResult, setLoadResult] = useState<ProductLoadResult>({
    products: demoProducts,
    source: "demo",
    message: "Daten werden geladen."
  });
  const [activeCategoryId, setActiveCategoryId] = useState("all");
  // Filter und Sortierung bei „Preise vergleichen“ (Konzept „WebApp“); im Browser gemerkt.
  const [onlyNearby, setOnlyNearby] = useState(() => readListingPrefs().onlyNearby);
  const [onlyRecent, setOnlyRecent] = useState(() => readListingPrefs().onlyRecent);
  // „Nur Basics“: nur markenübergreifende Produkttypen statt aller Artikel (Standard: alle).
  const [onlyBasics, setOnlyBasics] = useState(() => readListingPrefs().onlyBasics);
  // „Nur Angebote“, „Bio“ und „Eigenmarke“: gleiche Namen und Regeln wie in den Apps (searchFilters.ts).
  const [onlyOffers, setOnlyOffers] = useState(() => readListingPrefs().onlyOffers);
  const [onlyBio, setOnlyBio] = useState(() => readListingPrefs().onlyBio);
  const [onlyPrivateLabel, setOnlyPrivateLabel] = useState(() => readListingPrefs().onlyPrivateLabel);
  const [sortMode, setSortMode] = useState<SortMode>(() => readListingPrefs().sort);
  // „Meine Märkte“: nur diese Ketten zählen bei Preisen, Karten und im Einkaufsplan (myMarkets.ts).
  const [myMarkets, setMyMarkets] = useState(() => loadMyMarkets());
  const [activeProductId, setActiveProductId] = useState(demoProducts[0].id);
  const [detail, setDetail] = useState<{ id: string; preview?: GroceryProduct } | null>(null);
  const detailProductId = detail?.id;
  const [productsLoaded, setProductsLoaded] = useState(false);
  // Startreihen, die nahe am sichtbaren Bereich sind: nur deren Bilder werden vorgeladen (die erste immer).
  const [nearRows, setNearRows] = useState<ReadonlySet<string>>(() => new Set(["first"]));
  const markRowNear = useCallback((row: string) => setNearRows((current) => current.has(row) ? current : new Set([...current, row])), []);
  const [section, setSection] = useState<Section>(initialSection);
  const plusReturn = useRef<PlusReturnTarget | null>(null);
  const [listManagerFromBasket, setListManagerFromBasket] = useState(false);
  // Kacheln oder Liste: gilt für Suche und Angebote gemeinsam und bleibt gespeichert (wie in den Apps).
  const [viewMode, setViewMode] = useState<ViewMode>(loadViewMode);
  // „Zuletzt angesehen“ (Start) und „Zuletzt gesucht“ (Suche ohne Suchwort): nur in diesem Browser.
  const [recentProductIds, setRecentProductIds] = useState<string[]>(loadRecentProducts);
  const [recentSearches, setRecentSearches] = useState<string[]>(loadRecentSearches);
  const [allCategories, setAllCategories] = useState(false);
  const [searchProductCache, setSearchProductCache] = useState<Record<string, GroceryProduct>>({});
  // Angebote: Auswahl der Märkte (leer = alle) und Sortierung; die Märkte klappen erst beim Tippen auf.
  const [offerChains, setOfferChains] = useState<Set<ChainId>>(() => new Set());
  const [offerMarketsOpen, setOfferMarketsOpen] = useState(false);
  const [offerSort, setOfferSort] = useState<SortMode>("discount");
  const auth = useAuth(authService);
  const { status: plusStatus, phase: plusStatusPhase, retry: retryPlusStatus } = usePlusStatus(supabaseConfigured ? loadSupabaseClient : null, auth.state.phase === "signed-in" ? auth.state.user : null, authPreviewMode);
  // Korb: abgemeldet im Browser, angemeldet die Liste aus dem Konto (wie in der App).
  const basketSync = useCloudBasket({
    service: listService,
    user: auth.state.phase === "signed-in" ? auth.state.user : null,
    authReady: auth.state.phase !== "loading",
    products,
    productsReady: productsLoaded
  });
  const linkInvite = useLinkInvite(invitedAtStart, basketSync);
  useEffect(() => {
    if (!linkInvite.groupId) return;
    setSection("profile");
  }, [linkInvite.groupId]);
  const priceAlerts = usePriceAlerts(alertService, auth.state.phase === "signed-in" ? auth.state.user?.id ?? null : null);
  const cart = basketSync.cart;
  const setCart = basketSync.updateCart;
  // Vor dem Abmelden offene Änderungen senden; nach dem Löschen des Kontos gehört die Kopie niemandem mehr.
  const accountAuth: AuthController = {
    ...auth,
    signOut: async () => {
      await basketSync.flush();
      return auth.signOut();
    },
    deleteAccount: async () => {
      const ok = await auth.deleteAccount();
      if (ok) basketSync.forgetLink();
      return ok;
    }
  };
  const [activeProductType, setActiveProductType] = useState<string | null>(null);
  const [includeAppDiscounts, setIncludeAppDiscounts] = useState(
    () => new URLSearchParams(window.location.search).get("app") === "1"
  );
  const [includePersonalizedDiscounts, setIncludePersonalizedDiscounts] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get("app") === "1" && params.get("personalized") === "1";
  });
  const [shareFeedback, setShareFeedback] = useState("");
  // Blatt „Korb teilen“ (Knopf „Teilen“ im Korb-Kopf, Hinweis-Karte, Rückkehr nach der Anmeldung).
  const [shareDialog, setShareDialog] = useState<ShareStart | null>(null);
  const [shareHintDone, setShareHintDone] = useState(readShareHintDone);
  const [removal, setRemoval] = useState<Removal | null>(null);
  // Korb: Umschalter „Einkauf · Favoriten“, Einkaufsmodus und „Einkauf erledigt!“ (wie in der Android-App).
  const [basketView, setBasketView] = useState<BasketView>("einkauf");
  const [history, setHistory] = useState(loadShoppingHistory);
  useEffect(() => saveShoppingHistory(history), [history]);
  const [favorites, setFavorites] = useState<string[]>(loadFavorites);
  const [checkedByList, setCheckedByList] = useState(loadChecked);
  const [shopping, setShopping] = useState(false);
  const [trip, setTrip] = useState<CompletedTrip | null>(null);
  const shoppingUserId = auth.state.user?.id;
  const rememberPlusReturn = useCallback((hash: string) => {
    if (section === "plus") return;
    plusReturn.current = {
      section,
      hash,
      shoppingState: section === "basket" ? { userId: shoppingUserId, shopping, trip } : undefined
    };
  }, [section, shoppingUserId, shopping, trip]);
  // „Mehr laden“: wie viele Karten der aktuellen Liste sichtbar sind (zurück auf eine Seite bei neuer Liste).
  const [paging, setPaging] = useState<{ key: string; count: number }>({ key: "", count: LIST_PAGE_SIZE });
  const [basics, setBasics] = useState<BasicSummary[]>([]);
  // Basics samt Angeboten fertig geladen (auch bei Fehlern); bis dahin hält Start den Platz der Reihe frei.
  const [basicsSettled, setBasicsSettled] = useState(false);
  // Angebote je Basics-Typ, sobald ein Typ geöffnet wurde oder im Korb liegt (für Produktblatt und Korb).
  const [basicOffers, setBasicOffers] = useState<Record<string, BasicOffer[]>>({});
  // Basics-Angebote der eigenen Märkte (Startseite und „Vergleichbar: … ab …“).
  const marketBasicOffers = useMemo(() => offersInMyMarkets(basicOffers, myMarkets), [basicOffers, myMarkets]);
  // Preis und Datum für „Vergleichbar: … ab …“ an Katalogartikeln ohne Preis: die günstigste Beobachtung je Typ.
  const lowestOffers = useMemo(() => lowestBasicOffers(marketBasicOffers), [marketBasicOffers]);
  const catalogAvailable = Boolean(supabase) && new URLSearchParams(window.location.search).get("demo") !== "app-rabatte";

  const searchTerm = query.trim();
  const exactBarcode = /^\d{8,14}$/.test(searchTerm);
  const pricedSearchOnly = Boolean(activeChain || onlyOffers || onlyRecent);
  const remoteSearch = useCatalogSearch(searchTerm, activeCategoryId === "all" ? "" : activeCategoryId,
    section === "products" && catalogAvailable && Boolean(searchTerm) && (!onlyBasics || exactBarcode), pricedSearchOnly);

  const basketNeedsPrices = auth.state.phase === "signed-in" || Object.keys(cart).length > 0;
  const catalogIsBusy = remoteSearch.loading || remoteSearch.result?.loadingMore;
  const searchHomepage = activeCategoryId === "all" && !activeChain && !onlyOffers;
  // Die Suche lädt Preise gezielt je Katalogseite. Sammelpreise folgen erst für Korb, Konto oder lokalen Rückfall.
  const searchNeedsPriority = section === "products" && catalogAvailable && (!onlyBasics || exactBarcode) && (
    searchTerm ? !remoteSearch.failed && (catalogIsBusy || !basketNeedsPrices) : searchHomepage
  );

  // Start aus einer Abfrage (RPC start_page, docs/START_RPC.md) mit der gerundeten PLZ-Mitte.
  // Alle Preise (Suche, Angebote, Korb) laden erst danach; scheitert die RPC, baut Start wie bisher aus ihnen.
  const [startCenter, setStartCenter] = useState<GeoPoint | null>(null);
  const [startPage, setStartPage] = useState<{ key: string; status: "loading" | "ok" | "failed"; data: StartPage | null }>({ key: "", status: "loading", data: null });
  const startWanted = catalogAvailable && postcode.trim().length === 5;
  const startQuery = startWanted && startCenter
    ? { center: startCenter, radiusKm, chains: myMarkets.size ? [...myMarkets] : null, includeApp: includeAppDiscounts }
    : null;
  const startKey = startQuery ? startQueryKey(startQuery) : "";
  const startActive = section === "start";
  useEffect(() => {
    if (!startActive || !startQuery || (startPage.key === startKey && startPage.status === "ok")) return;
    const controller = new AbortController();
    setStartPage((previous) => ({ key: startKey, status: "loading", data: previous.data }));
    loadStartPage(startQuery, controller.signal)
      .then((data) => { if (!controller.signal.aborted) setStartPage({ key: startKey, status: "ok", data }); })
      .catch(() => { if (!controller.signal.aborted) setStartPage({ key: startKey, status: "failed", data: null }); });
    return () => controller.abort();
    // startKey fasst startQuery zusammen. Eine fertige Antwort wird beim Tabwechsel wiederverwendet.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startKey, startActive]);
  // Gilt bis zur nächsten Antwort weiter (z. B. beim Ändern des Umkreises), nicht nach einem Fehler.
  const startData = startWanted && startPage.status !== "failed" ? startPage.data : null;
  // Alle Preise laden: sofort ohne Standort, beim Verlassen von Start oder Öffnen eines Produkts; sonst 3 s nach
  // der Start-Antwort (die Bilder der ersten Reihen sollen nicht mit 2 MB Preisdaten um die Leitung konkurrieren),
  // spätestens nach 10 s. Nach einem Fehler der RPC sofort.
  const [fullLoad, setFullLoad] = useState(() => !startWanted);
  const startSettled = startPage.status !== "loading" && startPage.key !== "";
  const fullLoadComplete = useRef(false);
  useEffect(() => {
    if (fullLoad) return;
    if (!startWanted || startPage.status === "failed" || section !== "start" || detailProductId) {
      setFullLoad(true);
      return;
    }
    const timer = window.setTimeout(() => setFullLoad(true), startSettled ? 3_000 : 10_000);
    return () => window.clearTimeout(timer);
  }, [fullLoad, startWanted, startSettled, startPage.status, section, detailProductId]);

  useEffect(() => {
    if (!fullLoad || searchNeedsPriority || fullLoadComplete.current) return;
    const controller = new AbortController();

    const apply = (result: ProductLoadResult) => {
      if (controller.signal.aborted) return;
      setProducts(result.products);
      setLoadResult(result);
      setProductsLoaded(true);
      setActiveProductId((current) =>
        result.products.some((product) => product.id === current) ? current : result.products[0]?.id ?? ""
      );
    };
    loadProducts(apply, controller.signal).then((result) => {
      if (controller.signal.aborted) return;
      fullLoadComplete.current = true;
      apply(result);
    }).catch((error: unknown) => {
      if (controller.signal.aborted) return;
      setLoadResult((previous) => ({ ...previous, message: error instanceof Error ? error.message : "Preise konnten nicht geladen werden." }));
      setProductsLoaded(true);
    });
    return () => controller.abort();
  }, [fullLoad, searchNeedsPriority]);

  // Direkte Links öffnen den Bereich auch, wenn die Web-App schon geladen ist.
  useEffect(() => {
    const linkedSections: Partial<Record<string, Section>> = {
      "#plus": "plus", "#alarme": "profile", "#listen": "profile", "#gruppen": "profile", "#korb": "basket"
    };
    const onHash = (event: HashChangeEvent) => {
      const next = linkedSections[window.location.hash];
      if (!next) return;
      if (next === "plus") rememberPlusReturn(new URL(event.oldURL).hash);
      setDetail(null);
      setSection(next);
      window.scrollTo({ top: 0 });
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, [rememberPlusReturn]);

  useEffect(() => {
    try {
      window.localStorage.setItem(LOCATION_STORAGE_KEY, JSON.stringify({ postcode, radiusKm }));
    } catch {
      // Ohne Speicher bleibt der Standort nur für diesen Besuch.
    }
  }, [postcode, radiusKm]);

  useEffect(() => {
    const normalizedPostcode = postcode.trim();
    if (normalizedPostcode.length !== 5) {
      setStores([]);
      setStoreScope(null);
      setStoreState("idle");
      setLocationLabel("");
      setStoreCenter(null);
      return;
    }

    let isMounted = true;
    setStoreState("loading");

    const timeout = window.setTimeout(() => {
      loadNearbyStores(normalizedPostcode, radiusKm, (center) => { if (isMounted) setStartCenter(center); })
        .then((result) => {
          if (!isMounted) return;
          setStores(result.stores);
          setStoreScope(result.stores);
          setLocationLabel(result.locationLabel === "Ort" ? "" : result.locationLabel);
          setStoreCenter(result.center);
          setStoreState("loaded");
        })
        .catch((error: unknown) => {
          if (!isMounted) return;
          setStores([]);
          setStoreScope(null);
          setLocationLabel("");
          setStoreCenter(null);
          setStoreState("failed");
          // Immer ein deutscher Satz, auch bei „Failed to fetch“ (stores.ts).
          setStoreError(locationErrorText(error));
        });
    }, firstStoreLookup.current ? 0 : 1_100);
    firstStoreLookup.current = false;

    return () => {
      isMounted = false;
      window.clearTimeout(timeout);
    };
  }, [postcode, radiusKm]);

  useEffect(() => {
    // Mit Start-Antwort erst zusammen mit allen Preisen (die Basics-Leiste kommt dann aus der RPC).
    if (!catalogAvailable || !fullLoad || searchNeedsPriority || basicsSettled) return;
    const controller = new AbortController();
    // Liefert ohne Basics-Ansicht oder bei Fehlern still eine leere Liste; der Abschnitt bleibt dann aus.
    // Zusammenfassungen und gleich alle Angebote: Die Karten rechnen damit wie das Produktblatt
    // (nur Standardketten, Datum des gezeigten Preises).
    loadBasicSummaries(controller.signal).then(async (rows) => {
      if (controller.signal.aborted) return;
      setBasics(rows);
      const all = await loadAllBasicOffers(rows.map((row) => row.id), controller.signal);
      if (all && !controller.signal.aborted) setBasicOffers((current) => ({ ...all, ...current }));
      if (!controller.signal.aborted) setBasicsSettled(true);
    });
    return () => controller.abort();
  }, [catalogAvailable, fullLoad, searchNeedsPriority, basicsSettled]);

  // Angebote der Basics-Typen laden, die geöffnet sind oder im Korb liegen (je Typ einmal);
  // bei „Nur Basics“ alle, damit jeder Typ mit seinen Preisen in der Liste steht.
  const basicIdsInUse = basics
    .map((basic) => basic.id)
    .filter((id) => (onlyBasics && section === "products") || id === detailProductId || Boolean(cart[id]))
    .sort()
    .join(",");
  useEffect(() => {
    const wanted = basicIdsInUse.split(",").filter((id) => id && !(id in basicOffers));
    if (!wanted.length) return;
    const controller = new AbortController();
    Promise.all(wanted.map((id) => loadBasicOffers(id, controller.signal))).then((rows) => {
      if (controller.signal.aborted) return;
      setBasicOffers((current) => ({ ...current, ...Object.fromEntries(wanted.map((id, index) => [id, rows[index]])) }));
    });
    return () => controller.abort();
  }, [basicIdsInUse, basicOffers]);

  // Teilen-Meldung („Kopiere diesen Link …“) gilt nur für den Korb, für den sie entstand.
  useEffect(() => {
    setShareFeedback("");
  }, [cart]);

  useEffect(() => {
    if (!removal) return;
    const timeout = window.setTimeout(() => setRemoval(null), 5_000);
    return () => window.clearTimeout(timeout);
  }, [removal]);

  useEffect(() => {
    const url = new URL(window.location.href);
    if (includeAppDiscounts) url.searchParams.set("app", "1");
    else url.searchParams.delete("app");
    if (includeAppDiscounts && includePersonalizedDiscounts) url.searchParams.set("personalized", "1");
    else url.searchParams.delete("personalized");
    if (activeChain && section === "products") url.searchParams.set("markt", activeChain);
    else url.searchParams.delete("markt");
    window.history.replaceState(window.history.state, "", url);
  }, [includeAppDiscounts, includePersonalizedDiscounts, activeChain, section]);

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [section]);

  // Alte Links (/app/#datenquellen): Datenquellen und Lizenzen stehen jetzt auf einer eigenen Seite.
  useEffect(() => {
    if (window.location.hash === "#datenquellen") window.location.replace(`${import.meta.env.BASE_URL}datenquellen/`);
  }, []);

  // „Zuletzt gesucht“: ein Suchwort zählt, wenn es kurz stehen bleibt (kein Eintrag je Tastendruck).
  useEffect(() => {
    const term = query.trim();
    if (section !== "products" || term.length < 2) return;
    const timeout = window.setTimeout(() => rememberSearch(term), 1_500);
    return () => window.clearTimeout(timeout);
  }, [query, section]);

  useEffect(() => {
    try {
      window.localStorage.setItem(LISTING_PREFS_KEY, JSON.stringify({ onlyNearby, onlyRecent, onlyBasics, onlyOffers, onlyBio, onlyPrivateLabel, sort: sortMode }));
    } catch {
      // Ohne Speicher gelten die Einstellungen nur bis zum Neuladen.
    }
  }, [onlyNearby, onlyRecent, onlyBasics, onlyOffers, onlyBio, onlyPrivateLabel, sortMode]);

  // Fällt der Standort weg (PLZ gelöscht oder Märkte nicht ladbar), gilt wieder „Empfohlen“.
  useEffect(() => {
    if (sortMode === "distance" && (postcode.trim().length !== 5 || storeState === "failed")) setSortMode("recommended");
  }, [postcode, sortMode, storeState]);

  // Basics-Typen als normale Produkte; sie ersetzen gleichnamige Standardprodukte (wie in der App).
  const basicImagesVersion = useBasicImagesVersion();
  const withBasics = useMemo(() => {
    void basicImagesVersion; // neu berechnen, sobald die Basics-Bilder aus der Datenbank geladen sind
    const extra = basics.flatMap((basic) => basicOffers[basic.id]?.length
      ? [basicProduct(basic, basicOffers[basic.id], { includeAppOffers: includeAppDiscounts })]
      : []);
    if (!extra.length) return products;
    const replaced = new Set(extra.map((product) => product.id));
    return [...products.filter((product) => !replaced.has(product.id)), ...extra];
  }, [basics, basicOffers, includeAppDiscounts, products, basicImagesVersion]);
  // Nur Preise aus „Meine Märkte“: so rechnen Suche, Karten, Produktblatt, Liste und Einkaufsplan gleich.
  const comparisonProducts = useMemo(
    () => filterProductsForComparison(withBasics, { includeAppDiscounts, includePersonalizedDiscounts })
      .map((product) => inMyMarkets(product, myMarkets)),
    [includeAppDiscounts, includePersonalizedDiscounts, myMarkets, withBasics]
  );
  // „Nur in meinem Umkreis“ aus: Preise aller Märkte; „Höchstens 14 Tage alt“: ältere Beobachtungen (Kalendertag,
  // deutsche Zeit) fallen weg, bevor der günstigste Preis bestimmt wird.
  const listingScope = onlyNearby ? storeScope : null;
  const listingPrices = (product: GroceryProduct) =>
    getBestRetailerPrices(onlyRecent ? withRecentPrices(product, MAX_AGE_DAYS) : product, listingScope);
  const pricesByProduct = useMemo(
    () => new Map(comparisonProducts.map((product) => [product.id, listingPrices(product)])),
    [comparisonProducts, listingScope, onlyRecent]
  );
  const pricesFor = (product: GroceryProduct) => pricesByProduct.get(product.id) ?? listingPrices(product);
  const chainPrice = (product: GroceryProduct, chainId: ChainId) =>
    getCheapest(pricesFor(product).filter((price) => chainForRetailer(price.retailer) === chainId));
  // Preis auf der Karte: in der Markt-Ansicht der Preis dieser Kette, sonst der günstigste.
  const cardPrice = (product: GroceryProduct) => activeChain ? chainPrice(product, activeChain) : getCheapest(pricesFor(product));
  const listingProducts = useMemo(
    () => onlyBasics ? onlyBasicProducts(comparisonProducts) : comparisonProducts,
    [comparisonProducts, onlyBasics]
  );
  const catalogProducts = useMemo(
    // Preisübersicht und Kategorien ohne Suchwort zeigen Artikel mit passenden Preisen.
    () => listingProducts.filter((product) => (pricesByProduct.get(product.id)?.length ?? 0) > 0),
    [listingProducts, pricesByProduct]
  );
  // Wie viele Artikel je Kette einen aktuellen Preis haben (für die Markt-Auswahl).
  const chainProductIds = useMemo(() => {
    const byChain = new Map<ChainId, Set<string>>();
    for (const product of comparisonProducts) {
      for (const price of pricesByProduct.get(product.id) ?? []) {
        const chainId = chainForRetailer(price.retailer);
        if (!chainId) continue;
        const ids = byChain.get(chainId) ?? new Set<string>();
        ids.add(product.id);
        byChain.set(chainId, ids);
      }
    }
    return byChain;
  }, [comparisonProducts, pricesByProduct]);
  const shopProducts = useMemo(() => {
    if (!activeChain) return catalogProducts;
    const ids = chainProductIds.get(activeChain);
    return ids ? listingProducts.filter((product) => ids.has(product.id)) : [];
  }, [activeChain, catalogProducts, chainProductIds, listingProducts]);
  const comparableCatalogArticles = useMemo(() => {
    const articles = new Map<string, string>();
    if (section === "catalog") {
      for (const product of comparisonProducts) {
        if (product.articleId && (pricesByProduct.get(product.id)?.length ?? 0) > 0) {
          articles.set(product.articleId, product.id);
        }
      }
    }
    return articles;
  }, [section, comparisonProducts, pricesByProduct]);
  const appDiscountCount = useMemo(
    () => products.reduce(
      (count, product) => count + product.prices.filter(
        (price) => price.requiresApp && !price.personalized && isObservationActive(price)
      ).length,
      0
    ),
    [products]
  );
  const personalizedDiscountCount = useMemo(
    () => products.reduce(
      (count, product) => count + product.prices.filter((price) => price.personalized && isObservationActive(price)).length,
      0
    ),
    [products]
  );

  // Suche: Wortanfänge vor Wortenden, Umlaute tolerant, Kategorienamen zählen nicht (searchWords.ts).
  const search = useMemo(
    () => query.trim() ? searchItems(shopProducts, query, searchText) : undefined,
    [shopProducts, query]
  );
  // Die Kategorie wirkt auch auf eine Suche (Filter „Kategorie“ wie in den Apps).
  const categoryProducts = useMemo(() => {
    const base = search ? search.items : shopProducts;
    if (activeCategoryId === "all") return base;
    return base.filter((product) => product.category === activeCategoryId);
  }, [activeCategoryId, shopProducts, search]);

  const productTypeOptions = useMemo(() => {
    const counts = new Map<string, number>();
    categoryProducts.forEach((product) => {
      const productType = productTypeLabel(product);
      counts.set(productType, (counts.get(productType) ?? 0) + 1);
    });
    return Array.from(counts.entries()).map(([label, count]) => ({ label, count }));
  }, [categoryProducts]);

  const visibleProducts = useMemo(() => {
    const typed = query.trim() || activeCategoryId === "all" || !activeProductType
      ? categoryProducts
      : categoryProducts.filter((product) => productTypeLabel(product) === activeProductType);
    if (!onlyOffers && !onlyBio && !onlyPrivateLabel) return typed;
    // „Nur Angebote“: ein Angebot unter den gezeigten Preisen (Umkreis, Alter, in der Markt-Ansicht nur diese Kette).
    const hasOffer = (product: GroceryProduct) => (pricesByProduct.get(product.id) ?? []).some(
      (price) => isOfferPrice(price) && (!activeChain || chainForRetailer(price.retailer) === activeChain)
    );
    return typed.filter((product) => (!onlyBio || isBioProduct(product))
      && (!onlyPrivateLabel || isPrivateLabel(product))
      && (!onlyOffers || hasOffer(product)));
  }, [activeCategoryId, activeChain, activeProductType, categoryProducts, onlyBio, onlyOffers, onlyPrivateLabel, pricesByProduct, query]);

  useEffect(() => {
    if (query.trim()) return;
    if (!productTypeOptions.length) {
      setActiveProductType(null);
      return;
    }
    // Ohne Auswahl zeigt die Kategorie alle Produktarten („Alle“).
    if (activeProductType && !productTypeOptions.some((option) => option.label === activeProductType)) {
      setActiveProductType(null);
    }
  }, [activeProductType, productTypeOptions, query]);

  useEffect(() => {
    if (!visibleProducts.length) return;
    if (!visibleProducts.some((product) => product.id === activeProductId)) {
      setActiveProductId(visibleProducts[0].id);
    }
  }, [activeProductId, visibleProducts]);

  const activeProduct =
    catalogProducts.find((product) => product.id === activeProductId) ?? visibleProducts[0] ?? comparisonProducts[0];
  const activeCategory = categories.find((category) => category.id === activeCategoryId);
  const detailProduct = detail ? resolveDetailProduct(comparisonProducts, detail.id, detail.preview) : undefined;
  const sheetCartId = detail && detailProduct ? detailCartId(cart, detail.id, detailProduct.id) : "";
  // Nachgeladene Artikel aus der App (ohne Preise) gehören mit in den Korb.
  const basketProducts = useMemo(() => {
    const known = new Set(comparisonProducts.map((product) => product.id));
    const cached = filterProductsForComparison(Object.values(searchProductCache), { includeAppDiscounts, includePersonalizedDiscounts })
      .map((product) => inMyMarkets(product, myMarkets));
    // Lokale Haushalts-Basics bleiben nach einem Neustart auch ohne neue Suchabfrage auflösbar.
    void basicImagesVersion;
    const browserBasics = Object.keys(cart).flatMap((id) => {
      const typeId = browserBasicTypeId(id);
      const product = typeId ? browserBasicProduct(typeId) : undefined;
      return product ? [product] : [];
    });
    const extra = [...cached, ...browserBasics, ...basketSync.extraProducts]
      .filter((product) => !known.has(product.id) && Boolean(known.add(product.id)));
    return extra.length ? [...comparisonProducts, ...extra] : comparisonProducts;
  }, [cart, comparisonProducts, basketSync.extraProducts, searchProductCache, myMarkets, includeAppDiscounts,
    includePersonalizedDiscounts, basicImagesVersion]);
  const cartLines = useMemo(
    () => buildCartLines(cart, basketProducts, storeScope),
    [cart, basketProducts, storeScope]
  );
  // Marktwahl je Liste (docs/LISTE_PLAN.md); ohne Konto gilt der Korb in diesem Browser.
  const [planChoices, setPlanChoices] = useState(loadPlanChoices);
  const activeListId = basketSync.activeList?.id;
  const planKey = activeListId ?? "browser";
  const planChoice = planChoices[planKey] ?? AUTO_CHOICE;
  useEffect(() => savePlanChoices(planChoices), [planChoices]);
  // Drei Märkte nur mit Korblo Plus (docs/LISTE_PLAN.md, Regel 6a).
  const threeMarkets = plusStatus.active;
  const plan = useMemo(() => planForList(cartLines, storeScope, planChoice, { threeMarkets }), [cartLines, storeScope, planChoice, threeMarkets]);
  const featuredOffers = useMemo(() => getFeaturedOffers(loadResult.source === "demo" ? catalogProducts : catalogProducts.filter(hasImage), storeScope), [catalogProducts, storeScope, loadResult.source]);
  const choosePlan = (choice: PlanChoice) => {
    setPlanChoices((current) => withPlanChoice(current, planKey, choice));
  };
  const copyBasket = async (listId: string) => {
    const choice = planChoices[listId] ?? AUTO_CHOICE;
    const copyId = await basketSync.copyForShopping(listId);
    if (copyId && choice.kind !== "auto") {
      setPlanChoices((current) => withPlanChoice(current, copyId, choice));
    }
  };
  // Zählung überall gleich: Zeilen („3 Artikel“) und Stück (Badge, „4 Stück“). Nach dem Laden zählen nur
  // Artikel, die der Korb zeigen kann, plus die Artikel aus der App, die die Website noch nicht kennt.
  const unresolvedPieces = basketSync.unresolved.reduce((sum, item) => sum + item.quantity, 0);
  const ownLineCount = productsLoaded ? cartLines.length : Object.keys(cart).length;
  const ownPieceCount = productsLoaded ? cartLines.reduce((sum, line) => sum + line.quantity, 0) : cartItemCount(cart);
  const cartCount = ownPieceCount + unresolvedPieces;
  const basketLineCount = ownLineCount + basketSync.unresolved.length;
  const basket: BasketModel = {
    cartLines, plan, loading: !productsLoaded, onChoose: choosePlan, onOpenPlus: () => go("plus"), lineCount: basketLineCount, pieceCount: cartCount
  };
  const listParts: BasketListParts | undefined = basketSync.mode !== "local" || basketSync.account || basketSync.replacedCart
    ? {
      bar: <ListBar basket={basketSync} onManage={openListManager} />,
      extras: <ListExtras basket={basketSync} />,
      hasExtras: basketSync.unresolved.length + basketSync.checked.length > 0,
      localOnlyIds: basketSync.localOnlyIds,
      byOthers: basketSync.byOthers
    }
    : undefined;
  // Gemeinsam einkaufen: geteilter Korb, Namen der anderen und die einmalige Hinweis-Karte.
  const signedIn = auth.state.phase === "signed-in";
  const activeGroup = sharedGroupOf(basketSync.account, basketSync.activeList);
  const togetherNames = basketSync.others.map((member) => member.displayName);
  // Eigener Name in einer neuen Gruppe: wie in den eigenen Körben, sonst aus der Adresse.
  const ownDisplayName = basketSync.account?.overview.members
    .find((member) => member.userId === basketSync.userId && member.householdId === basketSync.account?.personalId)?.displayName.trim()
    || personalDisplayName(auth.state.user?.email);
  const finishShareHint = () => {
    markShareHintDone();
    setShareHintDone(true);
  };
  const shareHintVisible = showShareHint({
    lineCount: basketLineCount,
    shared: Boolean(activeGroup),
    done: shareHintDone,
    // Nur eine Hinweis-Karte: nicht neben Speicherhinweis oder geteiltem Link.
    otherHint: Boolean(basketSync.note || basketSync.sharedOffer || basketSync.replacedCart)
  });
  // Nach der Anmeldung (Code oder Google/Apple): sobald die Körbe des Kontos da sind, zurück zu „Gemeinsam bearbeiten“.
  const basketSettled = signedIn && basketSync.mode !== "connecting" && Boolean(basketSync.account || basketSync.note);
  useEffect(() => {
    if (!basketSettled || linkInvite.waiting || linkInvite.groupId || !takeShareIntent()) return;
    setBasketView("einkauf");
    go("basket");
    setShareDialog("together");
    // go ändert sich mit jedem Rendern; ausgelöst wird nur durch das Ankommen der Körbe.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [basketSettled]);
  const nearbyChains = storeScope
    ? chains.flatMap((chain) => {
      const store = nearestChainStore(chain.id, storeScope);
      return store ? [{ chain, store }] : [];
    }).sort((left, right) => left.store.distanceKm - right.store.distanceKm)
    : [];
  // Als Knöpfe „In deiner Nähe“ nur die eigenen Märkte.
  const nearbyMyChains = nearbyChains.filter(({ chain }) => myMarkets.has(chain.id));

  // Märkte zur Auswahl ohne Standort: alle Ketten mit Preisen.
  const shopOptions: ShopChain[] = chains.map((chain) => chain.id)
    .map((id) => ({ id, count: chainProductIds.get(id)?.size ?? 0 }))
    .filter((option) => option.count > 0 || option.id === activeChain);

  // „Meine Märkte“ ändern und im Browser merken.
  function chooseMyMarkets(next: Set<ChainId>) {
    setMyMarkets(next);
    saveMyMarkets(next);
  }

  // Dieselbe Korbverwaltung wie im Profil, mit Rückweg zum Korb.
  function openListManager() {
    go("profile");
    setListManagerFromBasket(section === "basket");
    try {
      const url = new URL(window.location.href);
      url.hash = "listen";
      window.history.replaceState(window.history.state, "", url);
    } catch {
      // nur Komfort
    }
    window.scrollTo({ top: 0 });
  }

  function go(next: Section, hash?: string) {
    if (next === "plus") rememberPlusReturn(window.location.hash);
    setListManagerFromBasket(false);
    if (next === "products") setActiveChain(null);
    if (next !== "basket") {
      setShopping(false);
      setTrip(null);
    }
    setSection(next);
    // Plus hat eine eigene Adresse (#plus), damit Startseite und Links direkt dorthin führen.
    try {
      const url = new URL(window.location.href);
      if (hash !== undefined) url.hash = hash;
      else if (next === "plus") url.hash = "plus";
      else if (next === "offers") url.hash = "angebote";
      else if (next === "basket" && section === "profile") url.hash = "korb";
      else if (url.hash === "#plus") url.hash = next === "profile" ? "profil" : "";
      else if (url.hash === "#angebote" || (url.hash === "#korb" && next !== "basket")) url.hash = "";
      else if (next !== "profile" && ["#anmelden", "#listen", "#gruppen"].includes(url.hash)) url.hash = "";
      window.history.replaceState(window.history.state, "", url);
    } catch {
      // nur Komfort
    }
    if (next === "start") setQuery("");
  }

  function closePlus() {
    const previous = plusReturn.current;
    plusReturn.current = null;
    go(previous?.section ?? "start", previous?.hash ?? "");
    const savedShopping = previous?.shoppingState;
    if (previous?.section === "basket") {
      const currentShopping = savedShopping?.userId === shoppingUserId ? savedShopping : undefined;
      setShopping(currentShopping?.shopping ?? false);
      setTrip(currentShopping?.trip ?? null);
    }
    window.scrollTo({ top: 0 });
    document.getElementById("main-content")?.focus({ preventScroll: true });
  }

  function signInFromPlus() {
    plusReturn.current = null;
    go("profile", "anmelden");
  }

  function chooseCategory(categoryId: string, keepChain = false) {
    setQuery("");
    setSection("products");
    if (!keepChain) setActiveChain(null);
    setActiveCategoryId(categoryId);
    const firstProduct = categoryId === "all"
      ? catalogProducts[0]
      : catalogProducts.find((product) => product.category === categoryId);
    if (firstProduct) setActiveProductId(firstProduct.id);
    setActiveProductType(null);
  }

  function openShop(chainId: ChainId | null) {
    setActiveChain(chainId);
    setQuery("");
    setActiveCategoryId("all");
    setActiveProductType(null);
    setSection("products");
  }

  function openProduct(productId: string, preview?: GroceryProduct) {
    setActiveProductId(productId);
    setDetail({ id: productId, preview });
    setRecentProductIds((current) => {
      const next = pushRecent(current, productId, MAX_RECENT_PRODUCTS);
      saveRecentProducts(next);
      return next;
    });
  }

  function rememberSearch(term: string) {
    const trimmed = term.trim();
    if (trimmed.length < 2) return;
    setRecentSearches((current) => {
      const next = pushRecent(current, trimmed, MAX_RECENT_SEARCHES, sameTerm);
      saveRecentSearches(next);
      return next;
    });
  }

  function forgetSearch(term: string) {
    const next = recentSearches.filter((entry) => !sameTerm(entry, term));
    setRecentSearches(next);
    saveRecentSearches(next);
  }
  const findBarcode = useCallback((code: string) => {
    setActiveCategoryId("all");
    setActiveProductType(null);
    setActiveChain(null);
    setQuery(code);
    setSection("products");
  }, []);

  function rememberSearchProduct(product: GroceryProduct) {
    const original = remoteSearch.result?.products.find((entry) => entry.id === product.id);
    if (original) setSearchProductCache((current) => ({ ...current, [product.id]: original }));
  }

  function chooseViewMode(mode: ViewMode) {
    setViewMode(mode);
    saveViewMode(mode);
  }

  function compareCatalogArticle(productId: string) {
    openProduct(productId);
  }

  function addToCart(productId: string) {
    if (!cart[productId]) setHistory((current) => noteShopping(current, [productId], "added"));
    setCart((current) => addItem(current, productId));
  }

  function addProductWithMetadata(product: GroceryProduct) {
    setSearchProductCache((current) => ({ ...current, [product.id]: product }));
    addToCart(product.id);
  }

  function addCatalogArticle(article: CatalogArticle, productId?: string) {
    if (productId) addToCart(productId);
    else addProductWithMetadata(articleProduct(article));
  }

  function updateQuantity(productId: string, delta: number) {
    if (delta < 0 && (cart[productId] ?? 0) <= 1) {
      removeFromCart(productId);
      return;
    }
    setCart((current) => changeQuantity(current, productId, delta));
  }

  function productName(productId: string) {
    const product = basketProducts.find((item) => item.id === productId);
    return product ? displayTitle(product) : "Artikel";
  }

  function removeFromCart(productId: string) {
    const quantity = cart[productId];
    if (!quantity) return;
    setRemoval({ label: `${productName(productId)} wurde entfernt.`, items: { [productId]: quantity } });
    setCart((current) => removeItem(current, productId));
  }

  function emptyCart() {
    const { next, removed } = clearCart(cart);
    if (!Object.keys(removed).length) return;
    setRemoval({ label: "Korb geleert.", items: removed });
    setCart(() => next);
  }

  function flipFavorite(productId: string) {
    setFavorites((current) => {
      const next = toggleFavorite(current, productId);
      saveFavorites(next);
      return next;
    });
  }

  function flipChecked(productId: string) {
    setCheckedByList((current) => {
      const next = toggleChecked(current, planKey, productId);
      saveChecked(next);
      return next;
    });
  }

  function startShopping() {
    setTrip(null);
    setShopping(true);
    window.scrollTo({ top: 0 });
  }

  // Einkauf abschließen: abgehakte Artikel verlassen den Korb (mit „Rückgängig“), der Rest bleibt.
  function finishShopping() {
    const inPlan = new Set(plan?.items.map((item) => item.productId) ?? []);
    const done = (checkedByList[planKey] ?? []).filter((id) => inPlan.has(id) && cart[id]);
    setShopping(false);
    setCheckedByList((current) => {
      const next = { ...current, [planKey]: [] };
      saveChecked(next);
      return next;
    });
    if (!plan || !done.length) {
      window.scrollTo({ top: 0 });
      return;
    }
    const boughtStores = [...new Set(plan.items.flatMap((item) => item.storeId && done.includes(item.productId) ? [item.storeId] : []))];
    setHistory((current) => noteShopping(current, done, "bought", boughtStores));
    const removed = Object.fromEntries(done.map((id) => [id, cart[id]]));
    setRemoval({ label: `${plural(done.length, "erledigter Artikel", "erledigte Artikel")} aus dem Korb genommen.`, items: removed });
    setCart((current) => done.reduce((next, id) => removeItem(next, id), current));
    setTrip({ summary: tripSummary(plan, done), remaining: plan.items.length - done.length });
    window.scrollTo({ top: 0 });
  }

  function undoRemoval() {
    if (!removal) return;
    setCart((current) => restoreItems(current, removal.items));
    setRemoval(null);
  }

  function toggleAppDiscounts() {
    if (includeAppDiscounts) setIncludePersonalizedDiscounts(false);
    setIncludeAppDiscounts((current) => !current);
  }

  // „Gemeinsam bearbeiten“ ohne Konto: merken, anmelden, danach geht es im Blatt weiter (Effekt unten).
  function signInToShare() {
    rememberShareIntent();
    setShareDialog(null);
    go("profile");
    window.scrollTo({ top: 0 });
  }

  async function shareCart() {
    if (!cartLines.length) {
      setShareFeedback("Leg zuerst mindestens einen Artikel in den Korb.");
      return;
    }

    if (cartLines.every(({ product }) => isBrowserBasicId(product.id))) {
      setShareFeedback("Die Artikel in diesem Korb bleiben in diesem Browser.");
      return;
    }
    const url = buildCartShareUrl(cart, window.location.href, {
      includeAppDiscounts,
      includePersonalizedDiscounts
    });
    try {
      if (navigator.share) {
        await navigator.share({
          title: "Mein Korb bei Korblo",
          text: "Vergleiche diesen Korb mit Korblo.",
          url
        });
        setShareFeedback("Korb wurde zum Teilen geöffnet.");
        return;
      }
      await navigator.clipboard.writeText(url);
      setShareFeedback("Link zum Korb wurde kopiert.");
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      setShareFeedback(`Kopiere diesen Link: ${url}`);
    }
  }

  if (!activeProduct) {
    return (
      <main className="empty-state">
        <h1><Wordmark /></h1>
        <p>Im Katalog wurden keine Produkte gefunden.</p>
      </main>
    );
  }

  const navItems: Array<{ id: Section; label: string; icon: LucideIcon }> = [
    { id: "start", label: "Start", icon: Home },
    { id: "products", label: "Suche", icon: Search },
    { id: "offers", label: "Angebote", icon: Tag },
    { id: "basket", label: "Korb", icon: ShoppingBasket },
    { id: "profile", label: "Profil", icon: UserRound }
  ];
  const navActive = (id: Section) => section === id
    || (section === "plus" && id === "profile")
    || (section === "catalog" && id === "products");
  const storeStatusText = storeState === "loading"
    ? "Märkte in der Nähe werden gesucht …"
    : storeState === "failed"
      ? `${storeError} Gezeigt werden Preise aller Märkte.`
      : storeState === "loaded"
        ? nearbyChains.length
          ? `${plural(nearbyChains.length, "Kette", "Ketten")} im Umkreis von ${radiusKm} km`
          : `Im Umkreis von ${radiusKm} km kein Markt der großen Ketten`
        : "Gib deine PLZ ein, dann zählen nur Märkte in deiner Nähe.";

  // Hinweis als kleine Karte im Inhalt (Demo, Standort), nicht als Streifen über der ganzen Seite.
  // Mit Live-Daten und geladenem Standort steht dort nichts (wie auf dem iPhone).
  const hintCard = (() => {
    if (loadResult.source === "demo" && productsLoaded) {
      return <p className="hint-card">Demo-Daten zum Ausprobieren. Die Preise sind Beispiele, keine aktuellen Angebote.</p>;
    }
    if (storeState === "idle") {
      return (
        <p className="hint-card">
          <button className="link-button" type="button" onClick={() => setLocationOpen(true)}>PLZ eingeben</button>
          {" "}– dann zählen nur Märkte in deiner Nähe.
        </p>
      );
    }
    if (storeState === "failed") return <p className="hint-card warn">{storeStatusText}</p>;
    if (storeState === "loaded" && !nearbyChains.length) {
      return <p className="hint-card warn">Im Umkreis von {radiusKm}{NBSP}km wurde kein Markt der großen Ketten gefunden. Vergrößere den Umkreis.</p>;
    }
    if (storeState === "loaded" && !nearbyMyChains.length) {
      return <p className="hint-card warn">Im Umkreis von {radiusKm}{NBSP}km hat keiner deiner Märkte eine Filiale. Ändere „Meine Märkte“ oder vergrößere den Umkreis.</p>;
    }
    return null;
  })();

  // Filter der Suche (Konzept „Suche“, docs/APP_ABGLEICH.md): Sortierung, Märkte, Kategorie, „Nur Angebote“, dann der Rest.
  // Gesetzte Filter stehen danach als kleine Chips zum Entfernen unter der Zeile.
  const activeCategoryLabel = activeCategoryId !== "all" ? activeCategory?.label : undefined;
  const filterChips: Array<{ id: string; label: string; clear: () => void }> = [
    ...(activeCategoryLabel ? [{ id: "category", label: activeCategoryLabel, clear: () => { setActiveCategoryId("all"); setActiveProductType(null); } }] : []),
    ...(onlyOffers ? [{ id: "offers", label: "Nur Angebote", clear: () => setOnlyOffers(false) }] : []),
    ...(!isAllMarkets(myMarkets) ? [{ id: "markets", label: plural(myMarkets.size, "Markt", "Märkte"), clear: () => chooseMyMarkets(allMarkets()) }] : []),
    ...(onlyBasics ? [{ id: "basics", label: "Nur Basics", clear: () => setOnlyBasics(false) }] : []),
    ...(onlyBio ? [{ id: "bio", label: "Bio", clear: () => setOnlyBio(false) }] : []),
    ...(onlyPrivateLabel ? [{ id: "private", label: "Eigenmarke", clear: () => setOnlyPrivateLabel(false) }] : []),
    ...(onlyRecent ? [{ id: "recent", label: `Höchstens ${MAX_AGE_DAYS} Tage alt`, clear: () => setOnlyRecent(false) }] : []),
    ...(!onlyNearby && storeScope ? [{ id: "nearby", label: "Auch außerhalb des Umkreises", clear: () => setOnlyNearby(true) }] : []),
    ...(includeAppDiscounts ? [{ id: "app", label: "App-Rabatte", clear: toggleAppDiscounts }] : [])
  ];
  const activeFilterCount = filterChips.length;
  const filterToggle = (
    <button
      className={filtersOpen ? "button button-soft filter-toggle open" : "button button-soft filter-toggle"}
      type="button"
      aria-expanded={filtersOpen}
      aria-controls="vergleich-filter"
      onClick={() => setFiltersOpen((open) => !open)}
    >
      <SlidersHorizontal size={17} aria-hidden="true" />
      {activeFilterCount ? `Filter (${activeFilterCount})` : "Filter"}
      <ChevronDown className="filter-toggle-chevron" size={16} aria-hidden="true" />
    </button>
  );
  const filterChipRow = filterChips.length ? (
    <ul className="filter-chips" aria-label="Gesetzte Filter">
      {filterChips.map((chip) => (
        <li key={chip.id}>
          <button type="button" className="filter-chip" onClick={chip.clear} aria-label={`Filter „${chip.label}“ entfernen`}>
            {chip.label}<X size={14} aria-hidden="true" />
          </button>
        </li>
      ))}
    </ul>
  ) : null;
  const filterPanel = filtersOpen ? (
    <div className="filter-panel" id="vergleich-filter" role="group" aria-label="Filter">
      <div className="filter-panel-row">
        <label className="filter-field">
          <span>Sortierung</span>
          <select value={effectiveSortMode(sortMode, Boolean(storeScope?.length))} onChange={(event) => { if (isSortMode(event.target.value)) setSortMode(event.target.value); }}>
            {sortOptions(Boolean(storeScope?.length)).map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
          </select>
        </label>
        <label className="filter-field">
          <span>Kategorie</span>
          <select value={activeCategoryId} onChange={(event) => { setActiveCategoryId(event.target.value); setActiveProductType(null); }}>
            <option value="all">Alle Kategorien</option>
            {searchCategories.map((category) => <option key={category.id} value={category.id}>{category.label}</option>)}
          </select>
        </label>
      </div>
      <div className="filter-bar">
        <Switch checked={onlyOffers} onChange={setOnlyOffers} label="Nur Angebote" hint="Aktionspreis oder Streichpreis" />
      </div>
      <MyMarkets selection={myMarkets} onChange={chooseMyMarkets} />
      <p className="filter-panel-head">Weitere Filter</p>
      <div className="filter-bar">
        <Switch checked={onlyBasics} onChange={setOnlyBasics} label="Nur Basics" hint="alle Marken, Preis je Menge" />
        <Switch checked={onlyBio} onChange={setOnlyBio} label="Bio" hint="Siegel oder „Bio“ in Name oder Marke" />
        <Switch checked={onlyPrivateLabel} onChange={setOnlyPrivateLabel} label="Eigenmarke" hint="Marken der Händler" />
        <Switch
          checked={onlyNearby && Boolean(storeScope)}
          onChange={setOnlyNearby}
          disabled={!storeScope}
          label="Nur in meinem Umkreis"
          hint={storeScope ? `${radiusKm} km um ${postcode}` : postcode ? "Märkte nicht geladen" : "erst PLZ wählen"}
        />
        <Switch checked={onlyRecent} onChange={setOnlyRecent} label={`Höchstens ${MAX_AGE_DAYS} Tage alt`} />
        {/* Ohne gemeldete App-Preise hätte der Schalter keine Wirkung; eingeschaltet bleibt er zum Ausschalten sichtbar. */}
        {appDiscountCount || includeAppDiscounts ? (
          <Switch
            checked={includeAppDiscounts}
            onChange={toggleAppDiscounts}
            label="App-Rabatte"
            hint={appDiscountCount ? `${appDiscountCount} gefunden` : "derzeit keine gemeldet"}
          />
        ) : null}
        {includeAppDiscounts ? (
          <Switch
            checked={includePersonalizedDiscounts}
            onChange={() => setIncludePersonalizedDiscounts((current) => !current)}
            label="Persönliche Coupons"
            hint={personalizedDiscountCount ? `${personalizedDiscountCount} gemeldet` : "nur nach eigener Prüfung"}
          />
        ) : null}
      </div>
      <div className="filter-panel-foot">
        <button className="button button-primary" type="button" onClick={() => setFiltersOpen(false)}>Fertig</button>
      </div>
    </div>
  ) : null;
  // Im Korb: nur „Meine Märkte“ (bestimmt den Einkaufsplan).
  const filterBar = (
    <div className="filter-bar" role="group" aria-label="Märkte für den Einkaufsplan">
      <MyMarkets selection={myMarkets} onChange={chooseMyMarkets} compact />
    </div>
  );
  const viewToggle = (
    <div className="view-toggle" role="group" aria-label="Ansicht">
      <button type="button" aria-pressed={viewMode === "grid"} title="Kacheln" onClick={() => chooseViewMode("grid")}>
        <LayoutGrid size={18} aria-hidden="true" /><span className="sr-only">Kacheln</span>
      </button>
      <button type="button" aria-pressed={viewMode === "list"} title="Liste" onClick={() => chooseViewMode("list")}>
        <List size={18} aria-hidden="true" /><span className="sr-only">Liste</span>
      </button>
    </div>
  );

  // „Entfernung“ nur mit Standort und geladenen Filialen; sonst gilt „Empfohlen“.
  const distanceAvailable = Boolean(storeScope?.length);
  const shownSort = effectiveSortMode(sortMode, distanceAvailable);
  // Entfernung eines Artikels: nächste passende Filiale des gezeigten Preises (Kette, bei Netto der Händler).
  const distanceOf = (product: GroceryProduct) => {
    const price = cardPrice(product);
    return price && storeScope ? nearestStoreForPrice(price, storeScope)?.distanceKm : undefined;
  };
  // Artikel mit Preis immer zuerst; bei „Empfohlen“ Suchrelevanz, dann frische Preise vor älteren.
  const sortedProducts = sortProducts(visibleProducts, shownSort, cardPrice, {
    rank: search ? (product) => search.rank.get(product) ?? 0 : undefined,
    distanceOf: shownSort === "distance" ? distanceOf : undefined
  });
  // „Grundpreis“ vergleicht nur gleiche Einheiten; bei mehreren sagen wir die Reihenfolge der Gruppen.
  const unitOrder = shownSort === "unit_price" ? unitGroups(visibleProducts, cardPrice) : [];
  // Viele alte Preise: Hinweis mit einem Klick auf „Höchstens 14 Tage alt“.
  const cardPrices = visibleProducts.flatMap((product) => {
    const price = cardPrice(product);
    return price ? [price] : [];
  });
  const stalePriceCount = cardPrices.filter((price) => !isFresh(price)).length;
  const manyStale = !onlyRecent && cardPrices.length >= 10 && stalePriceCount / cardPrices.length >= 0.4;
  // Ohne Treffer: Knöpfe nur zeigen, wenn sie etwas ändern (z. B. Artikel ohne Preis, die passen).
  const queryCategory = searchTerm && !activeChain && activeCategoryId === "all" ? matchingCategory(searchCategories, searchTerm) : undefined;
  // Suche ohne Suchwort, Kategorie und Markt-Ansicht: „Zuletzt gesucht“ und Kategorien statt einer Trefferliste.
  const browsing = !searchTerm && activeCategoryId === "all" && !activeChain && !onlyOffers;
  const listKey = [
    section, searchTerm, activeCategoryId, activeProductType, activeChain, onlyBasics, onlyOffers, onlyBio,
    onlyPrivateLabel, onlyRecent, onlyNearby, shownSort, [...myMarkets].sort().join(",")
  ].join("|");
  // Die Ergebnisse der RPC sind schon nach Produktart, Marke und Variante ausgewählt.
  const searchPrice = (product: GroceryProduct) => {
    const eligible = onlyOffers ? { ...product, prices: product.prices.filter(isOfferPrice) } : product;
    return getCheapest(listingPrices(eligible).filter((price) => !activeChain || chainForRetailer(price.retailer) === activeChain));
  };
  const remoteResult = remoteSearch.result;
  const remoteProducts = remoteResult
    ? filterProductsForComparison(remoteResult.products, { includeAppDiscounts, includePersonalizedDiscounts })
      .map((product) => inMyMarkets(product, myMarkets))
      .filter((product) => {
        if (exactBarcode) return product.gtin === searchTerm;
        if ((onlyBio && !isBioProduct(product)) || (onlyPrivateLabel && !isPrivateLabel(product))) return false;
        // Artikel mit Beobachtungen bleiben an die Marktwahl und den Umkreis für Preise gebunden.
        return Boolean(searchPrice(product)) || (!pricedSearchOnly && remoteResult.withoutPrices.has(product.id));
      })
    : null;
  const remoteHits = remoteProducts
    ? shownSort === "recommended"
      ? pricedFirst(remoteProducts, product => Boolean(searchPrice(product)))
      : sortProducts(remoteProducts, shownSort, searchPrice, { distanceOf })
    : null;
  const searchHits = remoteHits ?? (exactBarcode ? [] : sortedProducts);
  const shownCount = paging.key === listKey ? paging.count : searchTerm ? SEARCH_GROUP_SIZE : LIST_PAGE_SIZE;
  const shownProducts = searchHits.slice(0, shownCount);
  const searchCards = section === "products" && !browsing
    ? shownProducts.map((product) => ({ product, price: remoteHits || onlyOffers ? searchPrice(product) : cardPrice(product) }))
    : [];
  let priceNotice: PriceNotice | undefined = loadResult.source === "demo" ? "demo" : "observed";
  if (section === "products") {
    // Die Suche kann bereits Katalogpreise zeigen, während die Sammelpreise noch fehlen.
    const hasDemo = searchCards.some(({ price }) => price?.source.startsWith("Demo"));
    const hasObserved = searchCards.some(({ price }) => price && !price.source.startsWith("Demo"));
    if (hasObserved) priceNotice = hasDemo ? "mixed" : "observed";
    else priceNotice = hasDemo ? "demo" : undefined;
  }
  const firstSearchGroup = shownProducts.slice(0, SEARCH_GROUP_SIZE);
  const suggestions = remoteHits && !remoteSearch.result?.pageFailed ? searchKindSuggestions(searchTerm, firstSearchGroup) : [];

  // Angebote: je Artikel das günstigste Angebot (Aktions- oder Streichpreis) in den gewählten Märkten,
  // mit denselben Regeln wie die Suche (Meine Märkte, Umkreis, Alter).
  // (Ohne useMemo: steht nach der frühen Rückgabe oben, Hooks wären dort nicht erlaubt.)
  const offerItems = comparisonProducts.flatMap((product) => {
    const offers = (pricesByProduct.get(product.id) ?? []).filter((price) => {
      if (!isOfferPrice(price)) return false;
      const chainId = chainForRetailer(price.retailer);
      return !offerChains.size || (chainId ? offerChains.has(chainId) : false);
    });
    const price = getCheapest(offers);
    return price ? [{ product, price }] : [];
  });
  const offerPrice = new Map(offerItems.map((item) => [item.product.id, item.price]));
  const offerSortShown = effectiveSortMode(offerSort, distanceAvailable);
  const sortedOffers = sortProducts(offerItems.map((item) => item.product), offerSortShown, (product) => offerPrice.get(product.id), {
    distanceOf: offerSortShown === "distance"
      ? (product) => {
        const price = offerPrice.get(product.id);
        return price && storeScope ? nearestStoreForPrice(price, storeScope)?.distanceKm : undefined;
      }
      : undefined
  });
  // Ketten mit Angeboten (ohne Marktwahl gezählt), mit Standort nach Entfernung.
  const offerChainOptions = (() => {
    const counts = new Map<ChainId, number>();
    for (const product of comparisonProducts) {
      const seen = new Set<ChainId>();
      for (const price of pricesByProduct.get(product.id) ?? []) {
        const chainId = chainForRetailer(price.retailer);
        if (chainId && isOfferPrice(price) && !seen.has(chainId)) {
          seen.add(chainId);
          counts.set(chainId, (counts.get(chainId) ?? 0) + 1);
        }
      }
    }
    return chains.filter((chain) => counts.has(chain.id) || offerChains.has(chain.id))
      .map((chain) => ({ chain, count: counts.get(chain.id) ?? 0, store: storeScope ? nearestChainStore(chain.id, storeScope) : undefined }))
      .sort((left, right) => (left.store?.distanceKm ?? Infinity) - (right.store?.distanceKm ?? Infinity) || right.count - left.count);
  })();
  const offersKey = ["offers", offerSortShown, [...offerChains].sort().join(","), [...myMarkets].sort().join(","), onlyRecent, onlyNearby].join("|");
  const offersShownCount = paging.key === offersKey ? paging.count : LIST_PAGE_SIZE;
  // Start: nur Karten mit Bild (Auftrag W-D); Artikel mit Schrift-Kachel bleiben in Suche, Angeboten und Korb.
  // Eine Karte erscheint erst, wenn ihr Bild geladen ist; kaputte Bilder fallen weg (imageReady.ts). Je Reihe gibt es
  // dafür bis zu HOME_CANDIDATES Kandidaten, gezeigt werden höchstens HOME_ROW_LIMIT.
  // Die Demo-Daten haben keine Bilder; dort zeigt Start alle Karten.
  // Vor dem Laden steht die Demo-Liste nur als Anfangswert da: nicht als Demo-Karten zeigen (sie sprängen danach weg).
  const demoData = productsLoaded && loadResult.source === "demo";
  const onStart = (product: GroceryProduct) => demoData || hasImage(product);
  useImageStates();
  const visible = <T extends { product: GroceryProduct }>(items: T[]) =>
    demoData ? items.slice(0, HOME_ROW_LIMIT) : withLoadedImage(items, (item) => item.product.imageUrl, HOME_ROW_LIMIT);
  const weeklyOffers = section !== "start" || (!startData && !productsLoaded) ? []
    : startData ? startData.offers
    : sortProducts(offerItems.filter((item) => onStart(item.product)).map((item) => item.product), "newest", (product) => offerPrice.get(product.id))
      .slice(0, HOME_CANDIDATES)
      .flatMap((product) => {
        const price = offerPrice.get(product.id);
        return price ? [{ product, price }] : [];
      });
  const boughtIds = oftenBoughtIds(history);
  const knownProducts = new Map(basketProducts.map((product) => [product.id, product]));
  const categoryCounts = new Map<string, number>();
  for (const id of boughtIds) {
    const category = knownProducts.get(id)?.category;
    if (!category) continue;
    const { added, bought } = history.products[id];
    categoryCounts.set(category, (categoryCounts.get(category) ?? 0) + added + bought * 2);
  }
  const offerScore = ({ product, price }: StartItem) =>
    (categoryCounts.get(product.category) ?? 0) + (price.chainId ? history.chains[price.chainId] ?? 0 : 0);
  const extraOffers = weeklyOffers.length ? startData?.reduced ?? reducedRow(offerItems, onStart, HOME_CANDIDATES) : [];
  const offerIds = new Set(weeklyOffers.map(({ product }) => product.id));
  const offerCandidates = [...weeklyOffers, ...extraOffers.filter(({ product }) => !offerIds.has(product.id))]
    .sort((left, right) => offerScore(right) - offerScore(left)).slice(0, HOME_CANDIDATES);
  const homeOffers = visible(offerCandidates);
  const observedCandidates = startData ? startData.observed : productsLoaded ? featuredOffers : [];
  const featuredVisible = section === "start" && !offerCandidates.length ? visible(observedCandidates) : [];
  const oftenCandidates = section === "start" && productsLoaded
    ? [...new Set([...boughtIds, ...favorites, ...recentProductIds])].flatMap((id) => {
      const product = knownProducts.get(id);
      const price = product && onStart(product) ? cardPrice(product) : undefined;
      return product && price ? [{ product, price }] : [];
    }).slice(0, HOME_CANDIDATES)
    : [];
  const oftenVisible = visible(oftenCandidates);
  const startRows: Array<[string, Array<{ product: GroceryProduct }>]> = [
    ["first", offerCandidates.length ? offerCandidates : observedCandidates],
    ["often", oftenCandidates]
  ];
  const startImageKey = demoData || section !== "start" ? "" : startRows
    .filter(([row]) => nearRows.has(row))
    // Je Reihe nur so viele Bilder, wie sie Karten zeigt; die Reserve-Kandidaten erst, wenn welche kaputt sind.
    .flatMap(([, items]) => items.slice(0, HOME_ROW_LIMIT + items.slice(0, HOME_ROW_LIMIT).filter((item) => item.product.imageUrl && imageState(item.product.imageUrl) === "failed").length))
    .map((item) => item.product.imageUrl ?? "").filter(Boolean).join("\n");
  // Reihe mit geladenen Karten, sonst Platzhalter gleicher Höhe, solange noch Bilder offen sind.
  const startRow = (row: string, candidates: Array<{ product: GroceryProduct }>, shown: number, render: () => ReactNode) =>
    shown ? render()
      : !demoData && hasPendingImage(candidates, (item) => item.product.imageUrl) ? <RowPlaceholder key={`wait-${row}`} row={row} onNear={markRowNear} />
        : null;
  // Erste Reihe zuerst (größtes sichtbares Bild, LCP), dann die übrigen.
  const firstRowKey = demoData || section !== "start" ? "" : startRows[0][1].slice(0, HOME_ROW_LIMIT)
    .map((item) => item.product.imageUrl ?? "").filter(Boolean).join("\n");
  useEffect(() => {
    if (firstRowKey) preloadImages(firstRowKey.split("\n"), { first: true });
  }, [firstRowKey]);
  useEffect(() => {
    if (startImageKey) preloadImages(startImageKey.split("\n"));
  }, [startImageKey]);
  // Eine Reihe mit Produktkarten zum Wischen (Start).
  const productRail = (id: string, title: string, items: Array<{ product: GroceryProduct; price?: PriceWithStore }>, options: { meta?: string; action?: () => void } = {}) => (
    <section className="home-section" aria-labelledby={id} key={id}>
      <SectionHead
        id={id}
        title={title}
        meta={options.meta}
        action={options.action ? <button className="link-button" type="button" onClick={options.action}>Alle</button> : undefined}
      />
      <ScrollRail label={title}>
        <ul className="h-scroller p-card-rail">
          {items.map(({ product, price }) => (
            <li key={`${product.id}-${price?.id ?? ""}`}>
              <ProductCard
                product={product}
                price={price}
                compact
                quantity={cart[product.id] ?? 0}
                onSelect={() => openProduct(product.id, product)}
                onAdd={() => addToCart(product.id)}
                onQuantity={(delta) => updateQuantity(product.id, delta)}
              />
            </li>
          ))}
        </ul>
      </ScrollRail>
    </section>
  );

  function toggleOfferChain(chainId: ChainId) {
    setOfferChains((current) => {
      const next = new Set(current);
      if (next.has(chainId)) next.delete(chainId);
      else next.add(chainId);
      return next;
    });
  }

  function showMore() {
    setPaging({ key: listKey, count: shownCount + LIST_PAGE_SIZE });
    // Fokus auf die erste neue Karte, damit Tastatur und Screenreader dort weitermachen.
    window.requestAnimationFrame(() => {
      document.querySelectorAll<HTMLElement>(".product-grid > .p-card")[shownCount]?.querySelector<HTMLElement>(".p-card-open")?.focus();
    });
  }

  const gridClass = searchTerm || viewMode === "list" ? "product-grid product-rows" : "product-grid";
  const searchFallback = <p>Versuche es mit einem allgemeinen Begriff wie „Milch“ oder „Nudeln“{catalogAvailable ? " oder such im Artikelkatalog" : ""}.</p>;
  const suggestBrowserBasic = catalogAvailable && !pricedSearchOnly && !onlyBasics && !onlyBio && !onlyPrivateLabel
    && auth.state.phase === "signed-out";
  const productGrid = (
    <>
      {remoteSearch.failed ? (
        <div className="empty-card">
          <strong role="status">Die Suche konnte keine Ergebnisse aus dem Artikelkatalog laden.</strong>
          <div className="empty-actions">
            <button className="button button-outline" type="button" onClick={remoteSearch.retry}>Erneut versuchen</button>
          </div>
        </div>
      ) : null}
      {remoteSearch.loading ? <p role="status" className="note">Artikel werden gesucht …</p> : null}
      {queryCategory && !remoteHits ? (
        <button className="link-button search-category" type="button" onClick={() => chooseCategory(queryCategory.id)}>
          Alle Artikel in „{queryCategory.label}“ zeigen
        </button>
      ) : null}
      {search?.fuzzy && !remoteHits && !exactBarcode && !remoteSearch.failed ? <p className="note">Keine genauen Treffer für „{searchTerm}“ – Artikel mit ähnlicher Schreibweise:</p> : null}
      <div className={gridClass}>
        {!searchHits.length && !remoteSearch.loading && !remoteSearch.failed ? (
          <div className="empty-card">
            {searchTerm ? (
              <>
                <strong>{remoteResult && !pricedSearchOnly ? "Keine Artikel" : "Keine Treffer mit Preis"} für „{searchTerm}“.</strong>
                {suggestBrowserBasic ? (
                  <HouseholdBasicSuggestion
                    term={searchTerm}
                    category={activeCategoryId === "all" ? "" : activeCategoryId}
                    cart={cart}
                    onAdd={addProductWithMetadata}
                    fallback={searchFallback}
                  />
                ) : searchFallback}
              </>
            ) : (
              <>
                <strong>Hier fehlen noch passende Preise.</strong>
                <p>Wähle eine andere Kategorie oder ändere die Filter.</p>
              </>
            )}
            <div className="empty-actions">
              {searchTerm && catalogAvailable ? (
                <button className="button button-primary" type="button" onClick={() => setSection("catalog")}>
                  Im Artikelkatalog suchen
                </button>
              ) : null}
              {onlyRecent ? (
                <button className="button button-outline" type="button" onClick={() => setOnlyRecent(false)}>
                  Auch ältere Preise zeigen
                </button>
              ) : null}
              {onlyBasics ? (
                <button className="button button-outline" type="button" onClick={() => setOnlyBasics(false)}>
                  Alle Produkte statt nur Basics
                </button>
              ) : null}
              {onlyOffers ? (
                <button className="button button-outline" type="button" onClick={() => setOnlyOffers(false)}>
                  Auch Preise ohne Angebot zeigen
                </button>
              ) : null}
              {onlyBio ? (
                <button className="button button-outline" type="button" onClick={() => setOnlyBio(false)}>
                  Auch Produkte ohne Bio zeigen
                </button>
              ) : null}
              {onlyPrivateLabel ? (
                <button className="button button-outline" type="button" onClick={() => setOnlyPrivateLabel(false)}>
                  Auch andere Marken zeigen
                </button>
              ) : null}
              {activeChain && !myMarkets.has(activeChain) ? (
                <button className="button button-outline" type="button" onClick={() => chooseMyMarkets(new Set([...myMarkets, activeChain]))}>
                  {chainName(activeChain)} in „Meine Märkte“ einschalten
                </button>
              ) : !activeChain && !isAllMarkets(myMarkets) ? (
                <button className="button button-outline" type="button" onClick={() => chooseMyMarkets(allMarkets())}>
                  Alle Märkte einbeziehen
                </button>
              ) : null}
            </div>
          </div>
        ) : null}
        {searchCards.map(({ product, price }, index) => (
          <Fragment key={product.id}>
            <ProductCard
              product={product}
              price={price}
              quantity={cart[product.id] ?? 0}
              active={product.id === detailProductId}
              row={Boolean(searchTerm) || viewMode === "list"}
              headingLevel={2}
              catalogResult={remoteHits ? (exactBarcode ? "barcode" : "text") : undefined}
              onSelect={() => {
                if (remoteHits) rememberSearchProduct(product);
                openProduct(product.id, remoteHits ? product : undefined);
              }}
              onAdd={() => {
                if (remoteHits) rememberSearchProduct(product);
                addToCart(product.id);
              }}
              onQuantity={(delta) => updateQuantity(product.id, delta)}
            />
            {suggestions.length && index === firstSearchGroup.length - 1 ? (
              <section className="search-suggestions" aria-labelledby="search-suggestions-title">
                <h2 id="search-suggestions-title">Suchvorschläge</h2>
                <ul className="filter-chips">
                  {suggestions.map(({ label, term }) => (
                    <li key={term}>
                      <button className="filter-chip" type="button" onClick={() => {
                        rememberSearch(searchTerm);
                        rememberSearch(term);
                        setPaging({ key: "", count: SEARCH_GROUP_SIZE });
                        setQuery(term);
                        document.getElementById("main-content")?.focus({ preventScroll: true });
                        window.scrollTo({ top: 0 });
                      }}>{label}</button>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
          </Fragment>
        ))}
      </div>
      {remoteSearch.result?.pageFailed ? <p role="status" className="note">Weitere Artikel konnten nicht geladen werden.</p> : null}
      {searchHits.length > shownCount || remoteSearch.result?.next ? (
        <div className="list-more">
          <button className="button button-outline" type="button" disabled={remoteSearch.result?.loadingMore} onClick={() => {
            if (!searchTerm) showMore();
            else {
              setPaging({ key: listKey, count: shownCount + SEARCH_GROUP_SIZE });
              if (searchHits.length <= shownCount) remoteSearch.loadMore();
            }
          }}>
            {remoteSearch.result?.loadingMore ? "Artikel werden geladen …" : "Mehr zeigen"}
          </button>
        </div>
      ) : null}
    </>
  );

  return (
    <div className={section === "plus" ? "app-shell plus-route" : "app-shell"}>
      <a className="skip-link" href="#main-content">Zum Hauptinhalt</a>
      <aside className="rail" aria-label="Navigation">
        <div className="rail-brand"><Wordmark width={128} /></div>
        <nav className="rail-nav" aria-label="Bereiche">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = navActive(item.id);
            return (
              <button
                key={item.id}
                type="button"
                className={active ? "rail-item active" : "rail-item"}
                aria-current={active ? "page" : undefined}
                onClick={() => go(item.id)}
              >
                <span className="rail-icon">
                  <Icon size={22} aria-hidden="true" />
                  {item.id === "basket" && cartCount ? <span className="badge" aria-hidden="true">{cartCount > 99 ? "99+" : cartCount}</span> : null}
                </span>
                <span className="rail-label">{item.label}</span>
                {item.id === "basket" && cartCount ? <span className="sr-only">, {basketCountText(basketLineCount, cartCount)}</span> : null}
              </button>
            );
          })}
        </nav>
        <div className="rail-note">
          {priceNotice ? (
            <>
              <ShieldCheck size={18} aria-hidden="true" />
              <strong>{section === "products" && priceNotice !== "observed" ? "Preishinweise" : "Preise sind Beobachtungen"}</strong>
              <span>{priceNotice === "demo"
                ? "Beispielpreise zum Ausprobieren, keine aktuellen Angebote."
                : priceNotice === "mixed"
                  ? "Einige Preise sind Beispiele. Beobachtete Preise tragen ein Datum."
                  : "Das Datum steht an jedem Preis. Im Markt kann der Preis abweichen."}</span>
            </>
          ) : null}
          <a href={`${import.meta.env.BASE_URL}datenquellen/`}>Datenquellen und Lizenzen</a>
        </div>
      </aside>

      <div className="page">
        <header className="topbar">
          <div className="topbar-brand"><Wordmark width={112} /></div>
          <div className="search-field">
            <Search size={20} aria-hidden="true" />
            <input
              aria-label={section === "catalog" ? "Artikel im gesamten Katalog suchen" : "Produkte suchen"}
              autoComplete="off"
              name="product-search"
              maxLength={MAX_CATALOG_SEARCH_LENGTH}
              value={section === "products" || section === "catalog" ? query : ""}
              onChange={(event) => {
                // Eine neue Suche beginnt ohne Kategorie; eine gewählte Kategorie bleibt als Filter-Chip sichtbar.
                if (section !== "catalog" && section !== "products") setActiveCategoryId("all");
                setQuery(event.target.value);
                if (section !== "catalog") setSection("products");
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter" && section === "products") rememberSearch(query);
              }}
              placeholder={section === "catalog" ? "Artikel, Marke oder Barcode …" : "Milch, Nudeln, Kaffee …"}
              type="search"
            />
            {catalogAvailable ? <BarcodeSearch onFind={findBarcode} /> : null}
          </div>
          <LocationPicker
            postcode={postcode}
            onPostcode={setPostcode}
            radiusKm={radiusKm}
            onRadius={setRadiusKm}
            radiusOptions={RADIUS_OPTIONS}
            placeLabel={locationLabel}
            loading={storeState === "loading"}
            status={storeStatusText}
            error={storeState === "failed" ? storeError : ""}
            open={locationOpen}
            onOpenChange={setLocationOpen}
            map={{ center: storeCenter, stores, radiusKm }}
          />
          <ThemeToggle />
          <AccountButton
            auth={accountAuth}
            plus={plusStatus}
            alertCount={priceAlerts.unread}
            onOpenProfile={() => go("profile")}
            onOpenPlus={() => go("plus")}
            onOpenAlerts={alertService ? () => {
              if (window.location.hash === "#alarme") go("profile");
              else window.location.hash = "alarme";
            } : undefined}
          />
          <button className="cart-pill" type="button" onClick={() => go("basket")}
            aria-label={`Korb: ${basketCountText(basketLineCount, cartCount)}${plan?.storeIds.length && productsLoaded && plan.complete ? `, Summe ca. ${formatEuro(plan.total)}` : ""}`}>
            <ShoppingBasket size={20} aria-hidden="true" />
            <span>Korb</span>
            {/* Nur eine vollständige Summe; eine Teilsumme stünde hier ohne Erklärung. */}
            {plan?.storeIds.length && productsLoaded && plan.complete ? <strong>{formatEuro(plan.total)}</strong> : null}
            {cartCount ? <span className="badge" aria-hidden="true">{cartCount > 99 ? "99+" : cartCount}</span> : null}
          </button>
        </header>

        <main id="main-content" className="content" tabIndex={-1}>
          <Suspense fallback={<p className="page-loading" role="status">Wird geladen …</p>}>
          {section === "start" ? (
            <>
              <h1 className="sr-only">Korblo – Preise vergleichen</h1>
              <HomeBasket
                count={basketLineCount}
                plan={plan}
                loading={!productsLoaded || storeState === "loading"}
                basket={basketSync}
                service={listService}
                products={basketProducts}
                scope={storeScope}
                choices={planChoices}
                threeMarkets={threeMarkets}
                onBrowse={() => chooseCategory("all")}
                onOpen={() => { setShopping(false); setTrip(null); setBasketView("einkauf"); go("basket"); }}
                onShop={() => { go("basket"); setBasketView("einkauf"); startShopping(); }}
              />
              {startRow("often", oftenCandidates, oftenVisible.length, () => productRail("often-title", "Oft gekauft", oftenVisible))}

              {!startData && !productsLoaded ? (
                <RowPlaceholder row="first" onNear={markRowNear} />
              ) : offerCandidates.length ? (
                startRow("first", offerCandidates, homeOffers.length, () => productRail("offers-title", offerCandidates.some((item) => offerScore(item) > 0) ? "Angebote für dich" : storeScope || startData ? "Angebote in deiner Nähe" : "Angebote der Woche", homeOffers, { action: () => go("offers") }))
              ) : observedCandidates.length ? (
                // Ersatz, wenn es keine Angebote gibt: die neuesten Preisbeobachtungen.
                startRow("first", observedCandidates, featuredVisible.length, () => productRail("observed-title", "Gerade beobachtet", featuredVisible))
              ) : (
                <section className="home-section" aria-labelledby="observed-title">
                  <SectionHead id="observed-title" title="Gerade beobachtet" />
                  <p className="empty-card">In deiner Nähe liegen noch keine Preisbeobachtungen vor. Vergrößere den Umkreis oder schau später wieder vorbei.</p>
                </section>
              )}

              <section className="home-section" aria-labelledby="home-categories-title">
                <SectionHead id="home-categories-title" title="Kategorien" />
                <CategoryCircles onChoose={chooseCategory} />
              </section>
              {hintCard}

              {startData ? (
                startData.basics.length ? (
                  <BasicsSection
                    title="Günstig in deiner Nähe"
                    basics={[]}
                    offers={{}}
                    cards={startData.basics}
                    includeAppOffers={includeAppDiscounts}
                    onOpen={openProduct}
                    onlyWithImage
                  />
                ) : null
              ) : catalogAvailable && !basicsSettled ? (
                <RowPlaceholder row="basics" onNear={markRowNear} />
              ) : loadResult.source === "supabase" && basics.length ? (
                <BasicsSection
                  title={storeScope ? "Günstig in deiner Nähe" : "Günstige Basics"}
                  basics={basics}
                  offers={marketBasicOffers}
                  includeAppOffers={includeAppDiscounts}
                  onOpen={openProduct}
                  onlyWithImage
                  pending={!productsLoaded}
                />
              ) : null}

            </>
          ) : null}

          {section === "products" ? (
            <div className="with-basket">
              <section className="products" aria-labelledby="products-title">
                {activeChain ? (
                  <ShopHeader
                    chainId={activeChain}
                    store={storeScope ? nearestChainStore(activeChain, storeScope) : undefined}
                    count={shopProducts.length}
                    options={nearbyChains.length ? [] : shopOptions}
                    onChoose={openShop}
                    onClear={() => openShop(null)}
                  />
                ) : (
                  <SectionHead
                    id="products-title"
                    level={1}
                    title={searchTerm ? `Suche: „${searchTerm}“` : activeCategory ? activeCategory.label : "Suche"}
                  />
                )}
                {browsing ? (
                  // Ohne Suchwort: „Zuletzt gesucht“ und die Kategorien, keine Wolke aus Vorschlägen.
                  <>
                    {recentSearches.length ? (
                      <section className="recent-searches" aria-labelledby="recent-searches-title">
                        <div className="section-head">
                          <h2 id="recent-searches-title" className="display-title">Zuletzt gesucht</h2>
                        </div>
                        <ul className="recent-search-list">
                          {recentSearches.slice(0, 5).map((term) => (
                            <li key={term}>
                              <button type="button" onClick={() => { setActiveCategoryId("all"); setQuery(term); rememberSearch(term); }}>
                                <Clock size={17} aria-hidden="true" /><span>{term}</span>
                              </button>
                              <button type="button" className="recent-search-remove" aria-label={`„${term}“ löschen`} onClick={() => forgetSearch(term)}><X size={16} aria-hidden="true" /></button>
                            </li>
                          ))}
                        </ul>
                      </section>
                    ) : null}
                    <section className="search-categories" aria-labelledby="search-categories-title">
                      <SectionHead id="search-categories-title" title="Kategorien" />
                      <CategoryCircles onChoose={chooseCategory} wrap limit={allCategories ? undefined : SEARCH_GROUP_SIZE} />
                      <button className="categories-more" type="button" aria-expanded={allCategories} aria-controls="search-category-tiles"
                        onClick={() => setAllCategories((open) => !open)}>
                        {allCategories ? "Weniger Kategorien" : "Alle Kategorien"}
                        <ChevronDown size={16} aria-hidden="true" />
                      </button>
                    </section>
                    {catalogAvailable ? (
                      <button className="catalog-entry" type="button" onClick={() => setSection("catalog")}>
                        <span className="catalog-entry-icon" aria-hidden="true"><BookOpen size={22} /></span>
                        <span className="catalog-entry-copy">
                          <strong>Artikelkatalog</strong>
                          <small>Artikel mit und ohne Preis</small>
                        </span>
                        <ChevronRight className="catalog-entry-arrow" size={20} aria-hidden="true" />
                      </button>
                    ) : null}
                  </>
                ) : (
                  <>
                    {!searchTerm && activeCategoryId !== "all" && productTypeOptions.length > 1 ? (
                      <ScrollRail label="Produktarten">
                        <div className="chip-row type-row" role="group" aria-label="Produktart wählen">
                          <button
                            className={!activeProductType ? "chip chip-small active" : "chip chip-small"}
                            aria-pressed={!activeProductType}
                            onClick={() => setActiveProductType(null)}
                            type="button"
                          >
                            Alle <small>{categoryProducts.length}</small>
                          </button>
                          {productTypeOptions.map((option) => (
                            <button
                              className={option.label === activeProductType ? "chip chip-small active" : "chip chip-small"}
                              aria-pressed={option.label === activeProductType}
                              key={option.label}
                              onClick={() => setActiveProductType(option.label)}
                              type="button"
                            >
                              {option.label} <small>{option.count}</small>
                            </button>
                          ))}
                        </div>
                      </ScrollRail>
                    ) : null}
                    <div className="grid-toolbar search-toolbar">
                      {filterToggle}
                      {filterChipRow}
                      {!searchTerm ? viewToggle : null}
                      <span className="muted grid-count" role="status">{plural(searchHits.length, "Treffer", "Treffer")}</span>
                    </div>
                    {filterPanel}
                    {unitOrder.length > 1 ? (
                      <p className="note sort-note">
                        Grundpreise werden nur je Einheit verglichen: {unitOrder.map((unit) => `€/${unit}`).join(", dann ")}; Artikel ohne Grundpreis am Ende.
                      </p>
                    ) : null}
                    {manyStale && !remoteHits && !searchTerm ? (
                      <p className="hint-card">
                        {stalePriceCount.toLocaleString("de-DE")} von {plural(cardPrices.length, "Preis", "Preisen")} sind älter als 30 Tage.{" "}
                        <button className="link-button inline" type="button" onClick={() => setOnlyRecent(true)}>
                          Nur Preise der letzten {MAX_AGE_DAYS} Tage zeigen
                        </button>
                      </p>
                    ) : null}
                    {productGrid}
                  </>
                )}
              </section>
              <CartPanel
                model={basket}
                onQuantity={updateQuantity}
                onRemove={removeFromCart}
                onCheckout={() => go("basket")}
                list={listParts && { ...listParts, bar: <ListBar basket={basketSync} compact /> }}
              />
            </div>
          ) : null}

          {section === "offers" ? (
            <section className="offers" aria-labelledby="offers-page-title">
              <SectionHead id="offers-page-title" title="Angebote" meta={plural(sortedOffers.length, "Angebot", "Angebote")} />
              {hintCard}
              <div className="grid-toolbar offers-toolbar">
                <button
                  className={offerMarketsOpen ? "button button-soft filter-toggle open" : "button button-soft filter-toggle"}
                  type="button"
                  aria-expanded={offerMarketsOpen}
                  aria-controls="angebote-maerkte"
                  onClick={() => setOfferMarketsOpen((open) => !open)}
                >
                  {offerChains.size ? plural(offerChains.size, "Markt", "Märkte") : "Alle Märkte"}
                  <ChevronDown className="filter-toggle-chevron" size={16} aria-hidden="true" />
                </button>
                <label className="sort-control">
                  <span className="sr-only">Sortierung</span>
                  <select value={offerSortShown} onChange={(event) => { if (isSortMode(event.target.value)) setOfferSort(event.target.value); }}>
                    {sortOptions(distanceAvailable).map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
                  </select>
                </label>
                {viewToggle}
              </div>
              {offerMarketsOpen ? (
                <div className="filter-panel" id="angebote-maerkte" role="group" aria-label="Märkte für Angebote">
                  <div className="market-chips">
                    <button type="button" className={offerChains.size ? "chip chip-small" : "chip chip-small active"} aria-pressed={!offerChains.size} onClick={() => setOfferChains(new Set())}>
                      Alle Märkte
                    </button>
                    {offerChainOptions.map(({ chain, count, store }) => (
                      <button
                        key={chain.id}
                        type="button"
                        className={offerChains.has(chain.id) ? "chip chip-small active" : "chip chip-small"}
                        aria-pressed={offerChains.has(chain.id)}
                        onClick={() => toggleOfferChain(chain.id)}
                      >
                        <ChainLogo chainId={chain.id} size="sm" />{chain.name}
                        <small>{store ? distanceLabel(store.distanceKm) : count}</small>
                      </button>
                    ))}
                  </div>
                  <p className="note">Es zählen nur Ketten aus „Meine Märkte“{storeScope && onlyNearby ? ` im Umkreis von ${radiusKm}${NBSP}km` : ""}.</p>
                </div>
              ) : null}
              <div className={gridClass}>
                {!sortedOffers.length ? (
                  <div className="empty-card">
                    <strong>{productsLoaded ? "Gerade keine Angebote" : "Angebote werden geladen …"}</strong>
                    {productsLoaded ? <p>{offerChains.size ? "Wähle weitere Märkte oder „Alle Märkte“." : "Vergrößere den Umkreis oder schau später wieder vorbei."}</p> : null}
                  </div>
                ) : null}
                {sortedOffers.slice(0, offersShownCount).map((product) => (
                  <ProductCard
                    key={product.id}
                    product={product}
                    price={offerPrice.get(product.id)}
                    quantity={cart[product.id] ?? 0}
                    active={product.id === detailProductId}
                    row={viewMode === "list"}
                    onSelect={() => openProduct(product.id)}
                    onAdd={() => addToCart(product.id)}
                    onQuantity={(delta) => updateQuantity(product.id, delta)}
                  />
                ))}
              </div>
              {sortedOffers.length > offersShownCount ? (
                <div className="list-more">
                  <span className="muted">{offersShownCount.toLocaleString("de-DE")} von {plural(sortedOffers.length, "Angebot", "Angeboten")}</span>
                  <button className="button button-outline" type="button" onClick={() => setPaging({ key: offersKey, count: offersShownCount + LIST_PAGE_SIZE })}>
                    Mehr laden
                  </button>
                </div>
              ) : null}
            </section>
          ) : null}

          {section === "catalog" ? (
            <CatalogBrowser
              query={query}
              available={catalogAvailable}
              initialCategory={activeCategoryId === "all" ? "" : activeCategoryId}
              comparable={comparableCatalogArticles}
              cart={cart}
              basics={basics}
              lowestOffers={lowestOffers}
              onCompare={compareCatalogArticle}
              onAdd={addCatalogArticle}
              onOpenBasic={openProduct}
            />
          ) : null}

          {section === "basket" && trip ? (
            <TripDone trip={trip.summary} remaining={trip.remaining} onDone={() => setTrip(null)} />
          ) : null}
          {section === "basket" && !trip && shopping && plan ? (
            <ShoppingMode
              plan={plan}
              checked={checkedByList[planKey] ?? []}
              onToggle={flipChecked}
              onFinish={finishShopping}
              onBack={() => setShopping(false)}
            />
          ) : null}
          {section === "basket" && !trip && !(shopping && plan) ? (
            <CheckoutPage
              model={basket}
              basketName={basketSync.activeList?.name}
              basketGroup={activeGroup?.name}
              onShare={() => setShareDialog("choose")}
              shareFeedback={shareFeedback}
              together={togetherNames}
              shareHint={shareHintVisible ? <ShareHint onInvite={() => setShareDialog("together")} onClose={finishShareHint} /> : null}
              routeNear={postcode.length === 5 && storeState !== "failed" ? `${postcode} ${locationLabel}`.trim() : ""}
              onSetLocation={() => setLocationOpen(true)}
              onManage={openListManager}
              onScan={() => setScanning(true)}
              onCopy={activeListId && basketSync.account?.personalId
                ? () => copyBasket(activeListId)
                : undefined}
              onBrowse={() => go("products")}
              onQuantity={updateQuantity}
              onRemove={removeFromCart}
              onClear={emptyCart}
              filters={filterBar}
              list={listParts && { ...listParts, bar: <ListBar basket={basketSync} compact showListPicker={false} /> }}
              view={basketView}
              onView={setBasketView}
              onStartShopping={startShopping}
              favorites={(
                <FavoritesView
                  products={favoriteProducts(favorites, basketProducts)}
                  priceOf={(product) => getCheapest(pricesFor(product))}
                  inCart={(productId) => cart[productId] ?? 0}
                  onOpen={openProduct}
                  onAdd={addToCart}
                  onRemove={flipFavorite}
                  onBrowse={() => go("products")}
                />
              )}
            />
          ) : null}

          {section === "profile" ? (
            <ProfilePage
              auth={accountAuth}
              linkInvite={linkInvite}
              plus={plusStatus}
              onOpenPlus={() => go("plus")}
              alerts={alertService ? {
                controller: priceAlerts,
                basicReference: (itemId) => {
                  const basic = basics.find((entry) => entry.id === itemId);
                  return basic ? formatReferenceAmount(basic.referenceAmount, basic.referenceUnit) : undefined;
                }
              } : undefined}
              markets={{ selection: myMarkets, onChange: chooseMyMarkets }}
              lists={{
                basket: basketSync,
                onBackToBasket: listManagerFromBasket ? () => go("basket") : undefined,
                onShowBasket: () => {
                  setBasketView("einkauf");
                  go("basket");
                  window.scrollTo({ top: 0 });
                }
              }}
              location={{
                postcode,
                onPostcode: setPostcode,
                radiusKm,
                onRadius: setRadiusKm,
                radiusOptions: RADIUS_OPTIONS,
                placeLabel: locationLabel && postcode.length === 5 ? `${postcode} ${locationLabel}` : "",
                status: storeStatusText,
                map: { center: storeCenter, stores, radiusKm, loading: storeState === "loading" }
              }}
            />
          ) : null}
          {section === "plus" ? (
            <PlusPage
              status={plusStatus}
              phase={plusStatusPhase}
              authPhase={auth.state.phase}
              language={document.documentElement.lang}
              onClose={closePlus}
              onSignIn={signInFromPlus}
              onRetry={retryPlusStatus}
            />
          ) : null}
          </Suspense>
        </main>
        <DataSourcesFooter notice={priceNotice} />
      </div>

      <Suspense fallback={null}>
      {detailProduct ? (
        <ProductDetailDialog
          key={detailProductId}
          product={detail?.preview?.gtin ? { ...detailProduct, gtin: detail.preview.gtin } : detailProduct}
          cardImage={detail?.preview}
          prices={listingPrices(inMyMarkets(detailProduct, myMarkets))}
          hasLocation={Boolean(storeScope)}
          quantity={cart[sheetCartId] ?? 0}
          alerts={alertService ? { controller: priceAlerts, auth: accountAuth } : undefined}
          productForArticle={(articleId) => comparisonProducts.find((product) => product.articleId === articleId && !product.basicType)?.id}
          onOpenProduct={openProduct}
          onAdd={() => addToCart(sheetCartId)}
          onQuantity={(delta) => updateQuantity(sheetCartId, delta)}
          onClose={() => setDetail(null)}
          favorite={{ active: favorites.includes(detailProduct.id), onToggle: () => flipFavorite(detailProduct.id) }}
        />
      ) : null}
      {scanning ? <ReceiptScanDialog auth={accountAuth} onClose={() => setScanning(false)} /> : null}
      {shareDialog ? (
        <ShareBasketDialog
          basket={basketSync}
          signedIn={signedIn}
          displayName={ownDisplayName}
          start={shareDialog}
          onSignIn={signInToShare}
          onSendCopy={() => void shareCart()}
          onInvited={finishShareHint}
          onClose={() => setShareDialog(null)}
        />
      ) : null}
      </Suspense>
      {removal ? (
        <div className="undo-toast" role="status" aria-live="polite">
          <span>{removal.label}</span>
          <button onClick={undoRemoval} type="button">Rückgängig</button>
        </div>
      ) : null}
    </div>
  );
}

// Schnellschalter oben: wechselt zwischen Hell und Dunkel (Automatisch gibt es im Profil).
function ThemeToggle() {
  const theme = useTheme();
  const dark = theme.resolved === "dark";
  const label = dark ? "Helle Darstellung" : "Dunkle Darstellung";
  return (
    <button className="round-button theme-toggle" type="button" aria-label={label} title={label} onClick={() => theme.setChoice(dark ? "light" : "dark")}>
      {dark ? <Sun size={20} aria-hidden="true" /> : <Moon size={20} aria-hidden="true" />}
    </button>
  );
}

function Switch({ checked, onChange, label, hint, disabled = false }: { checked: boolean; onChange: (value: boolean) => void; label: string; hint?: string; disabled?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={checked} disabled={disabled} className={checked ? "switch on" : "switch"} onClick={() => onChange(!checked)}>
      <span className="switch-track" aria-hidden="true"><span /></span>
      <span className="switch-label">{label}{hint ? <small>{hint}</small> : null}</span>
    </button>
  );
}

// Kompakter Fußbereich mit direktem Zugang zu den gesammelten Datenquellen und Lizenzen.
function DataSourcesFooter({ notice }: { notice?: PriceNotice }) {
  return (
    <footer className="data-sources" aria-label="Datenquellen">
      <p>
        {notice === "demo"
          ? <span>Im Demo-Modus sind alle Preise Beispiele, keine aktuellen Angebote. </span>
          : notice ? (
            <span className="data-sources-note">{notice === "mixed" ? "Einige Preise sind Beispiele. Beobachtete Preise tragen ein Datum. " : "Preise sind Beobachtungen mit Datum. "}</span>
          ) : null}
        <a href={`${import.meta.env.BASE_URL}datenquellen/`}>Datenquellen und Lizenzen</a>
      </p>
      <p className="footer-links">
        <a href={import.meta.env.BASE_URL}>So funktioniert Korblo</a>
        <a href={`${import.meta.env.BASE_URL}support/`}>Hilfe &amp; Kontakt</a>
        <a href={`${import.meta.env.BASE_URL}impressum/`}>Impressum</a>
        <a href={`${import.meta.env.BASE_URL}datenschutz/`}>Datenschutz</a>
      </p>
    </footer>
  );
}

function productTypeLabel(product: GroceryProduct) {
  return product.productType || product.category || "Produkte";
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>
);
