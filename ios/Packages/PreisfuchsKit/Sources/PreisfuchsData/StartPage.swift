import Foundation
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif
import PreisfuchsDomain

// Startseite in einer Abfrage: RPC `public.start_page` (docs/START_RPC.md, live seit 14.12.2026, wie
// web/src/startPage.ts). Ein Aufruf liefert Ketten in der Nähe und alle Reihen von Start, nur Artikel mit Preis
// und Bild. Scheitert er auch nach zwei neuen Versuchen, rechnet die App die Reihen wie bisher aus allen Preisen.

/// Was die RPC bekommt und zugleich Schlüssel des Zwischenspeichers: nur die Mitte der gewählten PLZ, auf zwei
/// Nachkommastellen (etwa 1 km) gerundet, nie die Position des Geräts; dazu Umkreis, „Meine Märkte“ und der
/// App-Schalter.
public struct StartPageQuery: Hashable, Sendable {
    public let latitude: Double
    public let longitude: Double
    /// 1 bis 50 km, wie die RPC es annimmt.
    public let radiusKM: Int
    /// „Meine Märkte“ als `chain_id` wie in data/chains.json (Aldi Süd ist `aldi`), sortiert; nil = alle.
    public let chains: [String]?
    /// App-Preise mitzählen; die iPhone-App zählt sie auf Start nie (`comparisonPrices`).
    public let includeApp: Bool

    public init(center: GeoPoint, radiusKM: Double, chains: Set<String>?, includeApp: Bool = false) {
        latitude = Self.rounded(center.latitude)
        longitude = Self.rounded(center.longitude)
        self.radiusKM = min(50, max(1, Int(radiusKM.rounded())))
        self.chains = chains.flatMap { $0.isEmpty ? nil : $0.sorted() }
        self.includeApp = includeApp
    }

    /// Zwei Nachkommastellen (48.7758 → 48.78).
    static func rounded(_ value: Double) -> Double {
        (value * 100).rounded() / 100
    }
}

/// Antwort von `start_page`. Fehlende Reihen sind leer; einzelne Einträge, die sich nicht lesen lassen, fallen weg.
public struct StartPage: Decodable, Equatable, Sendable {
    public let chains: [StartChain]
    public let offers: [StartArticle]
    /// Nur gefüllt, wenn es keine Angebote gibt („Gerade beobachtet“).
    public let observed: [StartArticle]
    public let basics: [StartBasic]
    public let reduced: [StartArticle]
    public let categories: [StartCategory]

    public init(chains: [StartChain] = [], offers: [StartArticle] = [], observed: [StartArticle] = [],
                basics: [StartBasic] = [], reduced: [StartArticle] = [], categories: [StartCategory] = []) {
        self.chains = chains
        self.offers = offers
        self.observed = observed
        self.basics = basics
        self.reduced = reduced
        self.categories = categories
    }

    private enum Keys: String, CodingKey { case chains, rows }
    private enum RowKeys: String, CodingKey { case offers, observed, basics, reduced, categories }

    public init(from decoder: Decoder) throws {
        let values = try decoder.container(keyedBy: Keys.self)
        chains = Self.list(values, .chains)
        let rows: KeyedDecodingContainer<RowKeys>? = try? values.nestedContainer(keyedBy: RowKeys.self, forKey: .rows)
        offers = rows.map { Self.list($0, .offers) } ?? []
        observed = rows.map { Self.list($0, .observed) } ?? []
        basics = rows.map { Self.list($0, .basics) } ?? []
        reduced = rows.map { Self.list($0, .reduced) } ?? []
        categories = rows.map { Self.list($0, .categories) } ?? []
    }

    private static func list<Item: Decodable, Key: CodingKey>(_ values: KeyedDecodingContainer<Key>, _ key: Key) -> [Item] {
        let items = (try? values.decodeIfPresent([Lenient<Item>].self, forKey: key)) ?? nil
        return items?.compactMap(\.value) ?? []
    }

    /// Ketten in der Nähe für „Märkte in deiner Nähe“: nur Standardketten (Rossmann, Budni, dm zeigt Start nicht),
    /// die nächste zuerst.
    public var nearbyStandardChains: [String] {
        chains.filter { Chains.chain(id: $0.chainId)?.isStandard == true }
            .sorted { $0.nearestKm == $1.nearestKm ? $0.chainId < $1.chainId : $0.nearestKm < $1.nearestKm }
            .map(\.chainId)
    }

    /// Produktreihen in der Reihenfolge der Seite (Angebote, Gerade beobachtet, Stark reduziert, Kategorien). Ein
    /// Artikel steht nur in der ersten Reihe, in der er vorkommt, und nur mit Bild und Preis; die RPC sorgt schon
    /// dafür, das hier sichert es ab. Leere Kategorie-Reihen fallen weg.
    public var productRows: StartProductRows {
        var seen = Set<String>()
        func products(_ items: [StartArticle]) -> [GroceryProduct] {
            items.compactMap { item in
                guard let product = item.product(), seen.insert(product.id).inserted else { return nil }
                return product
            }
        }
        let offerRow = products(self.offers)
        let observedRow = products(self.observed)
        let reducedRow = products(self.reduced)
        let categoryRows = self.categories.compactMap { row -> StartProductRows.Category? in
            let items = products(row.items)
            return items.isEmpty ? nil : StartProductRows.Category(category: row.category, title: row.title, products: items)
        }
        return StartProductRows(offers: offerRow, observed: observedRow, reduced: reducedRow, categories: categoryRows)
    }
}

public struct StartProductRows: Equatable, Sendable {
    public let offers: [GroceryProduct]
    public let observed: [GroceryProduct]
    public let reduced: [GroceryProduct]
    public let categories: [Category]

    public struct Category: Equatable, Sendable {
        public let category: String
        public let title: String
        public let products: [GroceryProduct]
    }
}

/// Kette mit Filiale im Umkreis (`chain_id` wie data/chains.json, beide Netto sind `netto`).
public struct StartChain: Decodable, Equatable, Sendable {
    public let chainId: String
    public let chainName: String
    public let nearestKm: Double
    public let stores: Int

    private enum CodingKeys: String, CodingKey { case chainId, chainName, nearestKm, stores }

    public init(chainId: String, chainName: String, nearestKm: Double, stores: Int) {
        self.chainId = chainId
        self.chainName = chainName
        self.nearestKm = nearestKm
        self.stores = stores
    }

    public init(from decoder: Decoder) throws {
        let values = try decoder.container(keyedBy: CodingKeys.self)
        chainId = try values.decode(String.self, forKey: .chainId)
        chainName = (try? values.decodeIfPresent(String.self, forKey: .chainName)) ?? nil ?? chainId
        nearestKm = try values.decode(Double.self, forKey: .nearestKm)
        stores = (try? values.decodeIfPresent(Int.self, forKey: .stores)) ?? nil ?? 0
    }
}

/// Kategorie-Reihe („Obst & Gemüse“, „Molkerei“ …).
public struct StartCategory: Decodable, Equatable, Sendable {
    public let category: String
    public let title: String
    public let items: [StartArticle]

    private enum CodingKeys: String, CodingKey { case category, title, items }

    public init(category: String, title: String, items: [StartArticle]) {
        self.category = category
        self.title = title
        self.items = items
    }

    public init(from decoder: Decoder) throws {
        let values = try decoder.container(keyedBy: CodingKeys.self)
        category = try values.decode(String.self, forKey: .category)
        title = (try? values.decodeIfPresent(String.self, forKey: .title)) ?? nil ?? category
        let items = (try? values.decodeIfPresent([Lenient<StartArticle>].self, forKey: .items)) ?? nil
        self.items = items?.compactMap(\.value) ?? []
    }
}

/// Ein Artikel einer Reihe mit genau einem Preis: dem günstigsten passenden in der Nähe.
public struct StartArticle: Decodable, Equatable, Sendable {
    public let articleId: UUID?
    public let productId: String
    public let name: String
    public let brandName: String?
    public let packageLabel: String?
    public let category: String
    public let imageThumbUrl: URL?
    public let imageUrl: URL?
    /// `packshot`, `ai_packshot` oder `produce` (lose Ware, Bild füllt die Fläche).
    public let imageKind: String?
    public let price: Decimal
    public let regularPrice: Decimal?
    public let offerType: String?
    public let requiresApp: Bool
    public let appName: String?
    public let unitPrice: Decimal?
    public let unit: String?
    public let validUntil: LocalDate?
    public let observedAt: Date
    public let chainId: String?
    public let chainName: String?

    private enum CodingKeys: String, CodingKey {
        case articleId, productId, name, brandName, packageLabel, category, imageThumbUrl, imageUrl, imageKind
        case price, regularPrice, offerType, requiresApp, appName, unitPrice, unit, validUntil, observedAt
        case chainId, chainName
    }

    public init(from decoder: Decoder) throws {
        let values = try decoder.container(keyedBy: CodingKeys.self)
        articleId = try? values.decodeIfPresent(UUID.self, forKey: .articleId)
        productId = try values.decode(String.self, forKey: .productId)
        name = try values.decode(String.self, forKey: .name)
        brandName = StartText.nonEmpty(try? values.decodeIfPresent(String.self, forKey: .brandName))
        packageLabel = StartText.nonEmpty(try? values.decodeIfPresent(String.self, forKey: .packageLabel))
        category = (try? values.decodeIfPresent(String.self, forKey: .category)) ?? nil ?? "Lebensmittel"
        imageThumbUrl = StartText.httpsURL(try? values.decodeIfPresent(String.self, forKey: .imageThumbUrl))
        imageUrl = StartText.httpsURL(try? values.decodeIfPresent(String.self, forKey: .imageUrl))
        imageKind = try? values.decodeIfPresent(String.self, forKey: .imageKind)
        price = try values.decode(FlexibleNumber.self, forKey: .price).value
        regularPrice = try? values.decodeIfPresent(FlexibleNumber.self, forKey: .regularPrice)?.value
        offerType = try? values.decodeIfPresent(String.self, forKey: .offerType)
        requiresApp = ((try? values.decodeIfPresent(Bool.self, forKey: .requiresApp)) ?? nil) ?? false
        appName = StartText.nonEmpty(try? values.decodeIfPresent(String.self, forKey: .appName))
        unitPrice = try? values.decodeIfPresent(FlexibleNumber.self, forKey: .unitPrice)?.value
        unit = StartText.nonEmpty(try? values.decodeIfPresent(String.self, forKey: .unit))
        validUntil = try? values.decodeIfPresent(LocalDate.self, forKey: .validUntil)
        observedAt = try values.decode(Date.self, forKey: .observedAt)
        chainId = StartText.nonEmpty(try? values.decodeIfPresent(String.self, forKey: .chainId))
        chainName = StartText.nonEmpty(try? values.decodeIfPresent(String.self, forKey: .chainName))
    }

    /// Kennung wie bei den geladenen Preisen (`PriceProductMapper`: Katalogartikel), damit Korb, Favoriten und
    /// das Produktblatt dasselbe Produkt finden.
    public var id: String { articleId?.uuidString ?? productId }

    /// Karte für Start: Produkt mit genau diesem Preis; nil ohne Bild oder ohne Preis (Start zeigt nur Karten mit
    /// Bild). Öffnet man die Karte, zeigt das Produktblatt die geladene Fassung mit allen Preisen, sobald da.
    public func product() -> GroceryProduct? {
        guard let image = imageThumbUrl ?? imageUrl, price > 0 else { return nil }
        let retailer = chainName ?? chainId.flatMap { Chains.chain(id: $0)?.name } ?? ""
        let shownRegular: Decimal? = regularPrice.flatMap { $0 > price ? $0 : nil }
        let observation = PriceObservation(
            id: "start:\(id)",
            retailer: retailer,
            storeLocation: "",
            price: price,
            unitPrice: unitPrice,
            unit: unit,
            observedAt: observedAt,
            source: "",
            sourceDetail: "",
            confidence: 1,
            offerType: offerType == "sale" || offerType == "app_discount" ? offerType : "regular",
            requiresApp: requiresApp,
            appName: appName,
            regularPrice: shownRegular,
            validUntil: validUntil
        )
        return GroceryProduct(
            id: id,
            name: name,
            category: category,
            packageSize: packageLabel ?? "",
            symbolName: PriceProductMapper.symbolName(for: category),
            prices: [observation],
            imageURL: image,
            brandName: brandName
        )
    }
}

/// Basics-Karte („Günstig in deiner Nähe“): günstigstes Angebot in der Nähe, umgerechnet auf die Bezugsmenge.
public struct StartBasic: Decodable, Equatable, Sendable {
    public let basicType: String
    public let basicName: String
    public let referenceAmount: Decimal
    public let referenceUnit: String
    public let thumbUrl: URL?
    public let imageUrl: URL?
    public let imageKind: String?
    public let comparablePrice: Decimal
    public let price: Decimal
    public let packageLabel: String?
    /// Die Packung weicht von der Bezugsmenge ab: „umgerechnet auf 400 g“.
    public let converted: Bool
    public let observedAt: Date
    public let chainId: String?
    public let chainName: String?
    /// Ketten mit Preis in der Nähe („6 Märkte“).
    public let chainCount: Int
    public let position: Int

    private enum CodingKeys: String, CodingKey {
        case basicType, basicName, referenceAmount, referenceUnit, thumbUrl, imageUrl, imageKind
        case comparablePrice, price, packageLabel, converted, observedAt, chainId, chainName, chainCount, position
    }

    public init(from decoder: Decoder) throws {
        let values = try decoder.container(keyedBy: CodingKeys.self)
        basicType = try values.decode(String.self, forKey: .basicType)
        basicName = try values.decode(String.self, forKey: .basicName)
        referenceAmount = try values.decode(FlexibleNumber.self, forKey: .referenceAmount).value
        referenceUnit = try values.decode(String.self, forKey: .referenceUnit)
        thumbUrl = StartText.httpsURL(try? values.decodeIfPresent(String.self, forKey: .thumbUrl))
        imageUrl = StartText.httpsURL(try? values.decodeIfPresent(String.self, forKey: .imageUrl))
        imageKind = try? values.decodeIfPresent(String.self, forKey: .imageKind)
        comparablePrice = try values.decode(FlexibleNumber.self, forKey: .comparablePrice).value
        price = try values.decode(FlexibleNumber.self, forKey: .price).value
        packageLabel = StartText.nonEmpty(try? values.decodeIfPresent(String.self, forKey: .packageLabel))
        converted = ((try? values.decodeIfPresent(Bool.self, forKey: .converted)) ?? nil) ?? false
        observedAt = try values.decode(Date.self, forKey: .observedAt)
        chainId = StartText.nonEmpty(try? values.decodeIfPresent(String.self, forKey: .chainId))
        chainName = StartText.nonEmpty(try? values.decodeIfPresent(String.self, forKey: .chainName))
        chainCount = ((try? values.decodeIfPresent(Int.self, forKey: .chainCount)) ?? nil) ?? 1
        position = ((try? values.decodeIfPresent(Int.self, forKey: .position)) ?? nil) ?? 0
    }

    /// Bild der Karte (Vorschau, sonst groß); ohne Bild zeigt Start die Karte nicht.
    public var imageURL: URL? { thumbUrl ?? imageUrl }

    /// Typ wie aus `public_basic_summary`, damit ein Tipp das Basic wie bisher lädt (`loadBasicProduct`).
    public var summary: BasicSummary {
        BasicSummary(basicType: basicType, basicName: basicName, position: position,
                     referenceAmount: referenceAmount, referenceUnit: referenceUnit,
                     offerCount: chainCount, retailerCount: chainCount,
                     minComparablePrice: comparablePrice, newestObservedAt: observedAt)
    }

    /// Preis, Marktzahl und Datum der Karte: der umgerechnete Preis mit dem Datum genau dieses Angebots.
    public var figures: BasicProduct.CardFigures {
        BasicProduct.CardFigures(price: comparablePrice, marketCount: chainCount, observedAt: observedAt,
                                 isConverted: converted)
    }
}

/// Lädt die Startseite: je Anfrage bis zu 10 Minuten aus dem Zwischenspeicher, sonst über die RPC mit bis zu zwei
/// neuen Versuchen (nach 0,8 s und 1,6 s). Scheitert auch der dritte, wirft `load`, und die App zeigt die Reihen
/// aus den alten Abfragen (Rückfall).
public actor StartPageLoader {
    public typealias Fetch = @Sendable (StartPageQuery) async throws -> StartPage

    private let fetch: Fetch
    private let lifetime: TimeInterval
    private let retryDelay: Duration
    private let now: @Sendable () -> Date
    private var cache: [StartPageQuery: (page: StartPage, loadedAt: Date)] = [:]

    public init(lifetime: TimeInterval = 600, retryDelay: Duration = .milliseconds(800),
                now: @escaping @Sendable () -> Date = { Date() }, fetch: @escaping Fetch) {
        self.fetch = fetch
        self.lifetime = lifetime
        self.retryDelay = retryDelay
        self.now = now
    }

    /// `force`: am Zwischenspeicher vorbei (Ziehen zum Aktualisieren).
    public func load(_ query: StartPageQuery, force: Bool = false) async throws -> StartPage {
        if !force, let entry = cache[query], now().timeIntervalSince(entry.loadedAt) < lifetime {
            return entry.page
        }
        var attempt = 0
        while true {
            do {
                let page = try await fetch(query)
                let loadedAt = now()
                cache = cache.filter { loadedAt.timeIntervalSince($0.value.loadedAt) < lifetime }
                cache[query] = (page, loadedAt)
                return page
            } catch {
                if error is CancellationError || Task.isCancelled { throw error }
                attempt += 1
                guard attempt <= 2 else { throw error }
                try await Task.sleep(for: retryDelay * attempt)
            }
        }
    }
}

public protocol StartPageServicing: Sendable {
    func startPage(_ query: StartPageQuery) async throws -> StartPage
}

extension ArticleSearchService: StartPageServicing {
    /// Ein Aufruf von `start_page`, ohne eigene neue Versuche: die macht `StartPageLoader` (auch bei 57014).
    public func startPage(_ query: StartPageQuery) async throws -> StartPage {
        try Task.checkCancellation()
        var request = request(path: "rest/v1/rpc/start_page")
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try JSONEncoder().encode(StartPageBody(query))
        let data = try await perform(request, retryingTimeouts: false)
        try Task.checkCancellation()
        return try PriceDecoding.makeDecoder().decode(StartPage.self, from: data)
    }
}

/// Parameter der RPC; `p_chains` fehlt bei „alle Märkte“ (Vorgabe null).
struct StartPageBody: Encodable {
    let lat: Double
    let lon: Double
    let radiusKM: Int
    let chains: [String]?
    let includeApp: Bool
    let limit: Int

    init(_ query: StartPageQuery, limit: Int = 16) {
        lat = query.latitude
        lon = query.longitude
        radiusKM = query.radiusKM
        chains = query.chains
        includeApp = query.includeApp
        self.limit = limit
    }

    private enum CodingKeys: String, CodingKey {
        case lat = "p_lat", lon = "p_lon", radiusKM = "p_radius_km", chains = "p_chains"
        case includeApp = "p_include_app", limit = "p_limit"
    }
}

/// Liest ein Element einer Liste; was sich nicht lesen lässt, wird nil statt die ganze Antwort zu verwerfen.
private struct Lenient<Value: Decodable>: Decodable {
    let value: Value?

    init(from decoder: Decoder) throws {
        value = try? Value(from: decoder)
    }
}

private enum StartText {
    static func nonEmpty(_ value: String??) -> String? {
        guard let value = value ?? nil else { return nil }
        let trimmed = value.trimmingCharacters(in: .whitespacesAndNewlines)
        return trimmed.isEmpty ? nil : trimmed
    }

    static func httpsURL(_ value: String??) -> URL? {
        guard let text = nonEmpty(value), let url = URL(string: text), url.scheme?.lowercased() == "https",
              let host = url.host, !host.isEmpty else { return nil }
        return url
    }
}
