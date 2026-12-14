import PreisfuchsDomain
import SwiftUI

/// Produkt-Scanner (Startseite, Suchfeld): scannt den Strichcode einer Verpackung, schließt sein Blatt und
/// öffnet danach die Suche mit dem Barcode. Die Suche findet den Artikel über den Katalog.
struct ProductScannerSheet: View {
    let model: PriceListModel
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            VStack(spacing: 0) {
                explanation
                BarcodeScannerPanel(purpose: .productSearch, onFallback: { close(with: nil) }, onCode: { code in
                    close(with: code)
                })
            }
            .korbloScreen()
            .navigationTitle("Produkt scannen")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Abbrechen") { dismiss() }
                        .accessibilityIdentifier("scanner.cancel")
                }
            }
        }
    }

    private var explanation: some View {
        VStack(spacing: Metrics.Space.one) {
            Text("Halte die Kamera auf den Strichcode einer Verpackung. Korblo sucht den Artikel im Katalog.")
                .korbloText(14, relativeTo: .subheadline)
                .foregroundStyle(AppColors.ink)
            if !model.canBrowseCatalog {
                Text("Mit Demo-Daten kennt die Suche keine Barcodes.")
                    .korbloText(12, relativeTo: .caption)
                    .foregroundStyle(AppColors.inkSecondary)
            }
        }
        .multilineTextAlignment(.center)
        .frame(maxWidth: .infinity)
        .padding(.horizontal, Metrics.page)
        .padding(.vertical, Metrics.Space.three)
        .accessibilityElement(children: .combine)
        .accessibilityIdentifier("scanner.hint")
    }

    /// Erst das Blatt schließen, dann die Suche öffnen: Die Produktseite hängt als Blatt am `TabView` und
    /// darf nicht aufgehen, solange dieses Blatt noch steht. `code == nil`: Suche ohne Barcode (nach Namen).
    private func close(with code: String?) {
        let target = model
        dismiss()
        Task { @MainActor in
            try? await Task.sleep(for: .milliseconds(Self.dismissDelayMilliseconds))
            Self.openSearch(for: code, in: target)
        }
    }

    /// Dauer, bis das Blatt geschlossen ist.
    private static let dismissDelayMilliseconds = 400

    /// Öffnet die Suche; mit Barcode ohne Filter und Kategorie, weil der Katalog eine GTIN nur so findet.
    /// Gibt es zum Barcode nur einen Artikel ohne Preis, öffnet die Suche gleich seine Produktseite.
    static func openSearch(for code: String?, in model: PriceListModel) {
        if let code {
            model.clearCatalogCategory()
            model.filters = CatalogFilters()
            model.searchText = code
            model.scannedCode = code
        }
        model.selectedTab = .search
    }
}
