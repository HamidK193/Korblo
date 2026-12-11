import PreisfuchsData
import PreisfuchsDomain
import SwiftUI
import UIKit

@MainActor
struct ProductImage: View {
    let url: URL?
    let category: String
    var size: CGFloat = 72
    /// Schrift-Kachel (Marke, Name, Packung) statt des Kategoriesymbols, wenn kein Foto da ist.
    var tile: ProductTileText? = nil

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

    @ViewBuilder
    private var placeholder: some View {
        if let tile, size >= 48 {
            textTile(tile)
        } else {
            Image(systemName: CategorySymbol.name(for: category))
                .font(.system(size: size * 0.38))
                .foregroundStyle(AppColors.inkSecondary)
        }
    }

    /// Etikett ohne Foto (Betreiberentscheidung 11.12.2026); rein optisch, Titel und Größe nennt die Zeile.
    /// Feste Schriftgrößen, weil das Feld fest ist; in kleinen Feldern nur Marke (sonst Name) und Packung.
    private func textTile(_ tile: ProductTileText) -> some View {
        let large = size >= 80
        return VStack(spacing: large ? 6 : 0) {
            if large {
                Image(systemName: CategorySymbol.name(for: category))
                    .font(.system(size: 15))
                    .foregroundStyle(AppColors.inkSecondary)
            }
            VStack(spacing: 1) {
                if let brand = tile.brand {
                    Text(brand.uppercased())
                        .font(.system(size: large ? 10 : 8, weight: .heavy))
                        .foregroundStyle(AppColors.accent)
                        .lineLimit(1)
                }
                if large || tile.brand == nil {
                    Text(tile.name)
                        .font(.system(size: large ? 12 : 9, weight: .bold))
                        .foregroundStyle(AppColors.ink)
                        .lineLimit(large ? 3 : 2)
                }
                if let packageSize = tile.packageSize {
                    Text(packageSize)
                        .font(.system(size: large ? 10 : 8, weight: .semibold))
                        .foregroundStyle(AppColors.inkSecondary)
                        .lineLimit(1)
                }
            }
            .multilineTextAlignment(.center)
            .minimumScaleFactor(0.7)
            .padding(.horizontal, large ? 8 : 4)
            .padding(.vertical, large ? 6 : 3)
            .background(AppColors.card, in: RoundedRectangle(cornerRadius: large ? 10 : 7))
        }
        .padding(large ? 6 : 3)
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

#Preview("Schrift-Kachel") {
    HStack {
        ProductImage(url: nil, category: "Milchprodukte", size: 54,
                     tile: ProductTileText(brand: "Müller", name: "Joghurt mit der Ecke", packageSize: "150 g"))
        ProductImage(url: nil, category: "Milchprodukte", size: 96,
                     tile: ProductTileText(brand: "Müller", name: "Joghurt mit der Ecke Schoko Flakes", packageSize: "150 g"))
    }
}
