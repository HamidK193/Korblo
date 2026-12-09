import PreisfuchsDomain
import SwiftUI

struct FilterSheet: View {
    @Bindable var model: PriceListModel
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            Form {
                Group {
                    KorbloSection("Märkte · ohne Auswahl alle") {
                        ForEach(model.retailerOptions, id: \.id) { retailer in
                            Toggle(retailer.name, isOn: Binding(
                                get: { model.filters.retailers.contains(retailer.id) },
                                set: { selected in
                                    if selected { model.filters.retailers.insert(retailer.id) }
                                    else { model.filters.retailers.remove(retailer.id) }
                                }
                            ))
                        }
                    }
                    KorbloSection("Sortierung") {
                        Picker("Sortieren nach", selection: $model.filters.sort) {
                            ForEach(model.sortOptions, id: \.self) { Text($0.rawValue).tag($0) }
                        }
                        Text(model.hasStoreDistances
                            ? "„Empfohlen“ behält die Reihenfolge der Suche. Grundpreise werden nur innerhalb derselben Einheit sortiert. „Entfernung“: nächste Filiale des Markts mit dem gezeigten Preis zuerst."
                            : "„Empfohlen“ behält die Reihenfolge der Suche. Grundpreise werden nur innerhalb derselben Einheit sortiert. „Entfernung“ gibt es mit Standort und Filialen im Umkreis.")
                            .font(.caption).foregroundStyle(AppColors.inkSecondary)
                    }
                    KorbloSection("Produkte") {
                        Toggle("Nur Basics", isOn: $model.filters.basicsOnly)
                        Toggle("Nur Angebote", isOn: $model.filters.offersOnly)
                        Toggle("Bio", isOn: $model.filters.organicOnly)
                        Toggle("Eigenmarke", isOn: $model.filters.privateLabelOnly)
                        Toggle("Höchstens 14 Tage alt", isOn: $model.filters.recentOnly)
                        Text("Nur Angebote: Aktionspreis laut Quelle oder Streichpreis. Bio: Bio-Siegel aus den Produktdaten oder das Wort „Bio“ in Name oder Marke. Eigenmarken benötigen eine Kennzeichnung der Quelle. Höchstens 14 Tage alt: ältere Beobachtungen zählen nicht. Fehlende Angaben werden nicht ergänzt.")
                            .font(.caption).foregroundStyle(AppColors.inkSecondary)
                    }
                    Button("Filter zurücksetzen") { model.filters = CatalogFilters() }
                }
                .listRowBackground(AppColors.card)
            }
            .korbloScreen()
            .navigationTitle("Filter")
            .toolbar {
                ToolbarItem(placement: .confirmationAction) {
                    Button(Self.resultsTitle(count: model.filteredProducts.count)) { dismiss() }
                }
            }
        }
        .presentationDetents([.medium, .large])
    }

    /// „1 Ergebnis zeigen“, sonst „3 Ergebnisse zeigen“.
    static func resultsTitle(count: Int) -> String {
        count == 1 ? "1 Ergebnis zeigen" : "\(count) Ergebnisse zeigen"
    }
}
