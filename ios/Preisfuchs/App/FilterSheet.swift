import PreisfuchsDomain
import SwiftUI

/// Filter der Suche im Aussehen von `mobile/src/components/search-filter-sheet.tsx`: Sortierung, Märkte,
/// Kategorie und Eigenschaften als Gruppen; unten fest der Knopf mit der Trefferzahl und „Zurücksetzen“.
struct FilterSheet: View {
    @Bindable var model: PriceListModel
    @Environment(\.dismiss) private var dismiss
    @Environment(\.appLanguage) private var language

    /// „Höchstens 14 Tage alt“ (auch als Chip in der Suche).
    static func recentTitle(in language: AppLanguage) -> String {
        language.text("Höchstens %lld Tage alt", fallback: "Höchstens %lld Tage alt", CatalogFilters.recentMaxAgeDays)
    }
    private static let allCategories = "Alle Kategorien"

    private let marketColumns = [
        GridItem(.flexible(), spacing: Metrics.Space.two),
        GridItem(.flexible(), spacing: Metrics.Space.two)
    ]

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: Metrics.Space.five) {
                    sortGroup
                    if !model.retailerOptions.isEmpty {
                        marketGroup
                    }
                    if !model.categories.isEmpty {
                        categoryGroup
                    }
                    propertyGroup
                }
                .padding(.horizontal, Metrics.page)
                .padding(.vertical, Metrics.Space.four)
            }
            .korbloScreen()
            .navigationTitle("Filter")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Schließen") { dismiss() }
                        .accessibilityIdentifier("filter.close")
                }
            }
            .safeAreaInset(edge: .bottom, spacing: 0) { footer }
        }
        .presentationDragIndicator(.visible)
    }

    /// „1 Ergebnis zeigen“, sonst „3 Ergebnisse zeigen“.
    static func resultsTitle(count: Int) -> String {
        count == 1 ? "1 Ergebnis zeigen" : "\(count) Ergebnisse zeigen"
    }

    private var hasActiveFilters: Bool {
        model.filters != CatalogFilters() || model.catalogCategory != nil
    }

    // MARK: Sortierung

    private var sortGroup: some View {
        let options = model.sortOptions
        let note: String? = model.hasStoreDistances ? nil : "„Entfernung“ gibt es mit Standort und Filialen im Umkreis."
        return KorbloGroup("Sortierung", footer: note) {
            ForEach(Array(options.enumerated()), id: \.element) { index, option in
                sortRow(option, divider: index < options.count - 1)
            }
        }
    }

    private func sortRow(_ option: CatalogSort, divider: Bool) -> some View {
        let selected = model.filters.sort == option
        return Button {
            model.filters.sort = option
        } label: {
            KorbloRow(option.rawValue, subtitle: Self.hint(for: option), divider: divider) {
                Image(systemName: "checkmark")
                    .font(.system(size: 15, weight: .bold))
                    .foregroundStyle(AppColors.action)
                    .opacity(selected ? 1 : 0)
                    .accessibilityHidden(true)
            }
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(selected ? .isSelected : [])
        .accessibilityIdentifier("filter.sort.\(option.rawValue)")
    }

    private static func hint(for sort: CatalogSort) -> String {
        switch sort {
        case .recommended: return "Reihenfolge der Suche"
        case .price: return "Günstigster Packungspreis zuerst"
        case .unitPrice: return "Preis je kg, l oder Stück, nur innerhalb derselben Einheit"
        case .discount: return "Größter Abstand zum Streichpreis zuerst"
        case .newest: return "Zuletzt beobachtete Preise zuerst"
        case .distance: return "Nächste Filiale mit dem gezeigten Preis zuerst"
        }
    }

    // MARK: Märkte

    private var marketGroup: some View {
        KorbloGroup("Märkte", footer: "Ohne Auswahl zählen alle Märkte.") {
            LazyVGrid(columns: marketColumns, spacing: Metrics.Space.two) {
                ForEach(model.retailerOptions, id: \.id) { retailer in
                    marketButton(id: retailer.id, name: retailer.name)
                }
            }
            .padding(Metrics.Inset.compact)
        }
    }

    private func marketButton(id: String, name: String) -> some View {
        let selected = model.filters.retailers.contains(id)
        let shape = RoundedRectangle(cornerRadius: Metrics.Radius.medium, style: .continuous)
        return Button {
            if selected {
                model.filters.retailers.remove(id)
            } else {
                model.filters.retailers.insert(id)
            }
        } label: {
            HStack(spacing: Metrics.Space.two) {
                StoreBadge(retailer: Chains.chain(id: id) == nil ? name : id, size: 28)
                Text(name)
                    .korbloText(.label)
                    .foregroundStyle(AppColors.ink)
                    .lineLimit(1)
                    .minimumScaleFactor(0.8)
                Spacer(minLength: 0)
                Image(systemName: selected ? "checkmark.circle.fill" : "circle")
                    .font(.system(size: 18, weight: .semibold))
                    .foregroundStyle(selected ? AppColors.action : AppColors.chevron)
                    .accessibilityHidden(true)
            }
            .padding(.horizontal, Metrics.Inset.compact)
            .frame(maxWidth: .infinity, minHeight: Metrics.touch + 4)
            .background(selected ? AppColors.butter : AppColors.paper, in: shape)
            .overlay { shape.strokeBorder(selected ? AppColors.accent : AppColors.border, lineWidth: 1) }
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(name)
        .accessibilityAddTraits(selected ? .isSelected : [])
        .accessibilityIdentifier("filter.market.\(id)")
    }

    // MARK: Kategorie

    private var categoryGroup: some View {
        let current = model.catalogCategory.map { CategoryStyle.title(for: $0, language: language) }
            ?? language.text(Self.allCategories)
        return KorbloGroup("Kategorie") {
            Menu {
                Picker("Kategorie", selection: categoryBinding) {
                    Text(LocalizedStringKey(Self.allCategories)).tag(String?.none)
                    ForEach(model.categories, id: \.self) { category in
                        Text(CategoryStyle.title(for: category, language: language)).tag(String?.some(category))
                    }
                }
            } label: {
                KorbloRow(current, systemImage: "square.grid.2x2", tint: AppColors.tintGray, chevron: true,
                          divider: false)
            }
            .accessibilityLabel("Kategorie: \(current)")
            .accessibilityIdentifier("filter.category")
        }
    }

    private var categoryBinding: Binding<String?> {
        Binding(get: { model.catalogCategory }, set: { model.setCatalogCategory($0) })
    }

    // MARK: Eigenschaften

    private var propertyGroup: some View {
        KorbloGroup("Eigenschaften", footer: "Fehlende Angaben der Quellen werden nicht ergänzt.") {
            toggleRow("Nur Angebote", hint: "Aktionspreis laut Quelle oder Streichpreis",
                      isOn: $model.filters.offersOnly, id: "filter.offersOnly")
            toggleRow("Nur Basics", hint: "Fasst alle Marken eines Produkts zusammen",
                      isOn: $model.filters.basicsOnly, id: "search.basicsOnly")
            toggleRow("Bio", hint: "Bio-Siegel oder das Wort „Bio“ in Name oder Marke",
                      isOn: $model.filters.organicOnly, id: "filter.organicOnly")
            toggleRow("Eigenmarke", hint: "Nur mit Kennzeichnung der Quelle",
                      isOn: $model.filters.privateLabelOnly, id: "filter.privateLabelOnly")
            toggleRow(Self.recentTitle(in: language), hint: "Ältere Beobachtungen zählen nicht",
                      isOn: $model.filters.recentOnly, id: "filter.recentOnly", divider: false)
        }
    }

    private func toggleRow(_ title: String, hint: String, isOn: Binding<Bool>, id: String,
                           divider: Bool = true) -> some View {
        Toggle(isOn: isOn) {
            VStack(alignment: .leading, spacing: 2) {
                Text(LocalizedStringKey(title))
                    .korbloText(.label)
                    .foregroundStyle(AppColors.ink)
                Text(LocalizedStringKey(hint))
                    .korbloText(.body)
                    .foregroundStyle(AppColors.inkSecondary)
            }
        }
        .tint(AppColors.action)
        .padding(.horizontal, Metrics.Inset.card)
        .padding(.vertical, Metrics.Inset.compact)
        .frame(minHeight: 56)
        .overlay(alignment: .bottom) {
            if divider {
                Rectangle()
                    .fill(AppColors.border)
                    .frame(height: 1)
                    .padding(.leading, Metrics.Inset.card)
            }
        }
        .accessibilityIdentifier(id)
    }

    // MARK: Fuß

    private var footer: some View {
        let count = model.filteredProducts.count
        let title = count == 1 ? language.text(Self.resultsTitle(count: count))
            : language.text("%lld Ergebnisse zeigen", fallback: "%lld Ergebnisse zeigen", count)
        return VStack(spacing: Metrics.Space.one) {
            // „Nur Basics“ zeigt Produkttypen statt Artikel; deren Zahl kennt nur die Suche.
            Button(model.filters.basicsOnly ? language.text("Basics zeigen") : title) {
                dismiss()
            }
                .buttonStyle(.korbloPrimary)
                .accessibilityIdentifier("filter.apply")
            Button {
                model.filters = CatalogFilters()
                model.clearCatalogCategory()
            } label: {
                Text("Zurücksetzen")
                    .korbloText(.label)
                    .foregroundStyle(hasActiveFilters ? AppColors.ink : AppColors.inkSecondary)
                    .frame(maxWidth: .infinity, minHeight: Metrics.touch)
                    .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .disabled(!hasActiveFilters)
            .accessibilityIdentifier("filter.reset")
        }
        .padding(.horizontal, Metrics.page)
        .padding(.top, Metrics.Space.three)
        .padding(.bottom, Metrics.Space.one)
        .background(AppColors.paper)
        .overlay(alignment: .top) {
            Rectangle().fill(AppColors.border).frame(height: 1)
        }
    }
}
