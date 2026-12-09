import Foundation

/// Wahl je Liste: automatisch der günstigste Markt, ein selbst gewählter Markt oder zwei Märkte.
/// Märkte heißen hier wie `PriceObservation.normalizedRetailer` („lidl“, „aldi sued“).
public enum ListPlanChoice: Codable, Hashable, Sendable {
    case auto
    case store(String)
    case split
}

/// Ein Einkaufsplan für die Liste: in welchem Markt (oder welchen zwei Märkten) welcher Artikel
/// zu welchem Preis gekauft wird. Liste, Marktvergleich und Einkaufsmodus lesen alle diesen Plan,
/// damit überall dieselben Preise und dieselbe Summe stehen. Summen sind Schätzungen aus
/// Preisbeobachtungen (docs/LISTE_PLAN.md, gleiche Regeln wie `mobile/src/lib/list-plan.ts`).
public struct ListPlan: Equatable, Sendable {
    /// Ab dieser Ersparnis schlägt die Liste zwei Märkte vor (Betreiberentscheidung 08.12.2026).
    public static let splitTipMinimum = Decimal(string: "1.50") ?? 1.5

    public enum Mode: Sendable { case store, split }

    public struct Item: Identifiable, Equatable, Sendable {
        public let product: GroceryProduct
        public let quantity: Int
        /// Markt des Artikels im Plan (nil, wenn es dort keinen Preis gibt).
        public let storeID: String?
        public let observation: PriceObservation?
        /// Kein Preis im Plan-Markt: günstigster Preis in einem anderen Markt, nur als Hinweis.
        public let elsewhere: PriceObservation?
        public var id: String { product.id }
        public var lineTotal: Decimal? { observation.map { $0.price * Decimal(quantity) } }
    }

    public struct MarketOption: Identifiable, Equatable, Sendable {
        public let id: String
        public let retailer: String
        /// Summe der vorhandenen Preise; bei Lücken ohne die fehlenden Artikel.
        public let total: Decimal
        public let availableCount: Int
        public let missingProducts: [GroceryProduct]
        public var isComplete: Bool { missingProducts.isEmpty }
    }

    public struct Split: Equatable, Sendable {
        /// Zwei Märkte, der mit mehr Artikeln zuerst.
        public let storeIDs: [String]
        public let total: Decimal
        /// Produkt-ID → Markt.
        public let assignments: [String: String]
        /// Ersparnis gegenüber dem günstigsten vollständigen Markt (0 ohne einen solchen).
        public let saving: Decimal
    }

    public struct RunnerUp: Equatable, Sendable {
        public let storeID: String
        /// Positiv: der Markt wäre teurer, negativ: günstiger.
        public let difference: Decimal
    }

    public struct StoreGroup: Identifiable, Equatable, Sendable {
        public let storeID: String
        public let items: [Item]
        public var id: String { storeID }
    }

    public let mode: Mode
    /// Ein Markt oder zwei (Aufteilung), in Einkaufsreihenfolge.
    public let storeIDs: [String]
    /// true, wenn die Wahl von der Nutzerin oder dem Nutzer stammt (nicht automatisch).
    public let isChosen: Bool
    public let items: [Item]
    /// Märkte mit allen Artikeln (nach Summe) und mit Lücken (meiste Artikel zuerst).
    public let completeMarkets: [MarketOption]
    public let partialMarkets: [MarketOption]
    /// Beste Aufteilung auf zwei Märkte, nur wenn sie alles abdeckt und günstiger ist.
    public let split: Split?
    /// Nächster vollständiger Markt nach dem Plan-Markt und der Abstand in Euro.
    public let runnerUp: RunnerUp?
    /// Vorschlag „zwei Märkte“, nur im Ein-Markt-Plan und ab `splitTipMinimum` Ersparnis.
    public let splitTip: Split?
    private let retailerNames: [String: String]

    public var total: Decimal { items.compactMap(\.lineTotal).reduce(Decimal(0), +) }
    public var missingProducts: [GroceryProduct] { items.filter { $0.observation == nil }.map(\.product) }
    public var pricedCount: Int { items.count - missingProducts.count }
    public var isComplete: Bool { missingProducts.isEmpty }

    /// Anzeigename eines Markts, wie er in den Beobachtungen steht.
    public func name(of storeID: String) -> String { retailerNames[storeID] ?? storeID.capitalized }
    public var storeNames: String { storeIDs.map { name(of: $0) }.joined(separator: " + ") }

    /// Artikel nach Markt in Einkaufsreihenfolge (Einkaufsmodus mit zwei Märkten).
    /// Artikel ohne Preis hängen am ersten Markt, damit nichts verloren geht.
    public var itemsByStore: [StoreGroup] {
        storeIDs.enumerated().map { index, storeID in
            StoreGroup(storeID: storeID, items: items.filter { $0.storeID == storeID || (index == 0 && $0.storeID == nil) })
        }
    }

    /// Überschrift der Antwortkarte. „Am günstigsten“ nur, wenn der Markt alle Artikel führt; sonst nimmt
    /// der Plan den Markt mit den meisten Artikeln („Die meisten Artikel bei …“).
    public var headline: String {
        if mode == .split { return "Auf zwei Märkte aufgeteilt" }
        if isChosen { return "Dein gewählter Markt" }
        return isComplete ? "Am günstigsten" : "Die meisten Artikel bei"
    }

    /// Beschriftung der Summe bei Lücken: „Teilsumme (2 von 3 Artikeln)“; nil, wenn alles einen Preis hat.
    public var partialTotalLabel: String? {
        isComplete ? nil : "Teilsumme (\(pricedCount) von \(items.count) Artikeln)"
    }

    /// „Alle 4 Artikel“ oder „3 von 4 · für Butter fehlt ein Preis“.
    public var coverageText: String {
        let count = items.count
        if isComplete { return count == 1 ? "Für deinen Artikel" : "Alle \(count) Artikel" }
        let missing = missingProducts
        let what = missing.count == 1 ? missing[0].name : "\(missing.count) Artikel"
        return "\(pricedCount) von \(count) · für \(what) fehlt ein Preis"
    }

    /// Plan für die Artikel der Liste. Mengen zählen Packungen (ungültige zählen als eine),
    /// doppelte Artikel nur einmal. App- und personalisierte Preise zählen nicht (`comparisonPrices`).
    public static func make(
        products: [GroceryProduct], quantities: [String: Int] = [:],
        choice: ListPlanChoice = .auto, now: Date = .now
    ) -> ListPlan? {
        var seen = Set<String>()
        let unique = products.filter { seen.insert($0.id).inserted }
        guard !unique.isEmpty else { return nil }
        let quantity = { (id: String) -> Int in max(1, quantities[id] ?? 1) }

        // Je Artikel ein Preis pro Markt; Namen in fester Reihenfolge der Artikel.
        var prices: [String: [String: PriceObservation]] = [:]
        var names: [String: String] = [:]
        for product in unique {
            for observation in product.comparisonPrices(now: now) {
                let storeID = observation.normalizedRetailer
                prices[product.id, default: [:]][storeID] = observation
                if names[storeID] == nil { names[storeID] = observation.retailer }
            }
        }
        let storeIDs = names.keys.sorted()
        let priceAt = { (product: GroceryProduct, storeID: String?) -> PriceObservation? in
            storeID.flatMap { prices[product.id]?[$0] }
        }

        // Märkte ordnen: vollständige nach Summe, unvollständige nach Anzahl Preise und Summe.
        let markets = storeIDs.map { storeID -> MarketOption in
            let priced = unique.compactMap { product in priceAt(product, storeID).map { (product, $0) } }
            return MarketOption(
                id: storeID, retailer: names[storeID] ?? storeID,
                total: priced.reduce(Decimal(0)) { $0 + $1.1.price * Decimal(quantity($1.0.id)) },
                availableCount: priced.count,
                missingProducts: unique.filter { priceAt($0, storeID) == nil }
            )
        }
        let complete = markets.filter(\.isComplete).sorted {
            $0.total != $1.total ? $0.total < $1.total : $0.id < $1.id
        }
        let partial = markets.filter { !$0.isComplete && $0.availableCount > 0 }.sorted {
            if $0.availableCount != $1.availableCount { return $0.availableCount > $1.availableCount }
            return $0.total != $1.total ? $0.total < $1.total : $0.id < $1.id
        }

        // Bestes Paar aus zwei Märkten, das alle Artikel abdeckt; je Artikel der günstigere Preis.
        var best: (storeIDs: [String], total: Decimal, assignments: [String: String])?
        for (index, first) in storeIDs.enumerated() {
            for second in storeIDs.dropFirst(index + 1) {
                var total: Decimal = 0
                var assignments: [String: String] = [:]
                var covers = true
                for product in unique {
                    let options = [first, second].compactMap { id in priceAt(product, id).map { (id, $0.price) } }
                    guard let cheapest = options.min(by: { $0.1 < $1.1 }) else {
                        covers = false
                        break
                    }
                    total += cheapest.1 * Decimal(quantity(product.id))
                    assignments[product.id] = cheapest.0
                }
                if covers, total < (best?.total ?? .greatestFiniteMagnitude) {
                    best = ([first, second], total, assignments)
                }
            }
        }

        // Eine Aufteilung lohnt nur, wenn sie günstiger ist als der beste einzelne Markt
        // (oder es keinen Markt mit allen Artikeln gibt).
        let single = complete.first
        var split: Split?
        if let best {
            let saving = single.map { max(0, $0.total - best.total) } ?? 0
            if single == nil || saving > 0 {
                let count = { (id: String) in best.assignments.values.filter { $0 == id }.count }
                let ordered = count(best.storeIDs[1]) > count(best.storeIDs[0])
                    ? [best.storeIDs[1], best.storeIDs[0]] : best.storeIDs
                split = Split(storeIDs: ordered, total: best.total, assignments: best.assignments, saving: saving)
            }
        }

        var chosenStore: String?
        if case .store(let id) = choice, names[id] != nil { chosenStore = id }
        let useSplit = choice == .split && split != nil
        let auto = complete.first ?? partial.first
        let planStores: [String]
        if useSplit, let split {
            planStores = split.storeIDs
        } else if let chosenStore {
            planStores = [chosenStore]
        } else {
            planStores = auto.map { [$0.id] } ?? []
        }

        let items = unique.map { product -> Item in
            let storeID = useSplit ? split?.assignments[product.id] : planStores.first
            let observation = priceAt(product, storeID)
            return Item(
                product: product, quantity: quantity(product.id),
                storeID: observation == nil ? nil : storeID, observation: observation,
                elsewhere: observation == nil ? product.comparisonPrices(now: now).first : nil
            )
        }
        let total = items.compactMap(\.lineTotal).reduce(Decimal(0), +)
        let main = planStores.first
        let mainComplete = !useSplit && complete.contains { $0.id == main }
        let next = complete.first { $0.id != main }
        let tip = split.flatMap { !useSplit && single != nil && $0.saving >= splitTipMinimum ? $0 : nil }

        return ListPlan(
            mode: useSplit ? .split : .store,
            storeIDs: planStores,
            isChosen: useSplit || chosenStore != nil,
            items: items,
            completeMarkets: complete,
            partialMarkets: partial,
            split: split,
            runnerUp: mainComplete ? next.map { RunnerUp(storeID: $0.id, difference: $0.total - total) } : nil,
            splitTip: tip,
            retailerNames: names
        )
    }
}
