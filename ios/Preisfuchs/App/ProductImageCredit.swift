import PreisfuchsData
import PreisfuchsDomain
import SwiftUI

/// Bildnachweis klein unter dem großen Produktbild. Ohne Nachweis zeigt die Ansicht nichts.
struct ProductImageCredit: View {
    let product: GroceryProduct

    var body: some View {
        // KI-Bilder der Basics nennt die Seite „Datenquellen“, nicht das Produkt.
        // Neutrale Bilder ohne Marke (ohne Foto-Vorlage) sind von Korblo selbst.
        if product.imageURL != nil && !BasicProduct.isBasic(product) && product.imageAttribution == "Korblo" {
            Text("Bild: Korblo")
                .korbloText(11, relativeTo: .caption2)
                .foregroundStyle(AppColors.inkSecondary)
        } else if product.imageURL != nil && !BasicProduct.isBasic(product) {
            VStack(alignment: .leading, spacing: 2) {
                if let sourceURL = product.imageSourceURL {
                    // Als Link erkennbar, nicht in der Farbe des Nebentexts. Die Tippfläche ist 44 pt hoch,
                    // ragt aber nach außen, damit die Zeile klein bleibt.
                    Link(destination: sourceURL) {
                        Text("Bild: Open Food Facts")
                            .underline()
                            .foregroundStyle(AppColors.accent)
                            .frame(minHeight: Metrics.touch)
                            .contentShape(Rectangle())
                    }
                    .padding(.vertical, -14)
                    .accessibilityHint("Öffnet die Bildquelle im Browser")
                } else {
                    Text("Bild: Open Food Facts")
                }
                Text(licenseLine)
            }
            .korbloText(11, relativeTo: .caption2)
            .foregroundStyle(AppColors.inkSecondary)
        }
    }

    /// Lizenz und Urheber in einer Zeile („CC BY-SA 3.0 · kiliweb“).
    private var licenseLine: String {
        var parts = [product.imageLicense ?? "CC BY-SA 3.0"]
        if let attribution = product.imageAttribution, !attribution.isEmpty { parts.append(attribution) }
        return parts.joined(separator: " · ")
    }
}
