import Foundation
import PreisfuchsDomain
import Testing

/// Gemeinsame Fälle für Web (web/src/listPlan.test.ts), Android (mobile/__tests__/list-plan.test.ts) und
/// iPhone: `data/fixtures/list-plan-cases.json` (docs/LISTE_PLAN.md, „Eine Rechnung auf allen Geräten“).
@Suite("Einkaufsplan: gleiche Rechnung auf allen Geräten")
struct ListPlanCasesTests {
    private let now = LocalDate(string: "2026-12-06")!.startOfDay().addingTimeInterval(12 * 60 * 60)

    @Test("Jeder Fall aus data/fixtures/list-plan-cases.json")
    func sharedCases() throws {
        let file = try JSONDecoder().decode(PlanCaseFile.self, from: RepoFiles.data("data/fixtures/list-plan-cases.json"))
        #expect(file.cases.count >= 10)
        for entry in file.cases {
            let plan = try #require(ListPlan.make(
                products: entry.items.map(product), quantities: quantities(entry.items),
                // Märkte im Umkreis aus den Händlernamen der Filialen, wie NearbyStores.chains(in:).
                choice: choice(entry.choice), chains: entry.nearbyStores.map { Chains.nearbyKeys(forStores: $0) }, now: now,
                // Drei Märkte nur mit Plus (fehlt = false).
                allowThreeMarkets: entry.plus ?? false
            ), "\(entry.name)")
            #expect(summary(plan) == entry.expected.withDefaults, "\(entry.name)")
        }
    }

    private func product(_ item: PlanCase.Item) -> GroceryProduct {
        GroceryProduct(
            id: item.id, name: item.id.uppercased(), category: "Vorrat", packageSize: "1 kg", symbolName: "basket",
            prices: item.offers.enumerated().map { index, offer in
                PriceObservation(
                    id: "\(item.id)-\(index)", retailer: offer.retailer, storeLocation: "Testort",
                    price: Decimal(Int((offer.price * 100).rounded())) / 100,
                    observedAt: now, source: "Testquelle", sourceDetail: "Testbeobachtung", confidence: 1
                )
            }
        )
    }

    private func quantities(_ items: [PlanCase.Item]) -> [String: Int] {
        Dictionary(items.map { ($0.id, $0.quantity) }, uniquingKeysWith: { first, _ in first })
    }

    private func choice(_ value: PlanCase.Choice) -> ListPlanChoice {
        if value.kind == "single" { return .singleStore }
        if value.kind == "cheapest" { return .cheapestPerItem }
        if value.kind == "split" { return .split }
        if value.kind == "split3" { return .splitThree }
        if value.kind == "store", let store = value.store { return .store(store) }
        return .auto
    }

    private func summary(_ plan: ListPlan) -> PlanSummary {
        PlanSummary(
            stores: plan.storeIDs,
            mode: plan.mode == .split ? "split" : "store",
            chosen: plan.isChosen,
            totalCents: plan.totalCents,
            pricedCount: plan.pricedCount,
            complete: plan.isComplete,
            headline: plan.headline,
            partialTotalLabel: plan.partialTotalLabel,
            lines: plan.items.map { item in
                PlanSummary.Line(
                    item: item.id, store: item.storeID, lineCents: item.lineCents,
                    elsewhere: item.elsewhere.map { observation in
                        PlanSummary.Elsewhere(store: observation.chainID ?? observation.normalizedRetailer,
                                              priceCents: ListPlan.cents(observation.price))
                    }
                )
            },
            completeMarkets: plan.completeMarkets.map(market),
            partialMarkets: plan.partialMarkets.map(market),
            split: plan.split.map { PlanSummary.SplitSummary(stores: $0.storeIDs, totalCents: $0.totalCents, savingCents: $0.savingCents) },
            splitTip: plan.splitTip != nil,
            runnerUp: plan.runnerUp.map { PlanSummary.RunnerUpSummary(store: $0.storeID, differenceCents: $0.differenceCents) },
            three: plan.three.map {
                PlanSummary.ThreeSummary(
                    stores: $0.storeIDs, totalCents: $0.totalCents, savingCents: $0.savingCents, extraSavingCents: $0.extraSavingCents
                )
            },
            threeTip: plan.threeTip != nil,
            threeTeaserCents: plan.threeTeaserCents
        )
    }

    private func market(_ option: ListPlan.MarketOption) -> PlanSummary.Market {
        PlanSummary.Market(store: option.id, totalCents: option.totalCents, count: option.availableCount)
    }
}

private struct PlanCaseFile: Decodable {
    let cases: [PlanCase]
}

private struct PlanCase: Decodable {
    struct Offer: Decodable {
        let retailer: String
        let price: Double
    }

    struct Item: Decodable {
        let id: String
        let quantity: Int
        let offers: [Offer]
    }

    struct Choice: Decodable {
        let kind: String
        let store: String?
    }

    let name: String
    /// Korblo Plus aktiv; fehlt = false.
    let plus: Bool?
    let items: [Item]
    let nearbyStores: [String]?
    let choice: Choice
    let expected: PlanSummary
}

private struct PlanSummary: Decodable, Equatable, CustomStringConvertible {
    struct Elsewhere: Decodable, Equatable {
        let store: String
        let priceCents: Int
    }

    struct Line: Decodable, Equatable {
        let item: String
        let store: String?
        let lineCents: Int?
        let elsewhere: Elsewhere?
    }

    struct Market: Decodable, Equatable {
        let store: String
        let totalCents: Int
        let count: Int
    }

    struct SplitSummary: Decodable, Equatable {
        let stores: [String]
        let totalCents: Int
        let savingCents: Int
    }

    struct RunnerUpSummary: Decodable, Equatable {
        let store: String
        let differenceCents: Int
    }

    struct ThreeSummary: Decodable, Equatable {
        let stores: [String]
        let totalCents: Int
        let savingCents: Int
        let extraSavingCents: Int
    }

    let stores: [String]
    let mode: String
    let chosen: Bool
    let totalCents: Int
    let pricedCount: Int
    let complete: Bool
    let headline: String
    let partialTotalLabel: String?
    let lines: [Line]
    let completeMarkets: [Market]
    let partialMarkets: [Market]
    let split: SplitSummary?
    let splitTip: Bool
    let runnerUp: RunnerUpSummary?
    // Drei Märkte (Regel 6a); in älteren Fällen fehlen die Felder: dann nil, false, nil (`withDefaults`).
    let three: ThreeSummary?
    let threeTip: Bool?
    let threeTeaserCents: Int?

    /// Erwartung mit `threeTip` = false, wenn der Fall das Feld nicht nennt.
    var withDefaults: PlanSummary {
        PlanSummary(
            stores: stores, mode: mode, chosen: chosen, totalCents: totalCents, pricedCount: pricedCount,
            complete: complete, headline: headline, partialTotalLabel: partialTotalLabel, lines: lines,
            completeMarkets: completeMarkets, partialMarkets: partialMarkets, split: split, splitTip: splitTip,
            runnerUp: runnerUp, three: three, threeTip: threeTip ?? false, threeTeaserCents: threeTeaserCents
        )
    }

    var description: String {
        "\(stores) \(mode) chosen=\(chosen) total=\(totalCents) priced=\(pricedCount) complete=\(complete) "
            + "\(headline) | \(partialTotalLabel ?? "-") | lines=\(lines) | complete=\(completeMarkets) "
            + "| partial=\(partialMarkets) | split=\(String(describing: split)) tip=\(splitTip) "
            + "| runnerUp=\(String(describing: runnerUp)) | three=\(String(describing: three)) "
            + "threeTip=\(String(describing: threeTip)) teaser=\(String(describing: threeTeaserCents))"
    }
}
