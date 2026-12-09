import Foundation

/// Sortierung der Suche, gleiche Namen und Regeln wie im Web (`web/src/productSort.ts`) und in der
/// Android-App (`mobile/src/lib/search-filters.ts`); Beschreibung in docs/SUCHE.md. Maßgeblich ist der
/// gezeigte (günstigste) Preis; Artikel ohne Preis stehen hinten.
public enum CatalogSort: String, CaseIterable, Sendable {
    /// Reihenfolge der Suche bleibt.
    case recommended = "Empfohlen"
    /// Günstigster Packungspreis zuerst.
    case price = "Preis"
    /// Preis je kg, l oder Stück, nur innerhalb derselben Einheit; die größte Gruppe zuerst.
    case unitPrice = "Grundpreis"
    /// Größter Abstand zum Streichpreis zuerst, Preise ohne Rabatt danach.
    case discount = "Rabatt"
    /// Zuletzt beobachtete Preise zuerst.
    case newest = "Neueste"
    /// Nächste Filiale des Markts mit dem gezeigten Preis zuerst; nur mit Standort und geladenen Filialen.
    case distance = "Entfernung"

    /// Angebotene Sortierungen in dieser Reihenfolge; „Entfernung“ nur mit Filialen im Umkreis.
    public static func options(hasStores: Bool) -> [CatalogSort] {
        hasStores ? allCases : allCases.filter { $0 != .distance }
    }
}

public struct CatalogFilters: Equatable, Sendable {
    /// „Höchstens 14 Tage alt“: so viele Kalendertage (deutsche Zeit) vor heute zählen noch.
    public static let recentMaxAgeDays = 14

    public var retailers: Set<String> = []
    public var sort: CatalogSort = .recommended
    /// „Bio“: Bio-Siegel aus den Produktdaten (`en:organic`) oder das ganze Wort „Bio“ in Name oder Marke.
    public var organicOnly = false
    /// „Eigenmarke“: nur Markenart `private_label`.
    public var privateLabelOnly = false
    /// „Nur Angebote“: Aktionspreis laut Quelle oder Streichpreis.
    public var offersOnly = false
    /// „Höchstens 14 Tage alt“: Ältere Beobachtungen fallen weg, bevor der gezeigte Preis bestimmt wird.
    public var recentOnly = false
    /// „Nur Basics“: Die Suche zeigt Produkttypen (alle Marken, günstigster Preis je Menge) statt
    /// einzelner Artikel. `apply(to:)` filtert danach nicht; das übernimmt die Suchansicht.
    public var basicsOnly = false

    public init() {}

    /// „Bio“ als ganzes Wort (Wort = Folge von Buchstaben): „Bio-Milch“ ja, „Biotin“ und „Biomilch“ nein.
    public static func hasBioWord(_ text: String) -> Bool {
        text.lowercased().split { !$0.isLetter }.contains("bio")
    }

    /// „Bio“: Bio-Siegel aus den Produktdaten (`labels_tags` enthält `en:organic`) oder „Bio“ als ganzes Wort
    /// in Name oder Marke.
    public static func isOrganic(_ product: GroceryProduct) -> Bool {
        product.labels?.contains("en:organic") == true || hasBioWord("\(product.name) \(product.brandName ?? "")")
    }

    /// Beginn des ältesten Kalendertags (deutsche Zeit), der bei „Höchstens 14 Tage alt“ noch zählt:
    /// am 09.12. der 25.11., 0:00 Uhr. Eine Beobachtung zählt, wenn sie nicht vor diesem Zeitpunkt liegt.
    public static func recentCutoff(now: Date, maxAgeDays: Int = CatalogFilters.recentMaxAgeDays,
                                    calendar: Calendar = .preisfuchs) -> Date {
        let today = calendar.startOfDay(for: now)
        return calendar.date(byAdding: .day, value: -maxAgeDays, to: today) ?? today
    }

    /// Von der Quelle als Aktion oder App-Preis markiert oder mit Streichpreis (regulärer Preis über dem Preis).
    public static func isOffer(_ observation: PriceObservation) -> Bool {
        if let type = observation.offerType, type != "regular" { return true }
        return OfferSort.discountPercent(observation) != nil
    }

    /// Filter und Sortierung der Suche. `stores`: Filialen im Umkreis (nil ohne Standort); gesetzt, zählen nur
    /// Preise von Märkten dort (`Chains.isNearby`), und „Entfernung“ sortiert nach ihnen. Ohne Filialen im
    /// Umkreis gilt bei „Entfernung“ die Reihenfolge von „Empfohlen“.
    public func apply(to products: [GroceryProduct], now: Date = .now,
                      stores: StoreDistances? = nil) -> [GroceryProduct] {
        let cutoff = recentOnly ? Self.recentCutoff(now: now) : nil
        let nearby = stores?.keys
        let candidates = products.compactMap { product -> GroceryProduct? in
            if organicOnly && !Self.isOrganic(product) { return nil }
            if privateLabelOnly && product.brandType != "private_label" { return nil }
            // Zu alte Beobachtungen und Märkte außerhalb des Umkreises fallen vor der Wahl des gezeigten Preises weg.
            let counted = cutoff.map { oldest in
                product.replacingPrices(product.prices.filter { $0.observedAt >= oldest })
            } ?? product
            let prices = counted.comparisonPrices(now: now, nearby: nearby).filter {
                (retailers.isEmpty || retailers.contains($0.normalizedRetailer))
                    && (!offersOnly || Self.isOffer($0))
            }
            if (!retailers.isEmpty || offersOnly || recentOnly) && prices.isEmpty { return nil }
            return product.replacingPrices(prices)
        }
        let distances: StoreDistances? = stores?.isEmpty == false ? stores : nil
        let effectiveSort: CatalogSort = sort == .distance && distances == nil ? .recommended : sort
        guard effectiveSort != .recommended else {
            // Reihenfolge der Suche; Artikel ohne Preis (z. B. kein passender Markt im Umkreis) hinten.
            return candidates.filter { !$0.prices.isEmpty } + candidates.filter { $0.prices.isEmpty }
        }
        if effectiveSort == .distance, let distances {
            return Self.sortedByDistance(candidates, distances: distances, now: now)
        }
        let unitOrder = effectiveSort == .unitPrice ? Self.unitGroups(candidates, now: now) : []
        return candidates.sorted { left, right in
            switch effectiveSort {
            case .recommended, .distance: break
            case .price:
                let a = left.cheapestPrice(now: now)?.price
                let b = right.cheapestPrice(now: now)?.price
                if a != b { return Self.less(a, b) }
            case .unitPrice:
                let a = Self.unitObservation(left, now: now)
                let b = Self.unitObservation(right, now: now)
                // Unlike units are grouped (largest group first), never treated as comparable quantities.
                let groupA = Self.groupIndex(a, in: unitOrder)
                let groupB = Self.groupIndex(b, in: unitOrder)
                if groupA != groupB { return groupA < groupB }
                if a?.unitPrice != b?.unitPrice { return Self.less(a?.unitPrice, b?.unitPrice) }
            case .discount:
                let a = left.cheapestPrice(now: now)
                let b = right.cheapestPrice(now: now)
                if (a == nil) != (b == nil) { return a != nil }
                let discountA = a.flatMap(Self.discountShare) ?? 0
                let discountB = b.flatMap(Self.discountShare) ?? 0
                if discountA != discountB { return discountA > discountB }
            case .newest:
                let a = left.cheapestPrice(now: now)?.observedAt
                let b = right.cheapestPrice(now: now)?.observedAt
                if a != b {
                    guard let a else { return false }
                    guard let b else { return true }
                    return a > b
                }
            }
            let order = left.name.localizedStandardCompare(right.name)
            return order == .orderedSame ? left.id < right.id : order == .orderedAscending
        }
    }

    /// „Entfernung“: Entfernung des gezeigten (günstigsten) Preises = nächste passende Filiale im Umkreis
    /// (`StoreDistances.distanceKM`). Kleinere Entfernung zuerst; gleich weit: günstigerer Preis zuerst; sonst
    /// die Reihenfolge von „Empfohlen“. Ohne Preis oder ohne passende Filiale hinten.
    private static func sortedByDistance(_ products: [GroceryProduct], distances: StoreDistances,
                                         now: Date) -> [GroceryProduct] {
        var keyed: [DistanceKey] = []
        keyed.reserveCapacity(products.count)
        for (index, product) in products.enumerated() {
            let shown = product.cheapestPrice(now: now)
            keyed.append(DistanceKey(index: index, product: product, price: shown?.price,
                                     distanceKM: shown.flatMap { distances.distanceKM(forRetailer: $0.retailer) }))
        }
        return keyed.sorted { left, right in
            if left.distanceKM != right.distanceKM {
                guard let a = left.distanceKM else { return false }
                guard let b = right.distanceKM else { return true }
                return a < b
            }
            if left.price != right.price { return less(left.price, right.price) }
            return left.index < right.index
        }.map { $0.product }
    }

    private struct DistanceKey {
        let index: Int
        let product: GroceryProduct
        let price: Decimal?
        let distanceKM: Double?
    }

    private static func less(_ a: Decimal?, _ b: Decimal?) -> Bool {
        guard let a else { return false }
        guard let b else { return true }
        return a < b
    }

    /// Rabatt als Anteil (0…1) gegenüber dem Streichpreis, nil ohne plausiblen Streichpreis.
    private static func discountShare(_ observation: PriceObservation) -> Decimal? {
        guard let regular = observation.regularPrice, regular > observation.price else { return nil }
        return 1 - observation.price / regular
    }

    /// Einheiten mit Grundpreis, die häufigste zuerst (bei Gleichstand alphabetisch), wie im Web.
    private static func unitGroups(_ products: [GroceryProduct], now: Date) -> [String] {
        var counts: [String: Int] = [:]
        for product in products {
            if let unit = unitObservation(product, now: now)?.unit { counts[unit, default: 0] += 1 }
        }
        return counts.sorted { $0.value == $1.value ? $0.key < $1.key : $0.value > $1.value }.map { $0.key }
    }

    /// Position der Einheit in der Gruppenreihenfolge; ohne Grundpreis nach allen Gruppen.
    private static func groupIndex(_ observation: PriceObservation?, in order: [String]) -> Int {
        guard let unit = observation?.unit, let index = order.firstIndex(of: unit) else { return order.count }
        return index
    }

    private static func unitObservation(_ product: GroceryProduct, now: Date) -> PriceObservation? {
        product.comparisonPrices(now: now).filter { $0.unitPrice != nil && $0.unit != nil }.sorted {
            if $0.unit != $1.unit { return ($0.unit ?? "") < ($1.unit ?? "") }
            if $0.unitPrice != $1.unitPrice { return less($0.unitPrice, $1.unitPrice) }
            return $0.id < $1.id
        }.first
    }
}

public extension GroceryProduct {
    func replacingPrices(_ prices: [PriceObservation]) -> GroceryProduct {
        GroceryProduct(id: id, name: name, category: category, packageSize: packageSize,
                       symbolName: symbolName, prices: prices, imageURL: imageURL,
                       imageSourceURL: imageSourceURL, imageLicense: imageLicense,
                       imageAttribution: imageAttribution, brandName: brandName, brandType: brandType,
                       labels: labels)
    }
}
