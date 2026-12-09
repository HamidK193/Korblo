import PreisfuchsData
import PreisfuchsDomain
import SwiftUI

struct ProductImageCredit: View {
    let product: GroceryProduct

    var body: some View {
        // KI-Bilder der Basics nennt die Seite „Datenquellen“, nicht das Produkt.
        // Neutrale Bilder ohne Marke (ohne Foto-Vorlage) sind von Korblo selbst.
        if product.imageURL != nil && !BasicProduct.isBasic(product) && product.imageAttribution == "Korblo" {
            Text("Bild: Korblo")
                .font(.caption)
                .foregroundStyle(AppColors.inkSecondary)
        } else if product.imageURL != nil && !BasicProduct.isBasic(product) {
            VStack(alignment: .leading, spacing: 3) {
                if let sourceURL = product.imageSourceURL {
                    // Als Link erkennbar, nicht in der Farbe des Nebentexts.
                    Link("Bild: Open Food Facts", destination: sourceURL)
                        .foregroundStyle(AppColors.accent)
                } else {
                    Text("Bild: Open Food Facts")
                }
                Text(product.imageLicense ?? "CC BY-SA 3.0")
                if let attribution = product.imageAttribution, !attribution.isEmpty {
                    Text(attribution)
                }
            }
            .font(.caption)
            .foregroundStyle(AppColors.inkSecondary)
        }
    }
}
