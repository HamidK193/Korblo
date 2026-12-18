import PreisfuchsData
import PreisfuchsDomain
import SwiftUI

/// Tab „Korb“ nach UX v3 (docs/UX_V3_EINFACH.md „Korb“): Überschrift „Korb“ mit dem Menü „…“ (Korb teilen,
/// Bon scannen, Läden wählen, Karte, Korb leeren), darunter klein der Umschalter „Einkauf · Favoriten“ und die gewählte Ansicht.
/// Wie in der Android-App steht der Kopf auf der Seitenfarbe; die System-Navigationsleiste bleibt ausgeblendet.
struct ListScreen: View {
    let model: PriceListModel
    @State private var selection = Selection.shopping
    @State private var showsReceipt = false
    @State private var showsComparison = false
    @State private var showsMap = false
    @State private var showsBaskets = false
    /// „Rückgängig“ nach „Korb leeren“; bleibt auch im leeren Korb sichtbar.
    @State private var undo: UndoOffer?

    private enum Selection: Hashable, CaseIterable {
        case shopping, favorites

        var title: String {
            switch self {
            case .shopping: Wording.basketSegmentShopping
            case .favorites: Wording.basketSegmentFavorites
            }
        }
    }

    var body: some View {
        VStack(spacing: 0) {
            header
            if selection == .shopping {
                ShoppingScreen(model: model)
                    .id(model.activeBasket.id)
            } else {
                FavoritesScreen(model: model)
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
        .undoBar($undo)
        // „Einkaufen“ auf Start braucht die Ansicht „Einkauf“, auch wenn zuletzt „Favoriten“ offen war.
        .task(id: model.requestsShoppingMode) {
            if model.requestsShoppingMode { selection = .shopping }
        }
        .korbloScreen()
        // Der Titel steht nur für VoiceOver und Zurück-Knöpfe bereit; sichtbar ist die Überschrift im Kopf.
        .navigationTitle(Wording.basket)
        .toolbar(.hidden, for: .navigationBar)
        .sheet(isPresented: $showsReceipt) {
            ReceiptScanScreen(account: model.account, service: model.receiptService,
                              articleSearch: model.receiptArticleSearch)
                .presentationDragIndicator(.visible)
        }
        .sheet(isPresented: $showsComparison) {
            MarketComparisonSheet(model: model)
                .presentationDetents([.medium, .large])
                .presentationDragIndicator(.visible)
        }
        .onChange(of: model.activeBasket.id) { undo = nil; selection = .shopping }
        .sheet(isPresented: $showsBaskets) { BasketManagementSheet(model: model) }
        .sheet(isPresented: $showsMap) { LocationSheet() }
    }

    /// Überschrift mit Menü und Umschalter bleiben oben stehen; der Inhalt darunter rollt.
    private var header: some View {
        VStack(alignment: .leading, spacing: Metrics.Space.two) {
            HStack(alignment: .center, spacing: Metrics.Space.two) {
                Text(model.activeBasket.name)
                    .korbloText(.pageTitle)
                    .foregroundStyle(AppColors.ink)
                    .accessibilityAddTraits(.isHeader)
                    .accessibilityIdentifier("basket.title")
                Spacer(minLength: Metrics.Space.two)
                menu
            }
            if !model.canEditActiveBasket {
                Text("Dieser geteilte Korb ist nur lesbar.")
                    .korbloText(12, relativeTo: .caption)
                    .foregroundStyle(AppColors.inkSecondary)
            }
            // UI-Tests finden die beiden Knöpfe über ihren Text („Einkauf“, „Favoriten“) und prüfen `isSelected`.
            KorbloSegmented(label: "Ansicht", options: Selection.allCases, selection: $selection, compact: true) { $0.title }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.horizontal, Metrics.page)
        .padding(.top, Metrics.Space.two)
        .padding(.bottom, Metrics.Space.two)
    }

    // MARK: Menü „…“

    private var menu: some View {
        Menu {
            if let shareURL {
                ShareLink(item: shareURL, subject: Text(verbatim: shareSubject), message: Text(verbatim: shareMessage)) {
                    Label(Wording.shareBasket, systemImage: "square.and.arrow.up")
                }
                .accessibilityIdentifier("list.share")
            }
            Button { showsBaskets = true } label: {
                Label("Körbe verwalten", systemImage: "basket")
            }
            .accessibilityIdentifier("list.menu.baskets")
            if !model.shoppingIDs.isEmpty {
                Button {
                    if model.copyBasketForShopping(model.activeBasket.id) { selection = .shopping }
                } label: {
                    Label(Wording.copyBasketForShopping, systemImage: "plus.square.on.square")
                }
                .accessibilityIdentifier("list.menu.copyForShopping")
            }
            Button { showsReceipt = true } label: {
                Label("Bon scannen", systemImage: "doc.text.viewfinder")
            }
            .accessibilityIdentifier("list.menu.receipt")
            if model.listPlan != nil {
                Button { showsComparison = true } label: {
                    Label("Läden wählen", systemImage: "storefront")
                }
                .accessibilityIdentifier("list.compareMarkets")
            }
            Button { showsMap = true } label: {
                Label("Karte", systemImage: "map")
            }
            .accessibilityIdentifier("list.menu.map")
            // Wie in der Android-App: leeren ohne Rückfrage, danach kurz „Rückgängig“ (Festlegung 13.12.2026).
            if model.canEditActiveBasket && !model.shoppingProducts.isEmpty {
                Divider()
                Button(role: .destructive, action: clearBasket) {
                    Label(Wording.clearBasket, systemImage: "trash")
                }
                .accessibilityHint(Wording.clearBasketHint)
                .accessibilityIdentifier("list.clear")
            }
        } label: {
            Image(systemName: "ellipsis")
                .font(.system(size: 17, weight: .bold))
                .foregroundStyle(AppColors.ink)
                .frame(width: Metrics.touch, height: Metrics.touch)
                .korbloSurface(radius: Metrics.touch / 2)
                .contentShape(Circle())
        }
        .accessibilityLabel("Mehr zum \(Wording.basket)")
        .accessibilityIdentifier("list.menu")
    }

    private func clearBasket() {
        selection = .shopping
        guard let cleared = model.clearShopping() else { return }
        let model = model
        undo = UndoOffer(message: Wording.basketCleared, undoLabel: Wording.restoreBasket) {
            model.restoreShopping(cleared)
        }
    }

    // MARK: Teilen

    /// Gleicher Link wie Web und Android: öffnet den Korb in der Web-App, ohne Konto. Nur mit teilbaren Artikeln.
    /// https://korblo.de/app/?cart=<id>:<menge>,… mit den Mengen des Korbs; nil ohne teilbaren Artikel.
    private var shareURL: URL? {
        ListShareLink.url(items: model.shoppingProducts.map { product in
            (id: product.id, quantity: model.shoppingProgress.quantity(for: product.id))
        })
    }

    private var shareSubject: String { "\(Wording.basket) von Korblo" }
    private var shareMessage: String { "Mein \(Wording.basket) bei Korblo" }
}

/// Hinweise oben im Inhalt des Korbs (Einkauf und Favoriten) als kleine Karten: Datenstand (`DataNotice`),
/// Speicherfehler (`model.selectionError`) und bei Bedarf eine weitere Meldung, z. B. vom Einkaufsfortschritt.
/// Ohne Hinweis ist `isEmpty` wahr; dann lässt der Aufrufer die Zeile weg, damit keine Lücke entsteht.
struct ListScreenNotices: View {
    let model: PriceListModel
    var extraMessage: String? = nil

    var isEmpty: Bool {
        model.selectionError == nil && extraMessage == nil && !hasDataNotice
    }

    private var hasDataNotice: Bool {
        !DataNotice.lines(origin: model.origin, loadedAt: model.loadedAt, hasError: model.errorMessage != nil,
                          isTruncated: model.isTruncated,
                          locationNotice: DataNotice.locationNotice(model, hidesScope: true)).isEmpty
    }

    var body: some View {
        VStack(alignment: .leading, spacing: Metrics.Space.two) {
            DataNotice(model: model, hidesScope: true)
            if let error = model.selectionError {
                ListScreenWarningCard(text: error)
            }
            if let extraMessage {
                ListScreenWarningCard(text: extraMessage)
            }
        }
    }
}

/// Kleine Warnkarte, z. B. wenn der Korb nicht gespeichert werden konnte.
struct ListScreenWarningCard: View {
    let text: String

    var body: some View {
        HStack(alignment: .firstTextBaseline, spacing: Metrics.Space.two) {
            Image(systemName: "exclamationmark.triangle")
                .font(.system(size: 14))
                .foregroundStyle(AppColors.warning)
                .accessibilityHidden(true)
            Text(text)
                .korbloText(.body)
                .foregroundStyle(AppColors.ink)
        }
        .padding(Metrics.Inset.row)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(AppColors.warningSoft, in: RoundedRectangle(cornerRadius: Metrics.Radius.medium, style: .continuous))
        .overlay {
            RoundedRectangle(cornerRadius: Metrics.Radius.medium, style: .continuous)
                .strokeBorder(AppColors.warningBorder, lineWidth: 1)
                .allowsHitTesting(false)
        }
        .accessibilityElement(children: .combine)
    }
}

extension View {
    /// Zeile einer Korb-`List` ohne System-Optik: kein Trenner, kein Zeilenhintergrund, Seitenrand 20 pt.
    /// Die Karten zeichnen sich selbst; die `List` bleibt nur wegen des Wischens zum Entfernen.
    func listScreenRow(top: CGFloat = 6, bottom: CGFloat = 6) -> some View {
        listRowInsets(EdgeInsets(top: top, leading: Metrics.page, bottom: bottom, trailing: Metrics.page))
            .listRowSeparator(.hidden)
            .listRowBackground(Color.clear)
    }

    /// Korb-`List` ohne System-Hintergrund und ohne Mindesthöhe der Zeilen.
    func listScreenList() -> some View {
        listStyle(.plain)
            .scrollContentBackground(.hidden)
            .environment(\.defaultMinListRowHeight, 1)
    }
}
