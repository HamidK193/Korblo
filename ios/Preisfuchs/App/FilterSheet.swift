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
                            ForEach(CatalogSort.allCases, id: \.self) { Text($0.rawValue).tag($0) }
                        }
                        Text("„Empfohlen“ behält die Reihenfolge der Suche. Grundpreise werden nur innerhalb derselben Einheit sortiert. Entfernungen sind in diesem App-Datenpfad noch nicht angebunden.")
                            .font(.caption).foregroundStyle(AppColors.inkSecondary)
                    }
                    KorbloSection("Produkte") {
                        Toggle("Nur Basics", isOn: $model.filters.basicsOnly)
                        Toggle("Nur Angebote", isOn: $model.filters.offersOnly)
                        Toggle("Bio", isOn: $model.filters.organicOnly)
                        Toggle("Eigenmarke", isOn: $model.filters.privateLabelOnly)
                        Text("Nur Angebote: Aktionspreis laut Quelle oder Streichpreis. Bio: das Wort „Bio“ in Name oder Marke. Eigenmarken benötigen eine Kennzeichnung der Quelle. Fehlende Angaben werden nicht ergänzt.")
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
