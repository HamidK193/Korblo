import Foundation
import Observation
import PreisfuchsData
import PreisfuchsDomain

@MainActor
@Observable
final class PriceListModel {
    let environment: AppEnvironment
    let account: AccountModel
    let plus: PlusModel
    let priceAlarms: PriceAlarmStore
    /// Preisalarme im Konto (Server); ohne Dienst (Demo) nicht verfügbar.
    let priceAlerts: PriceAlertsModel
    let shoppingProgress: ShoppingProgressStore
    /// „Oft gekauft“ und „Angebote für dich“: nur auf dem Gerät gezählt (docs/UX_V3_EINFACH.md).
    let purchaseHistory: PurchaseHistoryStore
    /// „Einkaufen“ auf Start: Der Korb öffnet den Einkaufsmodus, sobald er sichtbar ist.
    var requestsShoppingMode = false
    var reportService: (any PriceReportServicing)? { environment.reports }
    var feedbackService: (any ProductFeedbackServicing)? { environment.feedback }
    private let defaults: UserDefaults
    private var searchIndex = CatalogSearch(products: [])
    private let articleService: ArticleSearchService?
    private let basicsService: (any BasicTypesServicing)?
    private let serverSearch: ArticleSearchResults
    private var localSearchProducts: [GroceryProduct] = []
    private var filteredLocalProducts: [GroceryProduct] = []
    private var catalogCategories: [String] = []
    private var catalogCategoryPositions: [String: Int] = [:]
    private let selectionStore: LocalSelectionStore
    private let basketsKey: String
    private(set) var savedBaskets: SavedBaskets
    var activeBasket: SavedBasket { savedBaskets.active }
    private(set) var basketSyncMessage: String?
    /// Ein Abgleich der Körbe läuft; „Gemeinsam bearbeiten“ wartet darauf (`waitForBasketSync`).
    @ObservationIgnored var syncingBaskets = false
    /// Kurz nach einer Änderung an einem gemeinsamen Korb gleicht die App ab, statt auf den 20-Sekunden-Takt zu warten.
    @ObservationIgnored private var basketSyncSoon: Task<Void, Never>?
    /// Gruppen für gemeinsame Körbe (Profil → „Gemeinsam einkaufen“, Blatt „Korb teilen“).
    let groups: GroupsModel

    var canEditActiveBasket: Bool {
        guard let link = activeBasket.link, link.owner == account.user?.id else { return true }
        return !link.readOnly
    }

    func canManageBasket(_ basket: SavedBasket) -> Bool {
        guard let link = basket.link, link.owner == account.user?.id else { return true }
        return link.personal || link.detached == true
    }
    /// Letzter geladener Stand für den Start ohne Netz (nil im Demo-Modus und in Tests ohne Cache).
    private let snapshotCache: PriceSnapshotCache?
    /// Laufendes Speichern des Stands (für Tests abwartbar).
    @ObservationIgnored private(set) var cacheWrite: Task<Void, Never>?
    private var savedProducts: [String: GroceryProduct] = [:]
    private(set) var selectionError: String?
    /// Geladene Beobachtungen ohne Ortsfilter: Quelle für `products`, den Offline-Speicher und die Listen.
    private var loadedProducts: [GroceryProduct] = []
    /// Was die App zeigt: `loadedProducts`, mit PLZ nur mit Preisen von Ketten im Umkreis.
    private(set) var products: [GroceryProduct] = []
    /// Standardketten mit Filiale im gewählten Umkreis; nil = ganz Deutschland (keine PLZ, Demo, Fehler).
    private(set) var nearbyChains: Set<String>?
    /// Filialen im Umkreis mit Entfernung für die Sortierung „Entfernung“; nil ohne Standort.
    private(set) var storeDistances: StoreDistances?
    /// „Meine Märkte“: vom Nutzer gewählte Standardketten (Kennungen wie `lidl`); nil = alle Märkte.
    private(set) var preferredChains: Set<String>?
    static let preferredChainsKey = "korblo.preferredChains"
    /// Märkte, deren Preise die App zeigt: Umkreis, beschränkt auf „Meine Märkte“; nil = keine Einschränkung.
    private var scopeKeys: Set<String>? { Chains.scopeKeys(nearby: nearbyChains, selected: preferredChains) }
    /// Ortsfilter in Worten oder warum er fehlt (Kopfzeile); nil ohne PLZ.
    private(set) var locationNotice: String?
    /// true, wenn `locationNotice` nur den Umkreis nennt („Preise von Ketten mit Filiale bis …“) und kein Problem.
    /// Start und Korb lassen diese Zeile weg, weil der Kopf PLZ und Umkreis schon zeigt (UX v3).
    private(set) var locationNoticeIsScope = false
    /// Ungefilterte Fassung nachgeladener Katalogartikel, damit Listen alle Preise behalten.
    @ObservationIgnored private var unscopedExtras: [String: GroceryProduct] = [:]
    @ObservationIgnored private var pendingLocation: (postalCode: String, radiusKM: Double)?
    private let geocode: (@Sendable (String) async -> GeoPoint?)?
    private(set) var origin: DataOrigin
    private(set) var loadedAt: Date?
    private(set) var isLoading = false
    private(set) var errorMessage: String?
    var awaitsFirstPrices: Bool { loadedAt == nil && errorMessage == nil }
    private(set) var isTruncated = false
    /// Mitte der gewählten PLZ (aus den Filialen dort oder vom Ortsdienst); nil ohne Standort. Start schickt sie nur
    /// gerundet an `start_page` (`StartPageQuery`), nie die Position des Geräts.
    private(set) var locationCenter: GeoPoint?
    private var locationRadiusKM = LocationPreference.defaultRadiusKM
    /// Start aus einer Abfrage (`start_page`, docs/START_RPC.md). nil ohne Standort, im Demo-Modus, solange sie
    /// lädt und nach drei Fehlversuchen: Dann rechnet Start die Reihen wie bisher aus allen Preisen (Rückfall).
    private(set) var startPage: StartPage?
    private let startPageLoader: StartPageLoader?
    @ObservationIgnored private var startPageLoadedQuery: StartPageQuery?
    /// Wann Start geantwortet hat oder gescheitert ist; danach kommen alle Preise (`loadAfterStart`).
    @ObservationIgnored private var startPageSettledAt: Date?
    /// Jemand braucht alle Preise sofort: anderer Tab oder ein geöffnetes Produkt.
    @ObservationIgnored private var needsAllPrices = false
    /// Die große Preisabfrage wartet noch auf Start; so lange lädt auch die Rückkehr in den Vordergrund nicht.
    @ObservationIgnored private var waitsForStart = false
    /// Produkttypen („Basics“) für die Startseite; leer im Demo-Modus und nach Fehlern.
    private(set) var basicSummaries: [BasicSummary] = []
    /// Basics als Produkte mit ihren aktuellen Angeboten (Typ → Produkt), sobald geladen.
    private(set) var basicProducts: [String: GroceryProduct] = [:]
    /// Je Typ die günstigste Beobachtung (Preis und Datum) für „Vergleichbar: … ab …“ in der Suche.
    private(set) var basicLowestOffers: [String: UnpricedCatalog.LowestOffer] = [:]
    var searchText = "" {
        didSet {
            updateSearchResults()
            serverSearch.update(searchText)
        }
    }
    var filters = CatalogFilters() { didSet { updateSearchResults() } }
    private(set) var catalogCategory: String? = nil { didSet { updateSearchResults() } }
    var canBrowseCatalog: Bool { articleService != nil }
    var filteredProducts: [GroceryProduct] {
        guard !serverSearch.hits.isEmpty else { return filteredLocalProducts }
        var ids = Set(localSearchProducts.map(\.id))
        let remoteIDs = Set(serverSearch.hits.map { $0.articleId.uuidString.lowercased() })
        let additional = products.filter {
            (catalogCategory == nil || $0.category == catalogCategory) && $0.hasCurrentPrice()
                && remoteIDs.contains($0.id.lowercased()) && ids.insert($0.id).inserted
        }
        guard !additional.isEmpty else { return filteredLocalProducts }
        let matches = localSearchProducts + additional
        return filters == CatalogFilters() ? matches : filters.apply(to: matches, stores: storeDistances)
    }

    /// „Entfernung“ gibt es nur mit Standort und geladenen Filialen im Umkreis (docs/SUCHE.md).
    var hasStoreDistances: Bool { storeDistances?.isEmpty == false }
    var sortOptions: [CatalogSort] { CatalogSort.options(hasStores: hasStoreDistances) }

    var additionalSearchHits: [ArticleSearchHit] {
        // The RPC has no retailer/category/discount metadata to apply these filters.
        var restrictions = filters
        restrictions.sort = .recommended
        guard restrictions == CatalogFilters(), catalogCategory == nil else { return [] }
        // Treffer ohne Preis fehlen (Betreiberentscheidung 14.12.2026, `GroceryProduct.hasCurrentPrice`).
        let hits = ArticleSearchMerge.additionalHits(serverSearch.hits,
            localArticleIDs: Set(products.map(\.id)), localProductIDs: Set(products.map(\.id)))
            .filter { $0.bestPrice != nil }
        guard filters.sort == .price else { return hits }
        return hits.sorted { left, right in
            switch (left.bestPrice, right.bestPrice) {
            case let (a?, b?) where a != b: return a < b
            case (_?, nil): return true
            case (nil, _?): return false
            default: return left.rank > right.rank
            }
        }
    }
    private(set) var searchHistory: [String]
    /// Zuletzt gescannter Barcode, bis die Suche ihn ausgewertet hat: Findet sie dazu nur einen Artikel ohne
    /// Preis, öffnet sie dessen Produktseite (`CatalogArticle.scanTarget`), damit man einen Preis melden kann.
    var scannedCode: String?
    var selectedTab = AppTab.home {
        didSet { if selectedTab != .home { needsAllPrices = true } }
    }
    var selectedProduct: GroceryProduct? {
        didSet {
            if let selectedProduct {
                rememberViewed(selectedProduct.id)
                needsAllPrices = true
            }
        }
    }
    /// Zuletzt geöffnete Produkte (neueste zuerst) für „Zuletzt angesehen“ auf der Startseite.
    private(set) var recentlyViewedIDs: [String]
    static let recentlyViewedKey = "korblo.recentlyViewed"
    private(set) var favoriteIDs: Set<String> = []
    private(set) var shoppingIDs: Set<String> = []

    init(environment: AppEnvironment, defaults: UserDefaults = .standard,
         searchService: (any ArticleSearchServicing)? = nil,
         basicsService: (any BasicTypesServicing)? = nil,
         snapshotCache: PriceSnapshotCache? = nil,
         geocode: (@Sendable (String) async -> GeoPoint?)? = nil,
         startPageService: (any StartPageServicing)? = nil,
         startPageRetryDelay: Duration = .milliseconds(800),
         simulatorPlusStore: (any PlusPurchasing)? = nil) {
        self.environment = environment
        self.snapshotCache = snapshotCache
        self.geocode = geocode
        // Reuse the same validated bundle configuration as AppEnvironment.bootstrap.
        // Demo mode stays entirely local; injection keeps searches testable offline.
        let config = environment.origin == .live ? AppConfig(info: Bundle.main.infoDictionary ?? [:]) : nil
        let articleService = config.map { ArticleSearchService(config: $0) }
        self.articleService = articleService
        self.basicsService = basicsService ?? articleService
        // `--legacy-start` (UI-Test der Ladezeit): Start wie vor `start_page`, nur aus allen Preisen.
        let startService: (any StartPageServicing)? = startPageService ?? (LaunchFlags.legacyStart ? nil : articleService)
        startPageLoader = startService.map { service in
            StartPageLoader(retryDelay: startPageRetryDelay) { try await service.startPage($0) }
        }
        serverSearch = ArticleSearchResults(service: searchService ?? articleService)
        let account = AccountModel(auth: environment.auth)
        self.account = account
        let verifySandbox: (@MainActor () async -> Bool)?
        if environment.plusSandboxPreview {
            verifySandbox = PlusPurchaseConfiguration.isVerifiedSandbox
        } else {
            verifySandbox = nil
        }
        let plusStore = simulatorPlusStore ?? environment.plusAppleKey.map {
            RevenueCatPlusStore(apiKey: $0, sandboxPreview: environment.plusSandboxPreview)
        }
        plus = PlusModel(account: account, server: environment.plusStatus, store: plusStore,
                         defaults: defaults, verifySandbox: verifySandbox)
        groups = GroupsModel(service: environment.groups, account: account)
        self.defaults = defaults
        priceAlarms = PriceAlarmStore(defaults: defaults, namespace: environment.origin == .demo ? "demo" : "observations")
        priceAlerts = PriceAlertsModel(service: environment.priceAlerts,
                                       push: environment.priceAlerts == nil ? nil : PushRegistration.shared)
        shoppingProgress = ShoppingProgressStore(defaults: defaults, namespace: environment.origin == .demo ? "demo" : "observations")
        purchaseHistory = PurchaseHistoryStore(defaults: defaults, namespace: environment.origin == .demo ? "demo" : "observations")
        selectionStore = LocalSelectionStore(defaults: defaults, namespace: environment.origin == .demo ? "demo" : "observations")
        basketsKey = "korblo.baskets.v1.\(environment.origin == .demo ? "demo" : "observations")"
        let initialBasket = SavedBasket(progress: shoppingProgress.snapshot)
        savedBaskets = SavedBaskets(first: initialBasket)
        searchHistory = defaults.stringArray(forKey: "korbwert.searchHistory") ?? []
        preferredChains = Self.storedPreferredChains(defaults.stringArray(forKey: Self.preferredChainsKey))
        recentlyViewedIDs = defaults.stringArray(forKey: Self.recentlyViewedKey) ?? []
        origin = environment.origin
        do {
            let saved = try selectionStore.load()
            favoriteIDs = Set(saved.favorites.map(\.id))
            shoppingIDs = Set(saved.shopping.map(\.id))
            savedProducts = Dictionary((saved.shopping + saved.favorites).map { ($0.id, $0) }, uniquingKeysWith: { first, _ in first })
        } catch {
            // Keep the unreadable JSON before the first new save replaces it.
            selectionStore.preserveUnreadableData()
            selectionError = "\(Wording.basket) und Favoriten konnten nicht gelesen werden. Eine Kopie der alten Daten bleibt auf diesem Gerät gesichert; neue Einträge werden normal gespeichert."
        }
        if let data = defaults.data(forKey: basketsKey) {
            if let stored = try? JSONDecoder().decode(SavedBaskets.self, from: data), !stored.baskets.isEmpty {
                savedBaskets = stored
                savedBaskets.activeID = stored.active.id
            } else {
                let backup = basketsKey + ".backup"
                if defaults.object(forKey: backup) == nil { defaults.set(data, forKey: backup) }
                selectionError = "Die gespeicherten Körbe konnten nicht gelesen werden."
            }
        }
        if savedBaskets.active.id == initialBasket.id {
            var migrated = initialBasket
            migrated.products = selectedProducts(ids: shoppingIDs, scoped: false)
            migrated.isSeed = migrated.products.isEmpty
            savedBaskets.active = migrated
        }
        applyActiveBasket()
        shoppingProgress.allowsChecking = { [weak self] in self?.canEditActiveBasket ?? true }
        shoppingProgress.onChange = { [weak self] in self?.saveActiveBasket() }
    }

    var basketPreviews: [SavedBasket] {
        let limit = activeBasket.name == Wording.basket ? 2 : 1
        return Array(savedBaskets.baskets.filter { $0.id != savedBaskets.activeID && !$0.products.isEmpty }
            .sorted { $0.updatedAt > $1.updatedAt }.prefix(limit))
    }

    func basketPlan(_ basket: SavedBasket) -> ListPlan? {
        let products = basket.products.map { product in
            scoped(loadedProducts.first { $0.id == product.id } ?? basicProducts[product.id] ?? product)
        }
        return ListPlan.make(products: products, quantities: basket.progress.quantities, choice: basket.progress.planChoice ?? .auto)
    }

    func selectBasket(_ id: UUID) {
        guard id != savedBaskets.activeID, savedBaskets.baskets.contains(where: { $0.id == id }) else { return }
        savedBaskets.activeID = id
        requestsShoppingMode = false
        applyActiveBasket()
        persistBaskets()
        persistSelections()
    }

    func createBasket(name: String) {
        let basket = SavedBasket(name: SavedBasket.displayName(name))
        savedBaskets.baskets.append(basket)
        selectBasket(basket.id)
    }

    @discardableResult
    func createGroupBasket(_ id: UUID, name: String, in householdID: UUID) async throws -> UUID {
        let name = SavedBasket.displayName(name)
        return try await writeGroupBasket(in: householdID) { service, userID in
            try await service.create(id, household: householdID, name: name)
            guard let remote = try await service.lists().first(where: { $0.id == id && $0.householdID == householdID }) else {
                throw GroupFailure.server
            }
            try verifyBasketSession(userID)

            // Erst der bestätigte Serverkorb erscheint lokal. Beim Wiederholen bleibt seine ID dieselbe.
            if let existing = savedBaskets.baskets.first(where: { $0.link?.owner == userID && $0.link?.listID == id }) {
                return existing.id
            }
            let name = SavedBasket.displayName(remote.name)
            let link = BasketLink(owner: userID, listID: id, householdID: householdID, baseName: name, personal: false)
            let basket = SavedBasket(name: name, link: link)
            savedBaskets.baskets.append(basket)
            persistBaskets()
            return basket.id
        }
    }

    func canRenameGroupBasket(_ basket: SavedBasket) -> Bool {
        guard let householdID = sharedGroupID(of: basket) else { return false }
        return basket.link?.readOnly != true && groups.overview.group(householdID) != nil
    }

    func renameGroupBasket(_ id: UUID, to draft: String, in householdID: UUID) async throws {
        let name = SavedBasket.displayName(draft)
        try await writeGroupBasket(in: householdID) { service, userID in
            guard let basket = savedBaskets.baskets.first(where: { $0.id == id }),
                  sharedGroupID(of: basket) == householdID, var link = basket.link else { throw GroupFailure.server }
            guard !link.readOnly else { throw GroupFailure.plusRequired }
            try await service.rename(link.listID, name: name)
            guard try await service.lists().contains(where: {
                $0.id == link.listID && $0.householdID == householdID && $0.name == name
            }) else { throw GroupFailure.server }
            try verifyBasketSession(userID)

            guard var current = savedBaskets.baskets.first(where: { $0.id == id }),
                  current.link == link else { throw GroupFailure.server }
            current.name = name
            link.baseName = name
            current.link = link
            updateBasket(current)
        }
    }

    private func writeGroupBasket<Result>(
        in householdID: UUID, operation: @MainActor (any BasketSyncing, UUID) async throws -> Result
    ) async throws -> Result {
        guard let user = account.user, let service = environment.baskets else { throw GroupFailure.loginRequired }
        await waitForBasketSync()
        try verifyBasketSession(user.id)
        guard !syncingBaskets, groups.overview.group(householdID) != nil else { throw GroupFailure.server }
        syncingBaskets = true
        defer { syncingBaskets = false }
        return try await operation(service, user.id)
    }

    @discardableResult
    func copyBasketForShopping(_ id: UUID) -> Bool {
        guard let source = savedBaskets.baskets.first(where: { $0.id == id }), !source.products.isEmpty else { return false }
        let names = Set(savedBaskets.baskets.map { $0.name.lowercased() })
        var name = source.name
        for number in 1...(names.count + 1) {
            let suffix = number == 1 ? " (Einkauf)" : " (Einkauf \(number))"
            let title = source.name.prefix(40 - suffix.count).trimmingCharacters(in: .whitespacesAndNewlines)
            name = title + suffix
            if !names.contains(name.lowercased()) { break }
        }
        let progress = ShoppingProgressStore.Snapshot(quantities: source.progress.quantities,
                                                      planChoice: source.progress.planChoice)
        let copy = SavedBasket(name: name, products: source.products, progress: progress)
        savedBaskets.baskets.append(copy)
        selectBasket(copy.id)
        return true
    }

    func renameBasket(_ id: UUID, to name: String) {
        guard let index = savedBaskets.baskets.firstIndex(where: { $0.id == id }),
              canManageBasket(savedBaskets.baskets[index]) else { return }
        savedBaskets.baskets[index].name = SavedBasket.displayName(name)
        savedBaskets.baskets[index].isSeed = false
        savedBaskets.baskets[index].updatedAt = .now
        persistBaskets()
    }

    func deleteBasket(_ id: UUID) {
        guard savedBaskets.baskets.count > 1, let basket = savedBaskets.baskets.first(where: { $0.id == id }),
              canManageBasket(basket) else { return }
        if let link = basket.link, link.owner == account.user?.id, link.personal, link.detached != true {
            savedBaskets.pendingDeletes.append(link)
        }
        savedBaskets.baskets.removeAll { $0.id == id }
        if savedBaskets.activeID == id { selectBasket(savedBaskets.baskets[0].id) }
        persistBaskets()
    }

    private func applyActiveBasket() {
        let basket = savedBaskets.active
        shoppingIDs = Set(basket.products.map(\.id))
        for product in basket.products { savedProducts[product.id] = product }
        shoppingProgress.select(basket.progress)
    }

    private func saveActiveBasket() {
        var basket = savedBaskets.active
        let products = selectedProducts(ids: shoppingIDs, scoped: false)
        let progress = shoppingProgress.snapshot
        guard basket.products != products || basket.progress != progress else { return }
        basket.products = products
        if !products.isEmpty { basket.isSeed = false }
        basket.progress = progress
        basket.updatedAt = .now
        savedBaskets.active = basket
        persistBaskets()
        if let link = basket.link, !link.personal, link.detached != true { syncBasketsSoon() }
    }

    /// Änderungen an einem gemeinsamen Korb nach kurzer Pause hochladen (mehrere Tipps ergeben einen Abgleich).
    private func syncBasketsSoon() {
        guard account.user != nil, environment.baskets != nil else { return }
        basketSyncSoon?.cancel()
        basketSyncSoon = Task { [weak self] in
            try? await Task.sleep(for: .seconds(2))
            guard !Task.isCancelled else { return }
            await self?.syncBaskets()
        }
    }

    private func persistBaskets() {
        do {
            defaults.set(try JSONEncoder().encode(savedBaskets), forKey: basketsKey)
            selectionError = nil
        } catch {
            selectionError = "Die Körbe konnten nicht gespeichert werden."
        }
    }

    var shoppingProducts: [GroceryProduct] { selectedProducts(ids: shoppingIDs) }
    var favoriteProducts: [GroceryProduct] { selectedProducts(ids: favoriteIDs) }
    /// Einkaufsplan der Liste: Liste, Marktvergleich und Einkaufsmodus zeigen dieselben Preise und dieselbe Summe.
    var listPlan: ListPlan? {
        ListPlan.make(products: shoppingProducts, quantities: shoppingProgress.quantities, choice: shoppingProgress.planChoice)
    }

    /// Artikel der Liste oder Favoriten; `scoped: false` für den Speicher (alle Preise, ohne Ortsfilter).
    private func selectedProducts(ids: Set<String>, scoped applyScope: Bool = true) -> [GroceryProduct] {
        let current = Dictionary(loadedProducts.map { ($0.id, $0) }, uniquingKeysWith: { first, _ in first })
        return ids.compactMap { id in
            (current[id] ?? savedProducts[id]).map { applyScope ? scoped($0) : $0 }
        }.sorted {
            let order = $0.name.localizedStandardCompare($1.name)
            return order == .orderedSame ? $0.id < $1.id : order == .orderedAscending
        }
    }

    private func persistSelections() {
        saveActiveBasket()
        do {
            try selectionStore.save(LocalSelections(shopping: selectedProducts(ids: shoppingIDs, scoped: false),
                                                    favorites: selectedProducts(ids: favoriteIDs, scoped: false)))
            selectionError = nil
        } catch {
            selectionError = "Der \(Wording.basket) konnte nicht gespeichert werden. Bitte versuche es erneut."
        }
    }

    private func updateSearchResults() {
        localSearchProducts = searchIndex.products(matching: searchText).filter {
            catalogCategory == nil || $0.category == catalogCategory
        }
        filteredLocalProducts = filters == CatalogFilters()
            ? localSearchProducts : filters.apply(to: localSearchProducts, stores: storeDistances)
    }

    func loadSearchProduct(for hit: ArticleSearchHit) async throws -> GroceryProduct? {
        if let local = products.first(where: { $0.id.caseInsensitiveCompare(hit.articleId.uuidString) == .orderedSame }) {
            return local
        }
        guard let articleService else { return nil }
        if let page = try? await articleService.browse(term: hit.id.uuidString, pageSize: 1),
           let entry = page.entries.first(where: { $0.id == hit.id }) {
            return presented(try await articleService.loadProduct(for: entry))
        }
        let product = try await articleService.loadProduct(for: hit)
        return product.map { presented($0) }
    }

    func browseCatalog(term: String, category: String?, after cursor: CatalogCursor?,
                       onlyPriced: Bool) async throws -> CatalogPage {
        guard let articleService else { throw URLError(.unsupportedURL) }
        return try await articleService.browse(term: term, category: category, after: cursor, onlyPriced: onlyPriced)
    }

    var localSearchFallback: [GroceryProduct] { filteredLocalProducts }

    func catalogSearchRows(_ entries: [CatalogEntry], query: CatalogQuery) -> [CatalogArticle] {
        let rows = CatalogArticle.rows(entries: query.matchingEntries(entries), products: products, excluding: [],
                                       includesUnpriced: query.includesUnpriced)
        let candidates = query.includesUnpriced || scopeKeys == nil ? rows : rows.filter { $0.product.hasCurrentPrice() }
        guard filters != CatalogFilters() else { return candidates }
        let filtered = filters.apply(to: candidates.map(\.product), stores: storeDistances)
        let byID = Dictionary(uniqueKeysWithValues: candidates.map { ($0.product.id, $0.entry) })
        let productsByID = Dictionary(uniqueKeysWithValues: filtered.map { ($0.id, $0) })
        let order = filters.sort == .recommended ? candidates.map(\.product.id) : filtered.map(\.id)
        return order.compactMap { id in
            guard let entry = byID[id], let product = productsByID[id] else { return nil }
            return CatalogArticle(entry: entry, product: product)
        }
    }

    func loadSearchProduct(for entry: CatalogEntry) async throws -> GroceryProduct {
        if let local = loadedProducts.first(where: { $0.id.caseInsensitiveCompare(entry.id.uuidString) == .orderedSame }) {
            return presented(entry.product(prices: local.prices))
        }
        guard let articleService else { return entry.product() }
        return presented(try await articleService.loadProduct(for: entry))
    }

    // MARK: - Standort (PLZ und Umkreis)

    /// PLZ und Umkreis aus dem Standort-Blatt: Filialen im Umkreis laden (wie Web und Android) und Preise auf
    /// die Ketten mit Filiale dort beschränken. Ohne gültige PLZ und im Demo-Modus bleibt ganz Deutschland;
    /// bei Fehlern auch, mit Hinweis, und der nächste Vordergrund-Wechsel versucht es erneut.
    func updateLocation(postalCode: String, radiusKM: Double) async {
        guard let preference = LocationPreference(postalCode: postalCode, radiusKM: radiusKM), let articleService else {
            pendingLocation = nil
            setLocationCenter(nil)
            setNearbyChains(nil, notice: nil)
            return
        }
        pendingLocation = (preference.postalCode, preference.radiusKM)
        let area = "\(Int(preference.radiusKM)) km um \(preference.postalCode)"
        do {
            // Mitte der PLZ aus den eigenen Filialdaten, sonst über den Ortsdienst des Geräts.
            let postcodeStores = try await articleService.stores(postalCode: preference.postalCode)
            var center = NearbyStores.center(of: postcodeStores)
            if center == nil, let geocode { center = await geocode(preference.postalCode) }
            try Task.checkCancellation()
            guard let center else {
                pendingLocation = nil
                setLocationCenter(nil)
                setNearbyChains(nil, notice: "PLZ \(preference.postalCode) nicht gefunden · Preise aus ganz Deutschland")
                return
            }
            // Mit der Mitte kann Start schon laden (`startPageQuery`), während die Filialen im Umkreis noch kommen.
            setLocationCenter(center, radiusKM: preference.radiusKM)
            let rows = try await articleService.stores(near: center, radiusKM: preference.radiusKM)
            try Task.checkCancellation()
            let chains = NearbyStores.chains(in: rows, center: center, radiusKM: preference.radiusKM)
            let distances = NearbyStores.distances(in: rows, center: center, radiusKM: preference.radiusKM)
            pendingLocation = nil
            setNearbyChains(chains, notice: chains.isEmpty
                ? "Keine Filiale der Standardketten bis \(area)"
                : "Preise von Ketten mit Filiale bis \(area)", distances: distances)
        } catch {
            if error is CancellationError || Task.isCancelled { return }
            setLocationCenter(nil)
            setNearbyChains(nil, notice: "Märkte in der Nähe nicht geladen · Preise aus ganz Deutschland")
        }
    }

    /// Mitte und Umkreis für `start_page`; nil = kein Standort (Start rechnet dann aus allen Preisen).
    func setLocationCenter(_ center: GeoPoint?, radiusKM: Double = LocationPreference.defaultRadiusKM) {
        if locationCenter != center { locationCenter = center }
        if locationRadiusKM != radiusKM { locationRadiusKM = radiusKM }
        // Ohne Mitte kommt keine Antwort von Start: alle Preise nicht länger zurückhalten.
        if center == nil { startPageSettledAt = .distantPast }
    }

    /// Anfrage für `start_page` aus PLZ-Mitte, Umkreis und „Meine Märkte“; nil ohne Standort oder ohne Server.
    /// App-Preise zählen auf Start nicht (wie `comparisonPrices`).
    var startPageQuery: StartPageQuery? {
        guard let locationCenter, startPageLoader != nil else { return nil }
        return StartPageQuery(center: locationCenter, radiusKM: locationRadiusKM, chains: preferredChains)
    }

    /// Lädt Start für die aktuelle Anfrage (bis zu 10 Minuten aus dem Zwischenspeicher, `force` lädt neu). Nach drei
    /// Fehlversuchen bleibt `startPage` leer, und Start zeigt die Reihen aus den alten Abfragen.
    func loadStartPage(force: Bool = false) async {
        guard let query = startPageQuery, let startPageLoader else {
            startPage = nil
            startPageLoadedQuery = nil
            return
        }
        // Andere Anfrage (PLZ, Umkreis, Märkte): die alten Reihen gelten nicht mehr.
        if startPageLoadedQuery != query {
            startPage = nil
            startPageLoadedQuery = nil
        }
        do {
            let page = try await startPageLoader.load(query, force: force)
            guard query == startPageQuery else { return }
            startPage = page
            startPageLoadedQuery = query
            startPageSettledAt = startPageSettledAt ?? Date()
        } catch {
            guard !(error is CancellationError), !Task.isCancelled, query == startPageQuery else { return }
            startPage = nil
            startPageLoadedQuery = nil
            startPageSettledAt = startPageSettledAt ?? Date()
        }
    }

    /// Setzt den Ortsfilter (nil = ganz Deutschland) und rechnet die gezeigten Preise neu. `distances`: Filialen im
    /// Umkreis mit Entfernung für „Entfernung“; fällt der Standort weg, gilt wieder „Empfohlen“.
    func setNearbyChains(_ chains: Set<String>?, notice: String?, distances: StoreDistances? = nil) {
        locationNotice = notice
        // Mit Ketten im Umkreis nennt der Hinweis nur den Umkreis; ohne (nil oder leer) beschreibt er ein Problem.
        locationNoticeIsScope = notice != nil && chains?.isEmpty == false
        let newDistances: StoreDistances? = chains == nil ? nil : distances
        let distancesChanged = newDistances != storeDistances
        storeDistances = newDistances
        if filters.sort == .distance && !hasStoreDistances {
            filters.sort = .recommended
        }
        guard chains != nearbyChains else {
            if distancesChanged { updateSearchResults() }
            return
        }
        nearbyChains = chains
        applyScope()
        checkPriceAlarms()
    }

    /// Gespeicherte Auswahl „Meine Märkte“: nur bekannte Standardketten; leer oder alle gewählt heißt „alle“ (nil).
    nonisolated static func storedPreferredChains(_ stored: [String]?) -> Set<String>? {
        let known = Set(Chains.standard.map(\.id))
        let chosen = Set(stored ?? []).intersection(known)
        return chosen.isEmpty || chosen == known ? nil : chosen
    }

    /// Setzt „Meine Märkte“ (nil, leer oder alle = jeder Markt) und rechnet die gezeigten Preise neu.
    /// Listen und Favoriten behalten alle gespeicherten Preise.
    func setPreferredChains(_ chains: Set<String>?) {
        let chosen = Self.storedPreferredChains(chains.map(Array.init))
        guard chosen != preferredChains else { return }
        preferredChains = chosen
        if let chosen {
            defaults.set(chosen.sorted(), forKey: Self.preferredChainsKey)
        } else {
            defaults.removeObject(forKey: Self.preferredChainsKey)
        }
        applyScope()
        checkPriceAlarms()
    }

    private func applyScope() {
        products = scopeKeys.map { chains in loadedProducts.map { NearbyStores.scoped($0, to: chains) } } ?? loadedProducts
        searchIndex = CatalogSearch(products: products)
        updateSearchResults()
    }

    private func scoped(_ product: GroceryProduct) -> GroceryProduct {
        scopeKeys.map { NearbyStores.scoped(product, to: $0) } ?? product
    }

    /// Nachgeladenes Produkt für die Anzeige (mit Ortsfilter); die volle Fassung bleibt für Listen.
    private func presented(_ product: GroceryProduct) -> GroceryProduct {
        unscopedExtras[product.id] = product
        return scoped(product)
    }

    /// Volle Fassung eines gezeigten Produkts (alle Preise), z. B. zum Speichern auf der Liste.
    private func unscoped(_ product: GroceryProduct) -> GroceryProduct {
        loadedProducts.first { $0.id == product.id } ?? basicProducts[product.id] ?? unscopedExtras[product.id] ?? product
    }

    /// Merkt ein geöffnetes Produkt vorn in „Zuletzt angesehen“ (ohne Doppelte, höchstens zwölf).
    nonisolated static func recentlyViewed(adding id: String, to ids: [String], limit: Int = 12) -> [String] {
        Array(([id] + ids.filter { $0 != id }).prefix(limit))
    }

    private func rememberViewed(_ id: String) {
        let updated = Self.recentlyViewed(adding: id, to: recentlyViewedIDs)
        guard updated != recentlyViewedIDs else { return }
        recentlyViewedIDs = updated
        defaults.set(updated, forKey: Self.recentlyViewedKey)
    }

    /// „Zuletzt angesehen“: nur Produkte, die der Nutzer selbst geöffnet hat. Neben den geladenen Beobachtungen
    /// auch geöffnete Basics und nachgeladene Katalogartikel dieses Starts (mit Ortsfilter).
    var recentlyViewedProducts: [GroceryProduct] {
        let current = Dictionary(products.map { ($0.id, $0) }, uniquingKeysWith: { first, _ in first })
        return recentlyViewedIDs.compactMap { id in
            if let product = current[id] { return product }
            return (basicProducts[id] ?? unscopedExtras[id]).map { scoped($0) }
        }
    }

    func clearRecentlyViewed() {
        recentlyViewedIDs = []
        defaults.removeObject(forKey: Self.recentlyViewedKey)
    }

    var searchSuggestions: [GroceryProduct] {
        guard !searchText.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else { return [] }
        return Array(filteredProducts.prefix(6))
    }

    /// Märkte für den Filter: je Kette ein Eintrag mit ihrem Namen (Netto Marken-Discount und Netto (Stavenhagen)
    /// sind „Netto“), andere Händler mit dem Namen aus der Beobachtung.
    var retailerOptions: [(id: String, name: String)] {
        let observations = products.flatMap(\.prices).sorted { $0.retailer < $1.retailer }
        let grouped = Dictionary(grouping: observations, by: \.normalizedRetailer)
        return grouped.keys.sorted().compactMap { key in
            grouped[key]?.first.map { (id: key, name: Chains.chain(id: key)?.name ?? $0.retailer) }
        }
    }

    func rememberSearch() {
        let query = searchText.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !query.isEmpty else { return }
        searchHistory.removeAll { $0.localizedCaseInsensitiveCompare(query) == .orderedSame }
        searchHistory.insert(query, at: 0)
        searchHistory = Array(searchHistory.prefix(10))
        defaults.set(searchHistory, forKey: "korbwert.searchHistory")
    }

    /// Ein Eintrag aus „Zuletzt gesucht“ (Löschen-x, UX v3).
    func removeSearch(_ entry: String) {
        searchHistory.removeAll { $0 == entry }
        defaults.set(searchHistory, forKey: "korbwert.searchHistory")
    }

    func clearSearchHistory() {
        searchHistory = []
        defaults.removeObject(forKey: "korbwert.searchHistory")
    }

    var offerProducts: [GroceryProduct] {
        products.filter { product in
            product.comparisonPrices().contains { $0.offerType == "sale" }
        }
    }

    /// Gänge in Markt-Reihenfolge (Server-Position), unbekannte alphabetisch dahinter.
    var categories: [String] {
        Set(products.map(\.category) + catalogCategories).sorted { lhs, rhs in
            let left = catalogCategoryPositions[lhs] ?? Int.max
            let right = catalogCategoryPositions[rhs] ?? Int.max
            return left == right ? lhs.localizedStandardCompare(rhs) == .orderedAscending : left < right
        }
    }

    func imageURL(for category: String) -> URL? {
        products.first { $0.category == category && $0.imageURL != nil }?.imageURL
    }

    /// „Gerade beobachtet“ (wie Android und Web): Produkte mit der neuesten Beobachtung zuerst. Maßgeblich
    /// ist der Preis, den die Karte zeigt (günstigster Vergleichspreis), damit Reihenfolge und Datum passen.
    var recentlyObservedProducts: [GroceryProduct] {
        Self.recentlyObserved(products)
    }

    nonisolated static func recentlyObserved(_ products: [GroceryProduct], limit: Int = 12, now: Date = .now) -> [GroceryProduct] {
        products.compactMap { product -> (product: GroceryProduct, price: PriceObservation)? in
            product.cheapestPrice(now: now).map { (product, $0) }
        }.sorted { left, right in
            if left.price.observedAt != right.price.observedAt { return left.price.observedAt > right.price.observedAt }
            if left.price.price != right.price.price { return left.price.price < right.price.price }
            return left.product.id < right.product.id
        }.prefix(limit).map { $0.product }
    }

    func search(category: String) {
        catalogCategory = category
        filters = CatalogFilters()
        searchText = ""
        selectedTab = .search
    }

    func clearCatalogCategory() {
        catalogCategory = nil
    }

    /// Setzt nur die Kategorie (Filter-Blatt); Suchwort, Filter und Tab bleiben, anders als bei `search(category:)`.
    func setCatalogCategory(_ category: String?) {
        guard category != catalogCategory else { return }
        catalogCategory = category
    }

    func loadIfNeeded() async {
        guard products.isEmpty, !isLoading else { return }
        await restoreCachedSnapshot()
        await reload()
    }

    /// Erstes Laden aller Preise erst nach Start (wie die Website, docs/APP_ABGLEICH.md „Start aus einer Abfrage“):
    /// Mit PLZ wartet die große Preisabfrage, bis `start_page` geantwortet hat oder gescheitert ist, und dann noch
    /// 3 s, höchstens 10 s insgesamt. Ein anderer Tab oder ein geöffnetes Produkt holt die Preise sofort. Der
    /// gespeicherte Stand vom letzten Mal erscheint gleich. Ohne PLZ, im Demo-Modus und mit `--legacy-start` wie bisher.
    func loadAfterStart(hasPostalCode: Bool) async {
        guard products.isEmpty, !isLoading else { return }
        await restoreCachedSnapshot()
        if hasPostalCode, startPageLoader != nil {
            waitsForStart = true
            let begin = Date()
            while !needsAllPrices, !Task.isCancelled, Date().timeIntervalSince(begin) < 10 {
                if let settled = startPageSettledAt, Date().timeIntervalSince(settled) >= 3 { break }
                try? await Task.sleep(for: .milliseconds(250))
            }
            waitsForStart = false
        }
        guard !Task.isCancelled else { return }
        await reload()
    }

    /// Rückkehr in den Vordergrund (auch nach Erlaubnis-Dialogen): nur neu laden, wenn noch nichts oder nur
    /// Gespeichertes da ist oder die Daten älter als 30 Minuten sind. Ziehen zum Aktualisieren lädt immer.
    func refreshIfStale(now: Date = .now) async {
        guard !isLoading, !waitsForStart else { return }
        // Umkreis, der zuletzt nicht geladen werden konnte (z. B. offline), erneut versuchen.
        if let pendingLocation {
            await updateLocation(postalCode: pendingLocation.postalCode, radiusKM: pendingLocation.radiusKM)
        }
        guard products.isEmpty || origin == .cached
            || PriceRefreshPolicy.needsRefresh(loadedAt: loadedAt, now: now) else { return }
        await reload()
        await loadBasicSummaries()
        await loadStartPage()
    }

    /// Start ohne Netz: der zuletzt geladene Stand mit Datum, klar als gespeichert gekennzeichnet.
    /// Die Quelle ersetzt ihn, sobald sie antwortet.
    private func restoreCachedSnapshot() async {
        guard let snapshotCache else { return }
        let cached = await Task.detached(priority: .userInitiated) { snapshotCache.load() }.value
        guard let cached, products.isEmpty else { return }
        apply(cached)
    }

    private func apply(_ snapshot: PriceSnapshot) {
        loadedProducts = snapshot.products.sorted {
            let order = $0.name.localizedStandardCompare($1.name)
            return order == .orderedSame ? $0.id < $1.id : order == .orderedAscending
        }
        loadedAt = snapshot.loadedAt
        applyScope()
        origin = snapshot.origin
        isTruncated = snapshot.truncated
    }

    func loadCatalogCategories() async {
        if let articleService, let categories = try? await articleService.categories() {
            catalogCategories = categories.map(\.category)
            catalogCategoryPositions = Dictionary(
                categories.compactMap { entry in entry.position.map { (entry.category, $0) } },
                uniquingKeysWith: min
            )
        }
    }

    /// Ergänzender Abschnitt der Startseite: Fehler blenden ihn still aus, ohne Meldung.
    func loadBasicSummaries() async {
        guard let basicsService else { return }
        let summaries: [BasicSummary]
        do {
            summaries = try await basicsService.basicSummaries()
                .filter { $0.offerCount > 0 && $0.minComparablePrice != nil }
                .sorted { $0.position == $1.position ? $0.basicType < $1.basicType : $0.position < $1.position }
            try Task.checkCancellation()
        } catch {
            if !Task.isCancelled {
                basicSummaries = []
                basicProducts = [:]
                basicLowestOffers = [:]
            }
            return
        }
        // Gleich alle Angebote in einer Abfrage: Die Karten zeigen damit Preis, Marktzahl und Datum aus
        // denselben Angeboten wie das Produkt-Blatt. Ohne Angebote bleiben die Werte der Übersicht.
        var loaded: [String: GroceryProduct] = [:]
        var lowest: [String: UnpricedCatalog.LowestOffer] = [:]
        if let offers = try? await basicsService.basicOffers(types: summaries.map(\.basicType)) {
            let byType = Dictionary(grouping: offers, by: \.basicType)
            for summary in summaries {
                loaded[summary.basicType] = BasicProduct.product(summary: summary, offers: byType[summary.basicType] ?? [])
            }
            lowest = UnpricedCatalog.lowestOffers(offers)
        }
        guard !Task.isCancelled else { return }
        basicSummaries = summaries
        basicProducts = loaded
        basicLowestOffers = lowest
        await refreshSavedBasics()
    }

    /// Preis, Marktzahl und Datum einer Basics-Karte (nil: Karte entfällt, kein Angebot einer Standardkette).
    func basicCardFigures(_ summary: BasicSummary) -> BasicProduct.CardFigures? {
        BasicProduct.cardFigures(summary: summary, product: basicProducts[summary.basicType].map { scoped($0) })
    }

    /// Produkttyp („Basic“) als normales Produkt: je Standard-Supermarktkette das günstigste passende
    /// Angebot als Preis. Steht der Typ schon auf Liste oder Favoriten, gelten dort die neuen Preise.
    func loadBasicProduct(_ summary: BasicSummary) async throws -> GroceryProduct {
        if let loaded = basicProducts[summary.basicType] {
            updateSavedProduct(loaded)
            return scoped(loaded)
        }
        guard let basicsService else { throw URLError(.unsupportedURL) }
        let offers = try await basicsService.basicOffers(type: summary.basicType)
        try Task.checkCancellation()
        let product = BasicProduct.product(summary: summary, offers: offers)
        basicProducts[summary.basicType] = product
        updateSavedProduct(product)
        return scoped(product)
    }

    /// Basics auf Liste oder Favoriten mit den aktuellen Angeboten auffrischen; Fehler lassen den
    /// zuletzt gespeicherten Stand stehen.
    private func refreshSavedBasics() async {
        let saved = shoppingIDs.union(favoriteIDs)
        for summary in basicSummaries where saved.contains(summary.basicType) {
            guard !Task.isCancelled else { return }
            _ = try? await loadBasicProduct(summary)
        }
    }

    private func updateSavedProduct(_ product: GroceryProduct) {
        guard shoppingIDs.contains(product.id) || favoriteIDs.contains(product.id) else { return }
        savedProducts[product.id] = product
        if selectionError == nil { persistSelections() }
    }

    func reload() async {
        guard !isLoading else { return }
        isLoading = true
        errorMessage = nil
        defer { isLoading = false }
        do {
            let snapshot = try await environment.prices.loadCurrentPrices()
            try Task.checkCancellation()
            apply(snapshot)
            // Für den nächsten Start ohne Netz, außerhalb des Main Actors (bis zu einigen MB JSON).
            if let snapshotCache, snapshot.origin == .live {
                cacheWrite = Task.detached(priority: .utility) { _ = try? snapshotCache.save(snapshot) }
            }
            checkPriceAlarms()
            // Refresh saved selections with the last successfully loaded observations.
            if selectionError == nil && (!shoppingIDs.isEmpty || !favoriteIDs.isEmpty) {
                for product in selectedProducts(ids: shoppingIDs.union(favoriteIDs), scoped: false) {
                    savedProducts[product.id] = product
                }
                persistSelections()
            }
        } catch is CancellationError {
            return
        } catch {
            errorMessage = "Preise konnten gerade nicht geladen werden. Bitte versuche es erneut."
            // Ältere Daten bleiben sichtbar, gelten aber nicht mehr als frisch geladen.
            if origin == .live && !products.isEmpty { origin = .cached }
            checkPriceAlarms()
        }
    }

    func checkPriceAlarms() {
        // Angemeldet prüft der Server (docs/PREISALARME.md); die Gerätealarme ruhen dann, damit nichts doppelt meldet.
        priceAlarms.check(products: usesServerAlarms ? [] : products)
    }

    /// Angemeldet (mit Server): Preisalarme kommen aus dem Konto. Abgemeldet und im Demo-Modus: vom Gerät.
    var usesServerAlarms: Bool { priceAlerts.isAvailable && account.user != nil }

    /// Treffer eines Preisalarms für Karten, Zeilen und Produkt-Blatt: im Konto vom Server, sonst vom Gerät.
    func alarmMatch(for product: GroceryProduct) -> PriceObservation? {
        guard usesServerAlarms else { return priceAlarms.matches[product.id] }
        return priceAlerts.alert(forItemID: product.id).flatMap(Self.observation(forMatchOf:))
    }

    /// Server-Treffer als Beobachtung (Preis, Markt, Datum) für `PriceAlarmBadge`.
    static func observation(forMatchOf alert: PriceAlert) -> PriceObservation? {
        guard let price = alert.matchPrice, let observedAt = alert.matchObservedAt else { return nil }
        return PriceObservation(id: "alert-\(alert.id.uuidString.lowercased())", retailer: alert.matchRetailer ?? "",
                                storeLocation: "", price: price, observedAt: observedAt,
                                source: "", sourceDetail: "", confidence: 1)
    }

    /// Geladenes Produkt zu einem Preisalarm (Katalogartikel oder Basic), sonst nil.
    func product(forAlert alert: PriceAlert) -> GroceryProduct? {
        if let basic = basicProducts[alert.itemID] { return basic }
        return products.first { PriceAlertDraft.normalizedItemID($0.id) == alert.itemID }
            ?? savedProducts.values.first { PriceAlertDraft.normalizedItemID($0.id) == alert.itemID }
    }

    /// Nach An-/Abmelden, nach dem ersten Laden der Preise und beim Öffnen der App:
    /// 1. Alarme des Kontos laden (bzw. leeren), 2. Gerätealarme einmal je Konto hochladen,
    /// 3. neue Server-Treffer als lokale Mitteilung zeigen (wie bei Gerätealarmen).
    func syncPriceAlarms(accountChanged: Bool = false) async {
        if accountChanged {
            await priceAlerts.accountChanged(userID: account.user?.id)
        } else {
            await priceAlerts.load()
        }
        checkPriceAlarms()
        guard usesServerAlarms, priceAlerts.hasLoaded, let userID = account.user?.id else { return }
        await uploadLocalAlarms(userID: userID)
        priceAlarms.notifyServerMatches(priceAlerts.alerts)
    }

    /// Gerätealarm → Konto: `item_id` = Produkt-ID, Name mit Größe, `max_price` = Zielpreis.
    /// Einmal je Konto und Artikel (gemerkt in UserDefaults); Artikel, die noch nicht geladen sind,
    /// folgen beim nächsten Abgleich. Die Gerätealarme bleiben für die Zeit ohne Anmeldung erhalten.
    private func uploadLocalAlarms(userID: UUID) async {
        let key = "korblo.priceAlarms.uploaded.\(userID.uuidString.lowercased())"
        var uploaded = Set(defaults.stringArray(forKey: key) ?? [])
        var drafts: [PriceAlertDraft] = []
        var productIDs: [String: String] = [:]
        for alarm in priceAlarms.alarms.values.sorted(by: { $0.productID < $1.productID })
        where !uploaded.contains(alarm.productID) {
            if priceAlerts.alert(forItemID: alarm.productID) != nil {
                uploaded.insert(alarm.productID)
                continue
            }
            guard let product = products.first(where: { $0.id == alarm.productID }) ?? savedProducts[alarm.productID],
                  let draft = PriceAlertDraft(itemID: alarm.productID,
                                              itemName: PriceAlertDraft.itemName(name: product.name, packageSize: product.packageSize),
                                              maxPrice: alarm.targetPrice) else { continue }
            drafts.append(draft)
            productIDs[draft.itemID] = alarm.productID
        }
        for itemID in await priceAlerts.importLocal(drafts) {
            if let productID = productIDs[itemID] { uploaded.insert(productID) }
        }
        defaults.set(uploaded.sorted(), forKey: key)
    }

    func loadPriceHistory(for product: GroceryProduct) async throws -> ProductPriceHistory {
        // Basics haben keine Artikel-ID; ihr Verlauf sind die aktuellen Angebote je Kette.
        if BasicProduct.isBasic(product) {
            return ProductPriceHistory(observations: product.prices, truncated: false)
        }
        if let service = environment.prices as? SupabasePriceService {
            return try await service.loadPriceHistory(productID: product.id)
        }
        guard origin == .demo else { throw URLError(.unsupportedURL) }
        return ProductPriceHistory(observations: product.prices, truncated: false)
    }

    func toggleFavorite(_ product: GroceryProduct) {
        savedProducts[product.id] = unscoped(product)
        if favoriteIDs.contains(product.id) {
            favoriteIDs.remove(product.id)
        } else {
            favoriteIDs.insert(product.id)
        }
        persistSelections()
    }

    func toggleShopping(_ product: GroceryProduct) {
        guard canEditActiveBasket else { return }
        if shoppingIDs.contains(product.id) {
            removeFromShopping(product)
            return
        }
        savedProducts[product.id] = unscoped(product)
        shoppingIDs.insert(product.id)
        persistSelections()
        purchaseHistory.recordAdded(unscoped(product))
    }

    /// „Einkauf fertig“: Abgehakte Artikel zählen als gekauft, die Märkte des Plans als besucht (nur auf dem Gerät).
    func recordShoppingTrip(plan: ListPlan, checkedIDs: Set<String>) {
        let bought = plan.items.filter { checkedIDs.contains($0.id) }.map { unscoped($0.product) }
        purchaseHistory.recordTrip(bought: bought, chainIDs: plan.storeIDs)
    }

    /// „Oft gekauft“ auf Start: gezählte Artikel mit frischen Preisen, sonst ihr gemerkter Stand (mit Ortsfilter).
    var frequentProducts: [GroceryProduct] {
        let current = Dictionary(products.map { ($0.id, $0) }, uniquingKeysWith: { first, _ in first })
        let repeated = purchaseHistory.history.frequent(limit: PurchaseHistory.limit)
            .filter { $0.added >= 2 || $0.bought >= 2 }
        return repeated.prefix(HomeRows.limit * 2).map { entry in
            current[entry.product.id] ?? scoped(savedProducts[entry.product.id] ?? entry.product)
        }
    }

    /// Entfernen ohne Umschalten: Ein zweiter Aufruf (z. B. aus einem noch offenen Blatt) holt den
    /// Artikel nicht zurück auf die Liste.
    func removeFromShopping(_ product: GroceryProduct) {
        guard canEditActiveBasket, shoppingIDs.contains(product.id) else { return }
        shoppingIDs.remove(product.id)
        shoppingProgress.remove(product.id)
        persistSelections()
    }

    /// Inhalt eines geleerten Korbs für „Rückgängig“.
    struct ClearedBasket: Sendable {
        fileprivate let basketID: UUID
        fileprivate let products: [GroceryProduct]
        fileprivate let progress: ShoppingProgressStore.Removed
        var count: Int { products.count }
    }

    /// „Korb leeren“ ohne Rückfrage (Festlegung 13.12.2026); nil, wenn der Korb schon leer war.
    /// Favoriten und die Marktwahl bleiben.
    func clearShopping() -> ClearedBasket? {
        guard canEditActiveBasket, !shoppingIDs.isEmpty else { return nil }
        let products = selectedProducts(ids: shoppingIDs, scoped: false)
        let progress = shoppingProgress.removeAll(shoppingIDs)
        shoppingIDs = []
        persistSelections()
        return ClearedBasket(basketID: activeBasket.id, products: products, progress: progress)
    }

    /// „Rückgängig“ nach „Korb leeren“: Artikel, Mengen und Haken kommen zurück. Was inzwischen neu im Korb
    /// liegt, bleibt mit seiner Menge.
    func restoreShopping(_ cleared: ClearedBasket) {
        guard canEditActiveBasket, cleared.basketID == activeBasket.id else { return }
        let restored = Set(cleared.products.map(\.id)).subtracting(shoppingIDs)
        guard !restored.isEmpty else { return }
        for product in cleared.products where restored.contains(product.id) {
            savedProducts[product.id] = product
        }
        shoppingIDs.formUnion(restored)
        shoppingProgress.restore(cleared.progress, only: restored)
        persistSelections()
    }

    /// Menge nur für Artikel auf der Liste; entfernte Artikel behalten keine Menge.
    func setShoppingQuantity(_ quantity: Int, for id: String) {
        guard canEditActiveBasket, shoppingIDs.contains(id) else { return }
        shoppingProgress.setQuantity(quantity, for: id)
    }
}

extension PriceListModel {
    /// Fängt Änderungen anderer Geräte auch ab, wenn die App im Vordergrund bleibt.
    func observeBasketAccount() async {
        basketSyncMessage = nil
        guard account.user != nil, environment.baskets != nil else {
            if account.user == nil { groups.reset() }
            return
        }
        while !Task.isCancelled {
            await syncBaskets()
            do { try await Task.sleep(for: .seconds(20)) }
            catch { return }
        }
    }

    func syncBaskets() async {
        guard !syncingBaskets, let user = account.user, let service = environment.baskets else { return }
        syncingBaskets = true
        defer { syncingBaskets = false }
        do {
            let personal = try await service.personalHousehold(email: user.email)
            guard account.user?.id == user.id else { return }
            let lists = try await service.lists()
            // Mit Gruppen-Dienst kommen Gruppen, Mitglieder und Grenzen in einem Zug (Namen für „Gemeinsam mit …“).
            let limits: [UUID: UUID]
            if groups.isAvailable {
                try await groups.refresh()
                limits = groups.overview.restrictedLiveLists
            } else {
                limits = try await service.limitedGroups()
            }
            try verifyBasketSession(user.id)
            let deleted = Set(savedBaskets.pendingDeletes.filter { $0.owner == user.id }.map(\.listID))
            let visible = lists.filter { !deleted.contains($0.id) }
            var available = visible.filter { $0.householdID == personal }
            let linked = Set(savedBaskets.baskets.compactMap { basket in
                basket.link?.owner == user.id ? basket.link?.listID : nil
            })
            available.removeAll { linked.contains($0.id) }
            let local = savedBaskets.baskets.filter { $0.link == nil }
            var ignoredSeeds: Set<UUID> = []
            for snapshot in local {
                try verifyBasketSession(user.id)
                guard let basket = savedBaskets.baskets.first(where: { $0.id == snapshot.id }),
                      basket.link == nil else { continue }
                if basket.isSeed && visible.contains(where: { $0.householdID == personal }) {
                    ignoredSeeds.insert(basket.id)
                    continue
                }
                let match = available.first { $0.name.caseInsensitiveCompare(basket.name) == .orderedSame }
                available.removeAll { $0.id == match?.id }
                var bound = basket
                bound.link = BasketLink(owner: user.id, listID: match?.id ?? UUID(), householdID: personal)
                updateBasket(bound)
            }
            let byID = Dictionary(uniqueKeysWithValues: visible.map { ($0.id, $0) })
            for basket in savedBaskets.baskets where basket.link?.owner == user.id {
                guard let link = basket.link else { continue }
                try verifyBasketSession(user.id)
                if let remote = byID[link.listID] {
                    let allowed = limits[remote.householdID]
                    try await reconcileBasket(basket.id, remote: remote, userID: user.id, personal: personal,
                                              readOnly: allowed != nil && allowed != remote.id, service: service)
                } else if link.baseName == nil && link.personal {
                    try await service.create(link.listID, household: personal, name: basket.name)
                    let remote = AccountBasket(id: link.listID, householdID: personal, name: basket.name)
                    try await reconcileBasket(basket.id, remote: remote, userID: user.id, personal: personal,
                                              readOnly: false, service: service)
                } else if let current = savedBaskets.baskets.first(where: { $0.id == basket.id }) {
                    if link.personal, current.syncLines == link.baseItems, current.name == link.baseName {
                        ignoredSeeds.insert(basket.id)
                    } else {
                        var copy = current
                        if link.personal {
                            // Eine lokal bearbeitete Liste mit gelöschtem Server-Gegenstück neu anlegen.
                            copy.link = BasketLink(owner: user.id, listID: UUID(), householdID: personal)
                        } else {
                            // Ohne Gruppenzugriff bleibt der Inhalt als bearbeitbare Kopie auf dem Gerät.
                            copy.link?.readOnly = false
                            copy.link?.detached = true
                        }
                        updateBasket(copy)
                    }
                }
            }
            let represented = Set(savedBaskets.baskets.compactMap { basket in
                basket.link?.owner == user.id ? basket.link?.listID : nil
            })
            for remote in visible where !represented.contains(remote.id) {
                try verifyBasketSession(user.id)
                guard !savedBaskets.pendingDeletes.contains(where: { $0.owner == user.id && $0.listID == remote.id }) else {
                    continue
                }
                var basket = SavedBasket(name: SavedBasket.displayName(remote.name))
                basket.link = BasketLink(owner: user.id, listID: remote.id, householdID: remote.householdID,
                                         personal: remote.householdID == personal)
                savedBaskets.baskets.append(basket)
                let allowed = limits[remote.householdID]
                try await reconcileBasket(basket.id, remote: remote, userID: user.id, personal: personal,
                                          readOnly: allowed != nil && allowed != remote.id, service: service)
            }
            try verifyBasketSession(user.id)
            discardUnchangedBaskets(ignoredSeeds)
            for link in savedBaskets.pendingDeletes where link.owner == user.id {
                try verifyBasketSession(user.id)
                try await service.delete(link.listID, household: personal)
                try verifyBasketSession(user.id)
                savedBaskets.pendingDeletes.removeAll { $0.listID == link.listID }
                persistBaskets()
            }
            basketSyncMessage = nil
        } catch {
            if account.user?.id == user.id, !Task.isCancelled {
                basketSyncMessage = "Kontoabgleich gerade nicht verfügbar. Änderungen bleiben auf diesem Gerät."
            }
        }
    }

    func verifyBasketSession(_ userID: UUID) throws {
        try Task.checkCancellation()
        guard account.user?.id == userID else { throw CancellationError() }
    }

    private func discardUnchangedBaskets(_ ids: Set<UUID>) {
        let remaining = savedBaskets.baskets.filter { basket in
            guard ids.contains(basket.id) else { return true }
            if basket.isSeed { return !basket.products.isEmpty }
            guard let link = basket.link else { return true }
            return basket.syncLines != link.baseItems || basket.name != link.baseName
        }
        guard !remaining.isEmpty, remaining.count != savedBaskets.baskets.count else { return }
        savedBaskets.baskets = remaining
        if !remaining.contains(where: { $0.id == savedBaskets.activeID }) {
            savedBaskets.activeID = remaining[0].id
            applyActiveBasket()
        }
        persistBaskets()
    }

    private func reconcileBasket(_ id: UUID, remote: AccountBasket, userID: UUID, personal: UUID,
                                 readOnly: Bool, service: any BasketSyncing) async throws {
        let server = try await service.items(remote.id)
        let serverItems = server.lines
        try verifyBasketSession(userID)
        guard let before = savedBaskets.baskets.first(where: { $0.id == id }), var link = before.link else { return }
        let local = before.syncLines
        let merged = readOnly ? serverItems : (
            link.baseName == nil
                ? BasketLine.join(local: local, remote: serverItems)
                : BasketLine.merge(base: link.baseItems, local: local, remote: serverItems)
        )
        let retainsLocalName = remote.householdID == personal && before.name != link.baseName
            && (link.baseName != nil || !local.isEmpty)
        let name = retainsLocalName ? before.name : SavedBasket.displayName(remote.name)
        if name != remote.name, remote.householdID == personal {
            try await service.rename(remote.id, name: name)
        }
        try verifyBasketSession(userID)
        if !readOnly { try await service.push(remote.id, from: serverItems, to: merged) }

        let known = Dictionary((before.products + loadedProducts + Array(basicProducts.values)).map {
            (SavedBasket.localProductID($0.id), $0)
        }, uniquingKeysWith: { first, _ in first })
        let placeholder = "Artikel aus deinem Konto"
        let summariesByType = Dictionary(basicSummaries.map { ($0.basicType, $0) }, uniquingKeysWith: { first, _ in first })
        let missingTypes = merged.keys.filter { key in
            guard BasicProduct.isKnownType(key), summariesByType[key] == nil else { return false }
            let existing = known[SavedBasket.localProductID(key)]
            return existing == nil || existing?.name == placeholder
        }
        let metadata: [BasicTypeMetadata]
        if let basicsService, !missingTypes.isEmpty {
            metadata = (try? await basicsService.basicTypeMetadata(types: missingTypes)) ?? []
        } else {
            metadata = []
        }
        let metadataByType = Dictionary(metadata.map { ($0.id, $0) }, uniquingKeysWith: { first, _ in first })
        var resolved = known
        for key in merged.keys {
            let productID = SavedBasket.localProductID(key)
            if let product = known[productID], product.name != placeholder { continue }
            try verifyBasketSession(userID)
            if let articleID = UUID(uuidString: key), let articleService,
               let entry = try? await articleService.entry(articleID: articleID) {
                resolved[productID] = (try? await articleService.loadProduct(for: entry)) ?? entry.product()
            } else if let summary = summariesByType[key] {
                resolved[productID] = try? await loadBasicProduct(summary)
            } else if let type = metadataByType[key] {
                resolved[productID] = BasicProduct.product(basicType: type.id, basicName: type.name,
                                                           referenceAmount: type.referenceAmount,
                                                           referenceUnit: type.referenceUnit, offers: [])
            }
        }
        try verifyBasketSession(userID)
        guard var current = savedBaskets.baskets.first(where: { $0.id == id }), current.link?.listID == remote.id else { return }
        let reconciled = BasketLine.merge(base: local, local: current.syncLines, remote: merged)
        let remoteProductIDs = Set((Set(local.keys).union(reconciled.keys)).map(SavedBasket.localProductID))
        var products = current.products.filter { !remoteProductIDs.contains(SavedBasket.localProductID($0.id)) }
        for (key, line) in reconciled {
            let productID = SavedBasket.localProductID(key)
            let product = current.products.first { $0.id == productID && $0.name != placeholder }
                ?? resolved[productID]
                ?? GroceryProduct(id: productID, name: placeholder, category: "Sonstiges",
                                  packageSize: "", symbolName: "basket", prices: [])
            products.append(product)
            current.progress.quantities[product.id] = line.quantity
            if line.checked { current.progress.checkedIDs.insert(product.id) }
            else { current.progress.checkedIDs.remove(product.id) }
        }
        let productIDs = Set(products.map(\.id))
        current.progress.quantities = current.progress.quantities.filter { productIDs.contains($0.key) }
        current.progress.checkedIDs.formIntersection(productIDs)
        current.products = products.sorted { $0.id < $1.id }
        if current.name == before.name { current.name = name }
        link.householdID = remote.householdID
        link.personal = remote.householdID == personal
        link.readOnly = readOnly
        link.detached = nil
        link.baseName = link.personal ? name : SavedBasket.displayName(remote.name)
        link.baseItems = merged
        // Urheber nur bei gemeinsamen Körben („von Anna“); eigene Körbe brauchen sie nicht.
        let authors = Dictionary(server.authors.map { (SavedBasket.localProductID($0.key), $0.value) },
                                 uniquingKeysWith: { first, _ in first })
        link.authors = link.personal || authors.isEmpty ? nil : authors
        current.link = link
        updateBasket(current)
    }

    func updateBasket(_ basket: SavedBasket) {
        guard let index = savedBaskets.baskets.firstIndex(where: { $0.id == basket.id }),
              savedBaskets.baskets[index] != basket else { return }
        savedBaskets.baskets[index] = basket
        if savedBaskets.activeID == basket.id { applyActiveBasket() }
        persistBaskets()
    }
}
