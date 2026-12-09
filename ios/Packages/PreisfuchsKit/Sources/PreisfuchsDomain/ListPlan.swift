import Foundation

/// Wahl je Liste: automatisch der günstigste Markt, ein selbst gewählter Markt oder zwei Märkte.
/// Märkte sind Standardketten aus `data/chains.json` („lidl“, „aldi“ = Aldi Süd); ältere gespeicherte
/// Händlernamen („aldi sued“) führen zur selben Kette.
public enum ListPlanChoice: Codable, Hashable, Sendable {
    case auto
    case store(String)
    case split
}

/// Ein Einkaufsplan für die Liste: in welchem Markt (oder welchen zwei Märkten) welcher Artikel
/// zu welchem Preis gekauft wird. Liste, Marktvergleich und Einkaufsmodus lesen alle diesen Plan,
/// damit überall dieselben Preise und dieselbe Summe stehen. Summen sind Schätzungen aus
/// Preisbeobachtungen. Dieselbe Rechnung wie `web/src/listPlan.ts` und `mobile/src/lib/list-plan.ts`
/// (docs/LISTE_PLAN.md, „Eine Rechnung auf allen Geräten“): nur Standardketten, mit Standort nur die im
/// Umkreis, Preise in ganzen Cent, Gleichstand nach der Reihenfolge in `data/chains.json`.
/// Geprüft mit `data/fixtures/list-plan-cases.json` (`ListPlanCasesTests`).
public struct ListPlan: Equatable, Sendable {
    /// Ab dieser Ersparnis schlägt die Liste zwei Märkte vor (Betreiberentscheidung 08.12.2026).
    public static let splitTipMinimum = Decimal(string: "1.50") ?? 1.5
    static let splitTipMinimumCents = 150

    public enum Mode: Sendable { case store, split }

    public struct Item: Identifiable, Equatable, Sendable {
        public let product: GroceryProduct
        public let quantity: Int
        /// Markt des Artikels im Plan (nil, wenn es dort keinen Preis gibt).
        public let storeID: String?
        public let observation: PriceObservation?
        /// Kein Preis im Plan-Markt: günstigster Preis in einem anderen Markt der Auswahl, nur als Hinweis.
        public let elsewhere: PriceObservation?
        public var id: String { product.id }
        /// Zeilensumme in Cent: Preis in ganzen Cent × Menge.
        public var lineCents: Int? { observation.map { ListPlan.cents($0.price) * quantity } }
        public var lineTotal: Decimal? { lineCents.map(ListPlan.euro) }
    }

    public struct MarketOption: Identifiable, Equatable, Sendable {
        public let id: String
        /// Anzeigename der Kette („Netto“).
        public let retailer: String
        /// Summe der vorhandenen Preise in Cent; bei Lücken ohne die fehlenden Artikel.
        public let totalCents: Int
        public let availableCount: Int
        public let missingProducts: [GroceryProduct]
        public var total: Decimal { ListPlan.euro(totalCents) }
        public var isComplete: Bool { missingProducts.isEmpty }
    }

    public struct Split: Equatable, Sendable {
        /// Zwei Märkte, der mit mehr Artikeln zuerst (bei gleicher Anzahl die Kette weiter vorn).
        public let storeIDs: [String]
        public let totalCents: Int
        /// Produkt-ID → Markt.
        public let assignments: [String: String]
        /// Ersparnis gegenüber dem günstigsten vollständigen Markt in Cent (0 ohne einen solchen).
        public let savingCents: Int
        public var total: Decimal { ListPlan.euro(totalCents) }
        public var saving: Decimal { ListPlan.euro(savingCents) }
    }

    public struct RunnerUp: Equatable, Sendable {
        public let storeID: String
        /// Positiv: der Markt wäre teurer, negativ: günstiger (in Cent).
        public let differenceCents: Int
        public var difference: Decimal { ListPlan.euro(differenceCents) }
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

    public var totalCents: Int { items.compactMap(\.lineCents).reduce(0, +) }
    public var total: Decimal { ListPlan.euro(totalCents) }
    public var missingProducts: [GroceryProduct] { items.filter { $0.observation == nil }.map(\.product) }
    public var pricedCount: Int { items.count - missingProducts.count }
    public var isComplete: Bool { missingProducts.isEmpty }

    /// Anzeigename eines Markts („Aldi Süd“, „Netto“) aus der Ketten-Tabelle.
    public func name(of storeID: String) -> String { Chains.chain(id: storeID)?.name ?? storeID.capitalized }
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

    /// Preis in ganzen Cent (kaufmännisch gerundet), wie `toCents` in Web und Android.
    public static func cents(_ value: Decimal) -> Int {
        var scaled = value * 100
        var rounded = Decimal()
        NSDecimalRound(&rounded, &scaled, 0, .plain)
        return NSDecimalNumber(decimal: rounded).intValue
    }

    static func euro(_ cents: Int) -> Decimal { Decimal(cents) / 100 }

    /// Plan für die Artikel der Liste. Mengen zählen Packungen (ungültige zählen als eine),
    /// doppelte Artikel nur einmal. App- und personalisierte Preise zählen nicht (`comparisonPrices`).
    /// `chains`: Märkte im Umkreis (`Chains.nearbyKeys`: Standardketten mit Filiale dort, bei Netto zusätzlich
    /// „netto:<Händler>“); nil = kein Standort, alle Standardketten. Ein Preis von Netto (Stavenhagen) zählt nur
    /// mit einer Filiale von Netto (Stavenhagen) im Umkreis (`Chains.isNearby`).
    public static func make(
        products: [GroceryProduct], quantities: [String: Int] = [:],
        choice: ListPlanChoice = .auto, chains allowed: Set<String>? = nil, now: Date = .now
    ) -> ListPlan? {
        var seen = Set<String>()
        let unique = products.filter { seen.insert($0.id).inserted }
        guard !unique.isEmpty else { return nil }
        let quantity = { (id: String) -> Int in max(1, quantities[id] ?? 1) }

        // Märkte: Standardketten in Tabellen-Reihenfolge, mit Standort nur die im Umkreis (bei Netto je Händler).
        // Je Artikel und Kette der günstigste Vergleichspreis.
        let chainIDs = Chains.standard.map(\.id).filter { allowed?.contains($0) ?? true }
        var prices: [String: [String: PriceObservation]] = [:]
        for product in unique {
            for observation in product.comparisonPrices(now: now, nearby: allowed) {
                guard let chain = observation.chainID, chainIDs.contains(chain) else { continue }
                if let current = prices[product.id]?[chain], ListPlan.cents(current.price) <= ListPlan.cents(observation.price) { continue }
                prices[product.id, default: [:]][chain] = observation
            }
        }
        let priceAt = { (product: GroceryProduct, storeID: String?) -> PriceObservation? in
            storeID.flatMap { prices[product.id]?[$0] }
        }
        let centsAt = { (product: GroceryProduct, storeID: String) -> Int? in
            priceAt(product, storeID).map { ListPlan.cents($0.price) }
        }

        // Märkte ordnen: vollständige nach Summe, unvollständige nach Anzahl Preise und Summe;
        // bei Gleichstand die Kette weiter vorn. Märkte ganz ohne Preise fallen weg.
        let markets = chainIDs.compactMap { storeID -> MarketOption? in
            let priced = unique.filter { priceAt($0, storeID) != nil }
            guard !priced.isEmpty else { return nil }
            return MarketOption(
                id: storeID, retailer: Chains.chain(id: storeID)?.name ?? storeID,
                totalCents: priced.reduce(0) { $0 + (centsAt($1, storeID) ?? 0) * quantity($1.id) },
                availableCount: priced.count,
                missingProducts: unique.filter { priceAt($0, storeID) == nil }
            )
        }
        let rank = { (id: String) in Chains.rank(of: id) }
        let complete = markets.filter(\.isComplete).sorted {
            $0.totalCents != $1.totalCents ? $0.totalCents < $1.totalCents : rank($0.id) < rank($1.id)
        }
        let partial = markets.filter { !$0.isComplete }.sorted {
            if $0.availableCount != $1.availableCount { return $0.availableCount > $1.availableCount }
            return $0.totalCents != $1.totalCents ? $0.totalCents < $1.totalCents : rank($0.id) < rank($1.id)
        }
        let marketIDs = markets.map(\.id)

        // Bestes Paar aus zwei Märkten, das alle Artikel abdeckt; je Artikel der günstigere Preis (bei gleichem
        // Preis die Kette weiter vorn). Bei gleicher Summe bleibt das erste Paar in Ketten-Reihenfolge.
        var best: (storeIDs: [String], cents: Int, assignments: [String: String])?
        for (index, first) in marketIDs.enumerated() {
            for second in marketIDs.dropFirst(index + 1) {
                var total = 0
                var assignments: [String: String] = [:]
                var covers = true
                for product in unique {
                    let options = [first, second].compactMap { id in centsAt(product, id).map { (id, $0) } }
                    guard let cheapest = options.min(by: { $0.1 < $1.1 }) else {
                        covers = false
                        break
                    }
                    total += cheapest.1 * quantity(product.id)
                    assignments[product.id] = cheapest.0
                }
                if covers, total < (best?.cents ?? .max) {
                    best = ([first, second], total, assignments)
                }
            }
        }

        // Eine Aufteilung lohnt nur, wenn sie günstiger ist als der beste einzelne Markt
        // (oder es keinen Markt mit allen Artikeln gibt).
        let single = complete.first
        var split: Split?
        if let best {
            let saving = single.map { max(0, $0.totalCents - best.cents) } ?? 0
            if single == nil || saving > 0 {
                let count = { (id: String) in best.assignments.values.filter { $0 == id }.count }
                let ordered = count(best.storeIDs[1]) > count(best.storeIDs[0])
                    ? [best.storeIDs[1], best.storeIDs[0]] : best.storeIDs
                split = Split(storeIDs: ordered, totalCents: best.cents, assignments: best.assignments, savingCents: saving)
            }
        }

        var chosenStore: String?
        if case .store(let id) = choice {
            let chain = Chains.chain(id: id)?.id ?? Chains.chain(forRetailer: id)?.id
            if let chain, marketIDs.contains(chain) { chosenStore = chain }
        }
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

        // Kein Preis im Plan-Markt: der günstigste Preis in einem anderen Markt der Auswahl.
        let elsewhere = { (product: GroceryProduct) -> PriceObservation? in
            var found: PriceObservation?
            for id in marketIDs {
                guard let observation = priceAt(product, id) else { continue }
                if let current = found, ListPlan.cents(current.price) <= ListPlan.cents(observation.price) { continue }
                found = observation
            }
            return found
        }

        let items = unique.map { product -> Item in
            let storeID = useSplit ? split?.assignments[product.id] : planStores.first
            let observation = priceAt(product, storeID)
            return Item(
                product: product, quantity: quantity(product.id),
                storeID: observation == nil ? nil : storeID, observation: observation,
                elsewhere: observation == nil ? elsewhere(product) : nil
            )
        }
        let totalCents = items.compactMap(\.lineCents).reduce(0, +)
        let main = planStores.first
        let mainComplete = !useSplit && complete.contains { $0.id == main }
        let next = complete.first { $0.id != main }
        let tip = split.flatMap { !useSplit && single != nil && $0.savingCents >= ListPlan.splitTipMinimumCents ? $0 : nil }

        return ListPlan(
            mode: useSplit ? .split : .store,
            storeIDs: planStores,
            isChosen: useSplit || chosenStore != nil,
            items: items,
            completeMarkets: complete,
            partialMarkets: partial,
            split: split,
            runnerUp: mainComplete ? next.map { RunnerUp(storeID: $0.id, differenceCents: $0.totalCents - totalCents) } : nil,
            splitTip: tip
        )
    }
}
