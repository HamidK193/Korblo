import PreisfuchsData
import PreisfuchsDomain
import StoreKit
import SwiftUI
import UIKit

/// Ansicht „Einkauf“ im Korb (docs/UX_V3_EINFACH.md „Korb“, docs/LISTE_PLAN.md): oben die Ergebnis-Karte mit dem
/// günstigsten Laden, zwei Alternativen und „Einkaufen“, darunter die schlichte Artikelliste. Korb, Marktvergleich
/// und Einkaufsmodus lesen denselben Einkaufsplan (`model.listPlan`). Der Inhalt ist eine `List` ohne System-Optik
/// (`listScreenRow`), damit Wischen zum Entfernen nativ bleibt.
struct ShoppingScreen: View {
    let model: PriceListModel
    @Environment(\.requestReview) private var requestReview
    @State private var showingShoppingMode = false
    @State private var editing: GroceryProduct?
    /// Zeitpunkt, zu dem der Einkaufsmodus nach einem abgeschlossenen Einkauf zuging und gefragt werden darf.
    @State private var reviewDue: Date?
    /// „Rückgängig“ nach „Korb leeren“; bleibt auch im leeren Korb sichtbar.
    @State private var undo: UndoOffer?

    var body: some View {
        Group {
            if let plan = model.listPlan {
                planList(plan)
            } else {
                emptyState
            }
        }
        .undoBar($undo)
        // Ganzer Bildschirm: Im Markt soll ein Wischen den Einkaufsmodus nicht schließen.
        .fullScreenCover(isPresented: $showingShoppingMode) {
            ShoppingModeScreen(model: model, onClosed: { finished in shoppingModeClosed(finished: finished) })
        }
        .task(id: reviewDue) { await askForReview() }
        // „Einkaufen“ auf Start: gleich in den Einkaufsmodus, sobald der Korb sichtbar ist.
        .task(id: model.requestsShoppingMode) {
            guard model.requestsShoppingMode else { return }
            model.requestsShoppingMode = false
            if model.listPlan != nil { showingShoppingMode = true }
        }
        .sheet(item: $editing) { product in
            ListItemSheet(model: model, product: product)
                // Bei großer Schrift ganz aufziehbar, damit das Entfernen erreichbar bleibt.
                .presentationDetents([.medium, .large])
                .presentationDragIndicator(.visible)
        }
    }

    // MARK: Bitte um Bewertung (Auftrag A5, docs/MARKETING.md)

    /// Der Einkaufsmodus ist zu. War der Einkauf abgeschlossen, zählt er einmal; ab dem zweiten darf die App
    /// um eine Bewertung bitten, höchstens dreimal in zwölf Monaten (`ReviewPrompt`).
    private func shoppingModeClosed(finished: Bool) {
        guard finished else { return }
        let store = ReviewPromptStore()
        store.recordTrip()
        if store.shouldAsk() { reviewDue = .now }
    }

    /// Löst die Abfrage des Systems aus, sobald der Korb wieder ruhig steht. Kein eigener Dialog davor; nicht
    /// über einem Blatt, nicht im Hintergrund und nicht mehr, wenn man den Korb inzwischen verlassen hatte.
    private func askForReview() async {
        guard let due = reviewDue else { return }
        try? await Task.sleep(for: .seconds(1))
        guard !Task.isCancelled else { return }
        reviewDue = nil
        let store = ReviewPromptStore()
        guard Date.now.timeIntervalSince(due) < 5, !showingShoppingMode, editing == nil,
              UIApplication.shared.applicationState == .active, store.shouldAsk() else { return }
        store.recordRequest()
        requestReview()
    }

    // MARK: Korb mit Artikeln

    private func planList(_ plan: ListPlan) -> some View {
        let notices = ListScreenNotices(model: model, extraMessage: model.shoppingProgress.message)
        return List {
            if !notices.isEmpty {
                notices.listScreenRow()
            }
            planRows(plan)
            articleHeader(count: plan.items.count)
                .listScreenRow(top: Metrics.Space.three, bottom: 0)
            ForEach(plan.items) { item in
                row(item, plan: plan)
            }
            addArticleButton
                .listScreenRow(top: Metrics.Space.one)
            Text(footnote)
                .korbloText(.body)
                .foregroundStyle(AppColors.inkSecondary)
                .listScreenRow(bottom: Metrics.Space.five)
        }
        .listScreenList()
    }

    /// Der Einkaufsplan: beim ersten Laden ein ruhiger Platzhalter, sonst die Ergebnis-Karte. Der Tipp „zwei
    /// Märkte“ steht als Alternative in der Karte.
    @ViewBuilder
    private func planRows(_ plan: ListPlan) -> some View {
        if model.isLoading && model.products.isEmpty {
            loadingCard.listScreenRow()
        } else {
            ListAnswerCard(plan: plan) {
                showingShoppingMode = true
            } choose: { choice in
                model.shoppingProgress.setPlanChoice(choice)
            } resetChoice: {
                model.shoppingProgress.setPlanChoice(.auto)
            }
            .listScreenRow()
        }
    }

    private var loadingCard: some View {
        HStack(spacing: Metrics.Space.three) {
            ProgressView().tint(AppColors.ink)
            Text("Preise werden geladen …")
                .korbloText(.body)
                .foregroundStyle(AppColors.ink)
        }
        .padding(.vertical, Metrics.Inset.card)
        .padding(.horizontal, 18)
        .frame(maxWidth: .infinity, alignment: .leading)
        .korbloSurface(radius: Metrics.Radius.xl, fill: AppColors.butter)
        .accessibilityElement(children: .combine)
    }

    /// Direkt über dem ersten Artikel: links „4 Artikel“ (verschiedene Artikel, nicht Packungen), rechts
    /// „Korb leeren“ ohne Rückfrage, danach kurz „Rückgängig“ (Festlegung 13.12.2026 für alle Plattformen).
    /// „Korb teilen“ steht oben im Kopf (`ListScreen`).
    private func articleHeader(count: Int) -> some View {
        HStack(alignment: .center, spacing: Metrics.Space.two) {
            SectionHeader(title: Wording.articleCount(count))
            Button(action: clearBasket) {
                Label(Wording.clearBasket, systemImage: "trash")
                    .korbloText(14, .heavy, relativeTo: .subheadline)
                    .foregroundStyle(AppColors.accent)
                    .frame(minHeight: Metrics.touch)
                    .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityHint(Wording.clearBasketHint)
            .accessibilityIdentifier("list.clear")
        }
    }

    private func clearBasket() {
        guard let cleared = model.clearShopping() else { return }
        let model = model
        undo = UndoOffer(message: Wording.basketCleared, undoLabel: Wording.restoreBasket) {
            model.restoreShopping(cleared)
        }
    }

    /// Zeile mit Wischen zum Entfernen; Tippen öffnet Menge, Preise und Entfernen (`ListItemSheet`).
    private func row(_ item: ListPlan.Item, plan: ListPlan) -> some View {
        ListItemRow(item: item, plan: plan, progress: model.shoppingProgress, open: {
            editing = item.product
        }, onQuantity: { quantity in
            model.setShoppingQuantity(quantity, for: item.id)
        }, onRemove: {
            model.removeFromShopping(item.product)
        })
        .listScreenRow(top: Metrics.Space.one, bottom: Metrics.Space.one)
        .swipeActions(edge: .trailing, allowsFullSwipe: true) {
            Button(role: .destructive) {
                model.removeFromShopping(item.product)
            } label: {
                Label(Wording.removeFromBasket, systemImage: "trash")
            }
            .tint(AppColors.action)
        }
    }

    private var addArticleButton: some View {
        Button {
            model.selectedTab = .search
        } label: {
            Label("Artikel hinzufügen", systemImage: "plus")
                .korbloText(14, .heavy, relativeTo: .subheadline)
                .foregroundStyle(AppColors.accent)
                .frame(maxWidth: .infinity, minHeight: Metrics.touch, alignment: .leading)
                .padding(.horizontal, Metrics.Space.three)
                .overlay {
                    RoundedRectangle(cornerRadius: Metrics.Radius.row, style: .continuous)
                        .strokeBorder(AppColors.border, style: StrokeStyle(lineWidth: 1.5, dash: [5]))
                }
                .contentShape(RoundedRectangle(cornerRadius: Metrics.Radius.row, style: .continuous))
        }
        .buttonStyle(.plain)
        .accessibilityIdentifier("list.addArticle")
    }

    /// Summen sind Beobachtungen, keine Garantie (AGENTS.md); kurz, weil die Daten an den Preisen stehen.
    private var footnote: String {
        (model.origin == .demo ? "Einige Preise sind Beispielpreise zum Testen. " : "")
            + "Summen sind Schätzungen aus Preisbeobachtungen. Im Markt kann der Preis abweichen."
    }

    // MARK: Leerer Korb

    private var emptyState: some View {
        let notices = ListScreenNotices(model: model, extraMessage: model.shoppingProgress.message)
        let favorites = model.favoriteProducts
        return ScrollView {
            VStack(alignment: .leading, spacing: Metrics.Space.four) {
                if !notices.isEmpty {
                    notices.padding(.horizontal, Metrics.page)
                }
                KorbloEmptyState(Wording.basketEmptyTitle, text: Wording.basketEmptyText, systemImage: "basket") {
                    Button(Wording.findProducts) { model.selectedTab = .search }
                        .buttonStyle(.korbloPrimaryCompact)
                        .padding(.top, Metrics.Space.one)
                        .accessibilityIdentifier("basket.empty.findProducts")
                }
                .padding(.horizontal, Metrics.page)
                // Wie die Vorschläge der Android-App: Favoriten lassen sich gleich mit dem Plus hineinlegen.
                if !favorites.isEmpty {
                    SectionHeader(title: "Aus deinen Favoriten")
                        .padding(.horizontal, Metrics.page)
                    ProductRail(model: model, products: favorites)
                }
            }
            .padding(.top, Metrics.Space.two)
            .padding(.bottom, Metrics.Space.five)
            .frame(maxWidth: .infinity)
        }
    }
}

/// Eine Zeile des Korbs, schlicht nach UX v3: Bild, Name mit Packung, rechts die Zeilensumme in Fredoka mit dem
/// Datum der Beobachtung und die Menge mit Minus und Plus. Der Markt steht nur da, wenn es einen Anlass gibt
/// (Aufteilung auf mehrere Märkte, kein Preis im Plan-Markt). Tippen öffnet Menge, Preise und Entfernen.
/// Abgehakt wird im Einkaufsmodus; hier erscheinen Erledigte durchgestrichen und gedämpft.
struct ListItemRow: View {
    let item: ListPlan.Item
    let plan: ListPlan
    let progress: ShoppingProgressStore
    let open: () -> Void
    /// Neue Menge aus Minus und Plus; ohne Angabe schreibt die Zeile die Menge direkt in `progress`.
    var onQuantity: ((Int) -> Void)? = nil
    /// Nimmt den Artikel aus dem Korb (Papierkorb statt Minus bei Menge 1).
    var onRemove: (() -> Void)? = nil
    @Environment(\.dynamicTypeSize) private var dynamicTypeSize

    private var product: GroceryProduct { item.product }
    private var checked: Bool { progress.isChecked(product.id) }
    private var dated: PriceObservation? { item.observation ?? item.elsewhere }

    /// Was VoiceOver zum Preis liest: Markt und bei mehreren Packungen der Einzelpreis.
    private var detail: String {
        if let observation = item.observation {
            let store = plan.name(of: observation.normalizedRetailer)
            return item.quantity > 1 ? "\(store) · je \(PriceFormatting.euro(observation.price))" : store
        }
        if let elsewhere = item.elsewhere {
            let here = plan.mode == .store ? plan.storeIDs.first.map { "Bei \(plan.name(of: $0)) kein Preis" } : nil
            return "\(here ?? "Kein Preis") · \(plan.name(of: elsewhere.normalizedRetailer)) \(PriceFormatting.euro(elsewhere.price))"
        }
        return "Noch keine Preisbeobachtung"
    }

    /// Sichtbar nur mit Anlass: der Markt bei Aufteilung, sonst nur fehlende Preise.
    private var visibleDetail: String? {
        if item.observation != nil { return plan.mode == .split ? detail : nil }
        return detail
    }

    private var spokenLabel: String {
        var parts = ["\(item.quantity) × \(ProductTile.title(for: product))", detail]
        if let total = item.lineTotal { parts.append(PriceFormatting.euro(total)) }
        if let dated { parts.append(ObservedDate.accessibilityText(for: dated)) }
        return parts.joined(separator: ", ")
    }

    var body: some View {
        let stacked = dynamicTypeSize.prefersStackedLayout
        let layout = stacked
            ? AnyLayout(VStackLayout(alignment: .leading, spacing: Metrics.Space.two))
            : AnyLayout(HStackLayout(alignment: .top, spacing: Metrics.Space.two))
        layout {
            Button(action: open) { summary }
                .buttonStyle(.plain)
                .accessibilityIdentifier("product.open.\(product.id)")
                .accessibilityLabel(spokenLabel)
                .accessibilityValue(checked ? "abgehakt" : "")
                .accessibilityHint("Menge ändern, Preise ansehen oder entfernen")
            VStack(alignment: .trailing, spacing: 6) {
                priceColumn
                ListQuantityStepper(productID: product.id, productName: product.name, quantity: item.quantity,
                                    remove: onRemove) { quantity in
                    setQuantity(quantity)
                }
            }
            .frame(maxWidth: stacked ? .infinity : nil, alignment: .trailing)
        }
        .padding(10)
        .korbloSurface(radius: Metrics.Radius.row)
    }

    private func setQuantity(_ quantity: Int) {
        if let onQuantity {
            onQuantity(quantity)
        } else {
            progress.setQuantity(quantity, for: product.id)
        }
    }

    private var summary: some View {
        HStack(alignment: .top, spacing: Metrics.Space.three) {
            ProductImage(url: product.imageURL, category: product.category, size: 44)
                .opacity(checked ? 0.55 : 1)
            VStack(alignment: .leading, spacing: 2) {
                Text(product.name)
                    .strikethrough(checked)
                    .korbloText(.label)
                    .foregroundStyle(checked ? AppColors.inkSecondary : AppColors.ink)
                    .lineLimit(dynamicTypeSize.prefersStackedLayout ? nil : 2)
                if !product.packageSize.isEmpty {
                    Text(product.packageSize)
                        .korbloText(.body)
                        .foregroundStyle(AppColors.inkSecondary)
                }
                if let visibleDetail {
                    Text(visibleDetail)
                        .korbloText(item.observation == nil ? .label : .body)
                        .foregroundStyle(item.observation == nil ? AppColors.warning : AppColors.inkSecondary)
                }
            }
            .multilineTextAlignment(.leading)
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        .frame(minHeight: Metrics.touch, alignment: .top)
        .contentShape(Rectangle())
    }

    /// Zeilensumme und darunter nur das Datum (AGENTS.md). VoiceOver liest beides am Knopf der Zeile.
    private var priceColumn: some View {
        VStack(alignment: .trailing, spacing: 2) {
            Text(item.lineTotal.map { PriceFormatting.euro($0) } ?? "–")
                .font(.display(18, relativeTo: .headline))
                .foregroundStyle(item.lineTotal == nil || checked ? AppColors.inkSecondary : AppColors.ink)
            if let dated {
                ObservedDate(observation: dated)
            }
        }
        .fixedSize()
        .contentShape(Rectangle())
        .onTapGesture(perform: open)
        .accessibilityHidden(true)
    }
}

/// Menge mit Minus und Plus als flache Pille. Jede Tippfläche ist 44 pt groß; ist die Pille niedriger,
/// ragen die Tippflächen oben und unten über sie hinaus. Die Menge bleibt zwischen 1 und 99. Bei Menge 1
/// wird das Minus zum Papierkorb und nimmt den Artikel aus dem Korb, wie in der Android-App und im Web.
struct ListQuantityStepper: View {
    let productID: String
    /// Name des Artikels für VoiceOver („Butter: Menge erhöhen“).
    let productName: String
    let quantity: Int
    /// Sichtbare Höhe der Pille.
    var height: CGFloat = 32
    /// Nimmt den Artikel aus dem Korb. Ohne Angabe bleibt das Minus bei Menge 1 ausgegraut.
    var remove: (() -> Void)? = nil
    let setQuantity: (Int) -> Void

    var body: some View {
        HStack(spacing: 0) {
            if quantity <= 1, let remove {
                stepButton(systemImage: "trash", label: Wording.removeFromBasket,
                           identifier: "list.quantity.minus.\(productID)", enabled: true, action: remove)
            } else {
                stepButton(systemImage: "minus", label: "Menge verringern",
                           identifier: "list.quantity.minus.\(productID)", enabled: quantity > 1) {
                    setQuantity(quantity - 1)
                }
            }
            Text(verbatim: "\(quantity)")
                .font(.display(16, relativeTo: .subheadline))
                .foregroundStyle(AppColors.ink)
                .frame(minWidth: 22)
                .accessibilityLabel(Text(verbatim: "Menge \(quantity)"))
                .accessibilityIdentifier("list.quantity.value.\(productID)")
            stepButton(systemImage: "plus", label: "Menge erhöhen", identifier: "list.quantity.plus.\(productID)",
                       enabled: quantity < ListShareLink.maxQuantity) {
                setQuantity(quantity + 1)
            }
        }
        .padding(.vertical, -(Metrics.touch - height) / 2)
        .background(AppColors.tile, in: Capsule())
    }

    private func stepButton(systemImage: String, label: String, identifier: String, enabled: Bool,
                            action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Image(systemName: systemImage)
                .font(.system(size: 14, weight: .bold))
                .foregroundStyle(enabled ? AppColors.ink : AppColors.chevron)
                .frame(width: Metrics.touch, height: Metrics.touch)
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .disabled(!enabled)
        .accessibilityLabel(Text(verbatim: "\(productName): \(label)"))
        .accessibilityIdentifier(identifier)
    }
}
