import Foundation

/// Wahl je Liste: automatisch, ein Laden, günstigster Preis je Artikel, ein bestimmter Markt oder eine
/// Aufteilung mit fester Marktzahl (`splitThree` nur mit Korblo Plus).
/// Märkte sind Standardketten aus `data/chains.json` („lidl“, „aldi“ = Aldi Süd); ältere gespeicherte
/// Händlernamen („aldi sued“) führen zur selben Kette.
public enum ListPlanChoice: Codable, Hashable, Sendable {
    case auto
    case store(String)
    case split
    case splitThree
    case singleStore
    case cheapestPerItem
}

/// Ein Einkaufsplan für die Liste: in welchem Markt (oder welchen zwei oder drei Märkten) welcher Artikel
/// zu welchem Preis gekauft wird. Liste, Marktvergleich und Einkaufsmodus lesen alle diesen Plan,
/// damit überall dieselben Preise und dieselbe Summe stehen. Summen sind Schätzungen aus
/// Preisbeobachtungen. Dieselbe Rechnung wie `web/src/listPlan.ts` und `mobile/src/lib/list-plan.ts`
/// (docs/LISTE_PLAN.md, „Eine Rechnung auf allen Geräten“): nur Standardketten, mit Standort nur die im
/// Umkreis, Preise in ganzen Cent, Gleichstand nach der Reihenfolge in `data/chains.json`.
/// Geprüft mit `data/fixtures/list-plan-cases.json` (`ListPlanCasesTests`).
public struct ListPlan: Equatable, Sendable {
    /// Ab dieser Ersparnis schlägt die Liste zwei Märkte vor (Betreiberentscheidung 08.12.2026). Drei Märkte
    /// müssen mindestens so viel günstiger sein als die beste Lösung mit weniger Märkten.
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
        /// Zwei oder drei Märkte, der mit mehr Artikeln zuerst (bei gleicher Anzahl die Kette weiter vorn).
        public let storeIDs: [String]
        public let totalCents: Int
        /// Produkt-ID → Markt.
        public let assignments: [String: String]
        /// Ersparnis gegenüber dem günstigsten vollständigen Markt in Cent (0 ohne einen solchen).
        public let savingCents: Int
        /// Ersparnis gegenüber der besten Lösung mit weniger Märkten in Cent (bei drei Märkten: das beste Paar,
        /// sonst der beste vollständige Markt; 0, wenn keine alles abdeckt). Bei zwei Märkten wie `savingCents`.
        public let extraSavingCents: Int
        public var total: Decimal { ListPlan.euro(totalCents) }
        public var saving: Decimal { ListPlan.euro(savingCents) }
        public var extraSaving: Decimal { ListPlan.euro(extraSavingCents) }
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
    /// Tatsächlich verwendete Märkte in Einkaufsreihenfolge.
    public let storeIDs: [String]
    public let choice: ListPlanChoice
    public let usesLowestPrices: Bool
    public var isChosen: Bool { choice != .auto }
    public let items: [Item]
    /// Märkte mit allen Artikeln (nach Summe) und mit Lücken (meiste Artikel zuerst).
    public let completeMarkets: [MarketOption]
    public let partialMarkets: [MarketOption]
    /// Beste Aufteilung auf zwei Märkte, nur wenn sie alles abdeckt und günstiger ist.
    public let split: Split?
    /// Nächster vollständiger Markt nach dem Plan-Markt und der Abstand in Euro.
    public let runnerUp: RunnerUp?
    /// Vorschlag „zwei Märkte“, nur im Ein-Markt-Plan und ab `splitTipMinimum` Ersparnis (nicht neben `threeTip`).
    public let splitTip: Split?
    /// Nur mit Plus: Aufteilung auf drei Märkte, wenn sie alles abdeckt und mindestens `splitTipMinimum`
    /// günstiger ist als die beste Lösung mit weniger Märkten (oder keine solche alles abdeckt). Regel 6a.
    public let three: Split?
    /// Nur mit Plus: der Tipp nennt drei Märkte statt zwei (Ein-Markt-Plan, es gibt einen vollständigen Markt).
    public let threeTip: Split?
    /// Ohne Plus: drei Märkte würden sich lohnen; Ersparnis gegenüber der besten Lösung mit weniger Märkten
    /// in Cent (Hinweis „Mit Plus: auf drei Märkte aufteilen“ im Vergleich, nie als Tipp in der Liste).
    public let threeTeaserCents: Int?

    public var totalCents: Int { items.compactMap(\.lineCents).reduce(0, +) }
    public var total: Decimal { ListPlan.euro(totalCents) }
    public var missingProducts: [GroceryProduct] { items.filter { $0.observation == nil }.map(\.product) }
    public var pricedCount: Int { items.count - missingProducts.count }
    public var isComplete: Bool { missingProducts.isEmpty }

    /// Anzeigename eines Markts („Aldi Süd“, „Netto“) aus der Ketten-Tabelle.
    public func name(of storeID: String) -> String { Chains.chain(id: storeID)?.name ?? storeID.capitalized }
    public var storeNames: String { storeIDs.map { name(of: $0) }.joined(separator: " + ") }

    /// Artikel nach Markt in Einkaufsreihenfolge. Der Preis-je-Artikel-Plan zeigt Artikel ohne Preis separat.
    public var itemsByStore: [StoreGroup] {
        storeIDs.enumerated().map { index, storeID in
            StoreGroup(storeID: storeID, items: items.filter {
                $0.storeID == storeID || (!usesLowestPrices && index == 0 && $0.storeID == nil)
            })
        }
    }

    /// Überschrift der Antwortkarte. „Am günstigsten“ nur, wenn der Markt alle Artikel führt; sonst nimmt
    /// der Plan den Markt mit den meisten Artikeln („Die meisten Artikel bei …“).
    public var headline: String {
        if usesLowestPrices {
            return storeIDs.count > 1 ? "Auf \(storeIDs.count) Läden aufgeteilt" : "Günstigster Preis je Artikel"
        }
        if mode == .split { return storeIDs.count == 3 ? "Auf drei Märkte aufgeteilt" : "Auf zwei Märkte aufgeteilt" }
        if case .store = choice { return "Dein gewählter Markt" }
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

    /// Alle Gruppen aus `size` Märkten in Ketten-Reihenfolge (Lidl+Rewe vor Lidl+Edeka vor Rewe+Edeka).
    static func groups(of ids: [String], size: Int) -> [[String]] {
        if size <= 0 { return [[]] }
        if ids.count < size { return [] }
        var result: [[String]] = []
        for (index, first) in ids.enumerated() {
            for rest in groups(of: Array(ids.dropFirst(index + 1)), size: size - 1) {
                result.append([first] + rest)
            }
        }
        return result
    }

    /// Plan für die Artikel der Liste. Mengen zählen Packungen (ungültige zählen als eine),
    /// doppelte Artikel nur einmal. App- und personalisierte Preise zählen nicht (`comparisonPrices`).
    /// `chains`: Märkte im Umkreis (`Chains.nearbyKeys`: Standardketten mit Filiale dort, bei Netto zusätzlich
    /// „netto:<Händler>“); nil = kein Standort, alle Standardketten. Ein Preis von Netto (Stavenhagen) zählt nur
    /// mit einer Filiale von Netto (Stavenhagen) im Umkreis (`Chains.isNearby`).
    /// `allowThreeMarkets`: Korblo Plus, nur dann gibt es drei Märkte (Regel 6a). Die iPhone-App hat noch kein
    /// Plus und lässt den Wert auf false.
    public static func make(
        products: [GroceryProduct], quantities: [String: Int] = [:],
        choice: ListPlanChoice = .auto, chains allowed: Set<String>? = nil, now: Date = .now,
        allowThreeMarkets: Bool = false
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

        // Beste Gruppe aus `size` Märkten, die alle Artikel abdeckt; je Artikel der günstigste Preis der Gruppe
        // (bei gleichem Preis die Kette weiter vorn). Bei gleicher Summe bleibt die erste Gruppe in Ketten-Reihenfolge.
        func bestGroup(size: Int) -> (storeIDs: [String], cents: Int, assignments: [String: String])? {
            var best: (storeIDs: [String], cents: Int, assignments: [String: String])?
            for group in ListPlan.groups(of: marketIDs, size: size) {
                var total = 0
                var assignments: [String: String] = [:]
                var covers = true
                for product in unique {
                    let options = group.compactMap { id in centsAt(product, id).map { (id, $0) } }
                    guard let cheapest = options.min(by: { $0.1 < $1.1 }) else {
                        covers = false
                        break
                    }
                    total += cheapest.1 * quantity(product.id)
                    assignments[product.id] = cheapest.0
                }
                if covers, total < (best?.cents ?? .max) {
                    best = (group, total, assignments)
                }
            }
            return best
        }

        // Einkaufsreihenfolge einer Aufteilung: der Markt mit mehr Artikeln zuerst (gleich: Kette weiter vorn).
        func shoppingOrder(_ ids: [String], _ assignments: [String: String]) -> [String] {
            let count = { (id: String) -> Int in assignments.values.filter { $0 == id }.count }
            return ids.sorted { left, right in
                count(left) != count(right) ? count(left) > count(right) : rank(left) < rank(right)
            }
        }

        // Eine Aufteilung lohnt nur, wenn sie günstiger ist als der beste einzelne Markt
        // (oder es keinen Markt mit allen Artikeln gibt).
        let single = complete.first
        let pair = bestGroup(size: 2)
        var split: Split?
        if let pair {
            let saving = single.map { max(0, $0.totalCents - pair.cents) } ?? 0
            if single == nil || saving > 0 {
                split = Split(
                    storeIDs: shoppingOrder(pair.storeIDs, pair.assignments), totalCents: pair.cents,
                    assignments: pair.assignments, savingCents: saving, extraSavingCents: saving
                )
            }
        }

        // Drei Märkte (Regel 6a): nur wenn sie alles abdecken und mindestens 1,50 € günstiger sind als die beste
        // Lösung mit weniger Märkten (das beste Paar, sonst der beste vollständige Markt); deckt keine solche alles
        // ab, reicht das Abdecken.
        var three: Split?
        if let triple = bestGroup(size: 3) {
            let fewerCents: Int? = pair?.cents ?? single?.totalCents
            let qualifies = fewerCents.map { $0 - triple.cents >= ListPlan.splitTipMinimumCents } ?? true
            if qualifies {
                three = Split(
                    storeIDs: shoppingOrder(triple.storeIDs, triple.assignments), totalCents: triple.cents,
                    assignments: triple.assignments,
                    savingCents: single.map { max(0, $0.totalCents - triple.cents) } ?? 0,
                    extraSavingCents: fewerCents.map { $0 - triple.cents } ?? 0
                )
            }
        }
        // Drei Märkte nur mit Plus; ohne Plus (oder wenn Plus endet) fällt die Wahl auf automatisch zurück.
        let offeredThree = allowThreeMarkets ? three : nil

        var chosenStore: String?
        if case .store(let id) = choice {
            let chain = Chains.chain(id: id)?.id ?? Chains.chain(forRetailer: id)?.id
            if let chain, marketIDs.contains(chain) { chosenStore = chain }
        }
        let planSplit: Split?
        if choice == .splitThree, let offeredThree {
            planSplit = offeredThree
        } else if choice == .split, let split {
            planSplit = split
        } else {
            planSplit = nil
        }
        let bestStore = single ?? partial.first
        let effectiveChoice: ListPlanChoice = planSplit != nil || chosenStore != nil
            || choice == .singleStore || choice == .cheapestPerItem ? choice : .auto
        let cheapestStores = unique.reduce(into: [String: String]()) { assignments, product in
            let prices = marketIDs.compactMap { id in centsAt(product, id).map { (id, $0) } }
            assignments[product.id] = prices.min { $0.1 < $1.1 }?.0
        }
        let usesLowestPrices = effectiveChoice == .cheapestPerItem
            || (effectiveChoice == .auto && single == nil && cheapestStores.count > (bestStore?.availableCount ?? 0))
        let planStores: [String]
        if usesLowestPrices {
            planStores = shoppingOrder(Array(Set(cheapestStores.values)), cheapestStores)
        } else if let planSplit {
            planStores = planSplit.storeIDs
        } else if let chosenStore {
            planStores = [chosenStore]
        } else {
            planStores = bestStore.map { [$0.id] } ?? []
        }
        let useSplit = planSplit != nil || (usesLowestPrices && planStores.count > 1)
        let assignments = usesLowestPrices ? cheapestStores : planSplit?.assignments

        let items = unique.map { product -> Item in
            let lowestStore = cheapestStores[product.id]
            let storeID = assignments == nil ? planStores.first : assignments?[product.id]
            let observation = priceAt(product, storeID)
            return Item(
                product: product, quantity: quantity(product.id),
                storeID: observation == nil ? nil : storeID, observation: observation,
                elsewhere: observation == nil ? priceAt(product, lowestStore) : nil
            )
        }
        let totalCents = items.compactMap(\.lineCents).reduce(0, +)
        let main = planStores.first
        let mainComplete = !usesLowestPrices && !useSplit && complete.contains { $0.id == main }
        let next = complete.first { $0.id != main }
        // Der Tipp nennt mit Plus drei Märkte, wenn sie sich lohnen, sonst wie bisher zwei.
        let threeTip = !usesLowestPrices && !useSplit && single != nil ? offeredThree : nil
        let tip = split.flatMap {
            !usesLowestPrices && !useSplit && threeTip == nil && single != nil
                && $0.savingCents >= ListPlan.splitTipMinimumCents ? $0 : nil
        }

        return ListPlan(
            mode: useSplit ? .split : .store,
            storeIDs: planStores,
            choice: effectiveChoice,
            usesLowestPrices: usesLowestPrices,
            items: items,
            completeMarkets: complete,
            partialMarkets: partial,
            split: split,
            runnerUp: mainComplete ? next.map { RunnerUp(storeID: $0.id, differenceCents: $0.totalCents - totalCents) } : nil,
            splitTip: tip,
            three: offeredThree,
            threeTip: threeTip,
            threeTeaserCents: allowThreeMarkets ? nil : three?.extraSavingCents
        )
    }
}
