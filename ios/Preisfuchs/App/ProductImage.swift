import PreisfuchsData
import PreisfuchsDomain
import SwiftUI
import UIKit

@MainActor
struct ProductImage: View {
    let url: URL?
    let category: String
    var size: CGFloat = 72

    var body: some View {
        let basicType = BasicProduct.basicType(fromImageURL: url)
        let kiImage = basicType.flatMap { BasicImage.image(for: $0) }
        Group {
            if let kiImage {
                Image(uiImage: kiImage).resizable().scaledToFit()
            } else if basicType != nil {
                // Basic ohne freigegebenes KI-Bild: Kategoriesymbol, nie ein Netzaufruf.
                placeholder
            } else if let url, let cached = ProductImageCache.shared.image(for: url) {
                cached.resizable().scaledToFit()
            } else if let url {
                AsyncImage(url: url) { phase in
                    if case .success(let image) = phase {
                        image.resizable().scaledToFit()
                            .onAppear { ProductImageCache.shared.insert(image, for: url) }
                    } else {
                        placeholder
                    }
                }
            } else {
                placeholder
            }
        }
        .frame(width: size, height: size)
        .background(AppColors.inkSecondary.opacity(0.07), in: RoundedRectangle(cornerRadius: 12))
        // Gleiche Rundung wie der Grund: helle KI-Bilder zeigen sonst eckige Flächen im Dunkelmodus.
        .clipShape(RoundedRectangle(cornerRadius: 12))
        // KI-Bilder tragen kein sichtbares Kennzeichen; der Hinweis steht im Screenreader-Label
        // und auf der Seite „Datenquellen“ (Betreiberentscheidung 08.12.2026).
        .accessibilityHidden(!isAIImage(kiImage))
        .accessibilityLabel(isAIImage(kiImage) ? BasicImage.accessibilityLabel : "")
    }

    /// Mitgeliefertes Basics-Bild oder KI-Artikelbild aus dem Netz.
    private func isAIImage(_ kiImage: UIImage?) -> Bool {
        kiImage != nil || AIPackshot.isAIImage(url)
    }

    private var placeholder: some View {
        Image(systemName: CategorySymbol.name(for: category))
            .font(.system(size: size * 0.38))
            .foregroundStyle(AppColors.inkSecondary)
    }
}

enum CategorySymbol {
    /// SF Symbol je Korblo-Kategorie (data/categories.json); alte Namen bleiben lesbar.
    static func name(for category: String) -> String {
        let value = category.lowercased()
        let symbols: [(keys: [String], symbol: String)] = [
            (["vegan", "vegetarisch"], "leaf.circle"),
            (["käse"], "chart.pie"),
            (["milch", "molkerei"], "mug"),
            (["obst", "frucht", "gemüse"], "carrot"),
            (["tiefkühl"], "snowflake"),
            (["fertiges", "feinkost", "frische"], "fork.knife"),
            (["frühstück"], "sun.horizon"),
            (["vorrat", "trockenware", "backen"], "archivebox"),
            (["süß", "snack"], "popcorn"),
            (["getränk"], "cup.and.saucer"),
            (["brot", "backwaren"], "birthday.cake"),
            (["fleisch", "fisch", "wurst"], "fish"),
            (["drogerie", "haushalt"], "sparkles"),
            (["baby", "tier"], "pawprint"),
        ]
        return symbols.first { entry in entry.keys.contains { value.contains($0) } }?.symbol ?? "basket"
    }
}

/// Mitgelieferte KI-Bilder der Basics (Resources/KIBasics.xcassets, Bildsatz „ki-basic-<typ>“,
/// erzeugt von scripts/install_basic_images.py wie in Website und Android-App).
enum BasicImage {
    static let accessibilityLabel = "Produktbild, KI-Bild"

    static func image(for basicType: String) -> UIImage? {
        UIImage(named: "ki-basic-\(basicType)")
    }
}

/// iOS 17-compatible, bounded session cache. Only the main actor reads/writes Images.
@MainActor
private final class ProductImageCache {
    static let shared = ProductImageCache()
    private var images: [URL: Image] = [:]
    private var insertionOrder: [URL] = []

    func image(for url: URL) -> Image? { images[url] }

    func insert(_ image: Image, for url: URL) {
        guard images[url] == nil else { return }
        if insertionOrder.count >= 80 {
            images.removeValue(forKey: insertionOrder.removeFirst())
        }
        images[url] = image
        insertionOrder.append(url)
    }
}

#Preview("Kategorie-Platzhalter") {
    ProductImage(url: nil, category: "Gemüse")
}
