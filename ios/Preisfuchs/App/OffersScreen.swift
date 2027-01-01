import PreisfuchsDomain
import SwiftUI

/// Angebote (docs/APP_ABGLEICH.md „Angebote“): eine kompakte Zeile mit Märkten, Sortierung und dem Umschalter
/// Kacheln ↔ Zeilen, darunter die Angebote mit Angebotspreis und Rabatt. Die Reihenfolge folgt nur der
/// gewählten Sortierung („Neueste zuerst“ oder „Höchster Rabatt“).
struct OffersScreen: View {
    let model: PriceListModel
    @AppStorage(ResultLayout.storageKey) private var layout = ResultLayout.tiles
    @State private var sort = OfferSort.newest
    /// Gewählte Märkte (Kennung wie `PriceObservation.normalizedRetailer`); leer heißt alle.
    @State private var markets: Set<String> = []
    @Environment(\.dynamicTypeSize) private var dynamicTypeSize
    @Environment(\.appLanguage) private var language
    @Environment(\.scenePhase) private var scenePhase

    var body: some View {
        let all = model.offerProducts
        let options = OfferListing.markets(in: all)
        let chosen = markets.intersection(Set(options.map(\.id)))
        let listing = OfferListing(offers: all, markets: chosen, sort: sort)
        VStack(spacing: 0) {
            // Der Titel bleibt oben stehen; die Angebote rollen darunter und nicht unter die Statusleiste.
            ScreenTitle(Wording.tabOffers)
                .accessibilityIdentifier("offers.title")
                .padding(.horizontal, Metrics.page)
                .padding(.vertical, Metrics.Space.two)
            content(all: all, options: options, chosen: chosen, listing: listing)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
        .korbloScreen()
        // Der Titel steht nur für VoiceOver und Zurück-Knöpfe bereit; sichtbar ist die Überschrift oben.
        .navigationTitle(LocalizedStringKey(Wording.tabOffers))
        .toolbar(.hidden, for: .navigationBar)
    }

    private func content(all: [GroceryProduct], options: [OfferMarket], chosen: Set<String>,
                         listing: OfferListing) -> some View {
        ScrollView {
            VStack(alignment: .leading, spacing: Metrics.Space.four) {
                DataNotice(model: model)
                if model.isLoading || model.awaitsFirstPrices {
                    ProgressView("Angebote werden geladen …")
                        .accessibilityIdentifier("offers.loading")
                } else if model.errorMessage != nil {
                    CatalogOfflineView(lastLoadedAt: model.loadedAt, title: "Angebote konnten nicht geladen werden") {
                        Task { await model.reload() }
                    }
                }
                if all.isEmpty {
                    if !model.isLoading && !model.awaitsFirstPrices && model.errorMessage == nil {
                        CatalogEmptyView(title: "Keine Angebote beobachtet",
                                         symbol: "tag", actionTitle: "Erneut laden") {
                            Task { await model.reload() }
                        }
                    }
                } else {
                    controls(options: options, chosen: chosen)
                    results(listing)
                }
            }
            .padding(.horizontal, Metrics.page)
            .padding(.top, Metrics.Space.two)
            .padding(.bottom, Metrics.Space.four)
        }
        .refreshable { await model.reload() }
    }

    // MARK: Zeile mit Märkten, Sortierung und Ansicht

    private func controls(options: [OfferMarket], chosen: Set<String>) -> some View {
        let marketTitle = chosen.count <= 1 ? language.text(Self.marketTitle(count: chosen.count))
            : language.text("%lld Märkte", fallback: "%lld Märkte", chosen.count)
        let stacked = dynamicTypeSize.prefersStackedLayout
        let controlLayout = stacked
            ? AnyLayout(VStackLayout(alignment: .leading, spacing: Metrics.Space.two))
            : AnyLayout(HStackLayout(spacing: Metrics.Space.two))
        return controlLayout {
            Menu {
                Button {
                    markets = []
                } label: {
                    if chosen.isEmpty {
                        Label("Alle Märkte", systemImage: "checkmark")
                    } else {
                        Text("Alle Märkte")
                    }
                }
                Divider()
                ForEach(options) { option in
                    Toggle(option.name, isOn: marketBinding(option.id))
                }
            } label: {
                ResultControlLabel(title: marketTitle, showsChevron: true)
            }
            .menuActionDismissBehavior(.disabled)
            .accessibilityLabel("Märkte: \(marketTitle)")
            .accessibilityIdentifier("offers.markets")

            Menu {
                Picker("Sortierung", selection: $sort) {
                    ForEach(OfferSort.allCases, id: \.self) { option in
                        Text(LocalizedStringKey(option.rawValue)).tag(option)
                    }
                }
            } label: {
                ResultControlLabel(title: "Sortierung", showsChevron: true)
            }
            .accessibilityLabel("Sortierung: \(language.text(sort.rawValue))")
            .accessibilityIdentifier("offers.sort")

            if !stacked { Spacer(minLength: 0) }
            ResultLayoutToggle(layout: $layout)
        }
    }

    /// „Alle Märkte“, „1 Markt“, „3 Märkte“.
    static func marketTitle(count: Int) -> String {
        switch count {
        case 0: return "Alle Märkte"
        case 1: return "1 Markt"
        default: return "\(count) Märkte"
        }
    }

    private func marketBinding(_ id: String) -> Binding<Bool> {
        let selection = $markets
        return Binding(
            get: { selection.wrappedValue.contains(id) },
            set: { isOn in
                if isOn {
                    selection.wrappedValue.insert(id)
                } else {
                    selection.wrappedValue.remove(id)
                }
            }
        )
    }

    // MARK: Angebote

    @ViewBuilder
    private func results(_ listing: OfferListing) -> some View {
        if listing.products.isEmpty {
            KorbloEmptyState("Keine Angebote in diesen Märkten", systemImage: "tag") {
                Button("Alle Märkte zeigen") { markets = [] }
                    .buttonStyle(.korbloSecondaryCompact)
                    .accessibilityIdentifier("offers.markets.reset")
            }
        } else {
            (listing.products.count == 1 ? Text("1 Angebot") : Text("\(listing.products.count) Angebote"))
                .korbloText(.label)
                .foregroundStyle(AppColors.inkSecondary)
                .accessibilityIdentifier("offers.count")
            if let campaign = OfferFeedCampaign.booked {
                let now = Date.now
                let boundaries = [campaign.startsAt, campaign.endsAt].filter { $0 > now }.sorted()
                TimelineView(.explicit([now] + boundaries)) { _ in
                    productResults(listing, ad: activeAd(campaign))
                }
            } else {
                let preview = model.origin == .demo && LaunchFlags.offerFeedAdPreview()
                productResults(listing, ad: preview ? .preview : nil)
            }
            Text("Die Angebote können inzwischen beendet sein.")
                .korbloText(.body)
                .foregroundStyle(AppColors.inkSecondary)
                .frame(maxWidth: .infinity, alignment: .leading)
        }
    }

    private func productResults(_ listing: OfferListing, ad: OfferFeedAd?) -> ProductResults {
        ProductResults(model: model, products: listing.products, layout: layout,
                       observation: { product in listing.deals[product.id] ?? OfferSort.deal(for: product) },
                       inlineOfferAd: ad)
    }

    private func activeAd(_ campaign: OfferFeedCampaign) -> OfferFeedAd? {
        guard campaign.isActive(at: .now), scenePhase == .active,
              model.origin == .live, model.loadedAt != nil, model.errorMessage == nil,
              model.basketSyncMessage == nil, model.plus.allowsOfferFeedAd, model.groups.allowsOfferFeedAd
        else { return nil }
        return .campaign(campaign)
    }
}

/// Markt im Menü „Märkte“.
private struct OfferMarket: Identifiable {
    let id: String
    let name: String
}

/// Angebote der gewählten Märkte in der gewählten Reihenfolge. Die Produkte bleiben vollständig (die
/// Produktseite zeigt weiter alle Märkte); nur Angebotspreis und Reihenfolge richten sich nach der Auswahl.
private struct OfferListing {
    let products: [GroceryProduct]
    /// Angebot je Produkt-ID: der günstigste gültige Aktionspreis unter den gewählten Märkten.
    let deals: [String: PriceObservation]

    init(offers: [GroceryProduct], markets: Set<String>, sort: OfferSort) {
        // Je Produkt nur die Preise der gewählten Märkte, damit Angebot und Reihenfolge zur Auswahl passen.
        let scoped: [GroceryProduct] = markets.isEmpty ? offers : offers.compactMap { product -> GroceryProduct? in
            let narrowed = product.replacingPrices(product.prices.filter { markets.contains($0.normalizedRetailer) })
            return OfferSort.deal(for: narrowed) == nil ? nil : narrowed
        }
        let ordered = sort.sorted(scoped)
        let originals = Dictionary(offers.map { ($0.id, $0) }, uniquingKeysWith: { first, _ in first })
        var deals: [String: PriceObservation] = [:]
        for product in ordered {
            if let deal = OfferSort.deal(for: product) { deals[product.id] = deal }
        }
        self.products = ordered.compactMap { originals[$0.id] }
        self.deals = deals
    }

    /// Märkte mit mindestens einem Angebot, nach Name.
    static func markets(in offers: [GroceryProduct]) -> [OfferMarket] {
        var names: [String: String] = [:]
        for product in offers {
            for price in product.comparisonPrices() where price.offerType == "sale" {
                if names[price.normalizedRetailer] == nil { names[price.normalizedRetailer] = price.marketName }
            }
        }
        return names.map { OfferMarket(id: $0.key, name: $0.value) }
            .sorted { $0.name.localizedStandardCompare($1.name) == .orderedAscending }
    }
}
