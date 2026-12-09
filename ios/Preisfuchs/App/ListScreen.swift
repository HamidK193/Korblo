import PreisfuchsDomain
import SwiftUI

struct ListScreen: View {
    let model: PriceListModel
    @State private var selection = Selection.shopping

    private enum Selection: String, CaseIterable, Hashable {
        case shopping = "Einkauf", favorites = "Favoriten"
    }

    var body: some View {
        VStack(spacing: 0) {
            if let error = model.selectionError {
                Text(error).font(.footnote).foregroundStyle(AppColors.accent).padding()
            }
            Picker("Liste auswählen", selection: $selection) {
                ForEach(Selection.allCases, id: \.self) { Text($0.rawValue).tag($0) }
            }
            .pickerStyle(.segmented)
            .padding(.horizontal)
            .padding(.vertical, 10)
            if selection == .shopping {
                ShoppingScreen(model: model)
            } else {
                FavoritesScreen(model: model)
            }
        }
        .korbloScreen()
        .navigationTitle("Liste")
        .toolbar {
            ToolbarItem(placement: .topBarTrailing) {
                // Gleicher Link wie Web und Android: öffnet die Liste in der Web-App, ohne Konto.
                if selection == .shopping, let shareURL {
                    ShareLink(item: shareURL, subject: Text("Liste von Korblo"), message: Text("Meine Liste bei Korblo")) {
                        Label("Liste teilen", systemImage: "square.and.arrow.up")
                    }
                    .accessibilityIdentifier("list.share")
                }
            }
        }
    }

    /// https://korblo.de/app/?cart=<id>:<menge>,… mit den Mengen der Liste; nil ohne teilbaren Artikel.
    private var shareURL: URL? {
        ListShareLink.url(items: model.shoppingProducts.map { product in
            (id: product.id, quantity: model.shoppingProgress.quantity(for: product.id))
        })
    }
}
