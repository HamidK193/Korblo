import Observation
import PreisfuchsData
import PreisfuchsDomain
import SwiftUI
import UIKit

@MainActor
struct ProductImage: View {
    let url: URL?
    let category: String
    /// Kantenlänge des Quadrats; mit `fill` nur noch Richtwert für Symbolgröße und Bildauflösung.
    var size: CGFloat = 72
    /// Schrift-Kachel (Marke, Name, Packung) statt des Kategoriesymbols, wenn kein Foto da ist.
    var tile: ProductTileText? = nil
    /// Füllt den Rahmen des Aufrufers (Kartenbild 104 pt hoch in voller Breite, großes Produktbild)
    /// statt eines festen Quadrats.
    var fill = false
    /// Fläche hinter dem Foto. Auf weißen Karten `AppColors.card`, sonst Creme.
    var background: Color = AppColors.tile
    /// Eckenradius; ohne Angabe 14 pt, bei kleinen Bildern ein Viertel der Kante.
    var cornerRadius: CGFloat? = nil

    /// Adresse, die wirklich geladen wird: Basics-Bilder nur aus der Datenbank (basic_images), in Kartengröße
    /// das 400-px-Bild; sonst `url`. Die Startseite lädt damit dieselben Bilder vorab (`HomeImageGate`).
    static func loadedURL(for url: URL?, size: CGFloat) -> URL? {
        guard let basicType = BasicProduct.basicType(fromImageURL: url) else { return url }
        return BasicImageCatalog.shared.url(for: basicType, thumbnail: size < 120)
    }

    var body: some View {
        let basicType = BasicProduct.basicType(fromImageURL: url)
        let imageURL = Self.loadedURL(for: url, size: size)
        let basicURL = basicType == nil ? nil : imageURL
        let radius = cornerRadius ?? min(Metrics.Radius.medium, size / 4)
        Group {
            if let imageURL, let cached = ProductImageCache.shared.image(for: imageURL) {
                cached.resizable().scaledToFit()
            } else if let imageURL {
                AsyncImage(url: imageURL) { phase in
                    if case .success(let image) = phase {
                        image.resizable().scaledToFit()
                            .onAppear { ProductImageCache.shared.insert(image, for: imageURL) }
                    } else {
                        placeholder
                    }
                }
            } else {
                // Kein Foto oder Basics-Liste noch nicht geladen: Schrift-Kachel bzw. Kategoriesymbol.
                placeholder
            }
        }
        .frame(width: fill ? nil : size, height: fill ? nil : size)
        .frame(maxWidth: fill ? .infinity : nil, maxHeight: fill ? .infinity : nil)
        .background(background)
        // Gleiche Rundung wie der Grund: helle KI-Bilder zeigen sonst eckige Flächen im Dunkelmodus.
        .clipShape(RoundedRectangle(cornerRadius: radius, style: .continuous))
        // KI-Bilder tragen kein sichtbares Kennzeichen; der Hinweis steht im Screenreader-Label
        // und auf der Seite „Datenquellen“ (Betreiberentscheidung 08.12.2026).
        .accessibilityHidden(!isAIImage(basicURL))
        .accessibilityLabel(isAIImage(basicURL) ? BasicImageCatalog.accessibilityLabel : "")
        .task(id: basicType) {
            if basicType != nil { await BasicImageCatalog.shared.load() }
        }
    }

    /// Basics-Bild aus der Datenbank oder KI-Artikelbild aus dem Netz.
    private func isAIImage(_ basicURL: URL?) -> Bool {
        basicURL != nil || AIPackshot.isAIImage(url)
    }

    /// Ohne Foto: Pastellfläche der Kategorie mit Schrift-Kachel (ab Kartengröße) oder Linien-Symbol,
    /// wie in der Android-App (mobile/src/components/product-image.tsx).
    private var placeholder: some View {
        ZStack {
            CategoryStyle.tint(for: category, surface: true)
            if let tile, size >= 48 {
                textTile(tile)
            } else {
                CategoryIcon(category: category, size: min(54, max(14, size * 0.42)))
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }

    /// Etikett ohne Foto (Betreiberentscheidung 11.12.2026); rein optisch, Titel und Größe nennt die Zeile.
    /// Feste Schriftgrößen, weil das Feld fest ist; in kleinen Feldern nur Marke (sonst Name) und Packung.
    private func textTile(_ tile: ProductTileText) -> some View {
        let large = size >= 80
        return VStack(spacing: large ? 6 : 0) {
            if large {
                CategoryIcon(category: category, size: size >= 160 ? 32 : 18).opacity(0.7)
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

/// KI-Bilder der Basics nur aus der Datenbank (Tabelle basic_images; Betreiberentscheidung 11.12.2026): Die App
/// bringt keine eigenen Bilder mit. Die Liste lädt einmal je Start; ohne Netz zeigt die App die Schrift-Kachel.
@MainActor
@Observable
final class BasicImageCatalog {
    static let shared = BasicImageCatalog()
    static let accessibilityLabel = "Produktbild, KI-Bild"

    private(set) var images: [String: BasicImageURLs] = [:]
    @ObservationIgnored private var loading = false

    func url(for basicType: String, thumbnail: Bool) -> URL? {
        images[basicType].map { thumbnail ? $0.thumb : $0.full }
    }

    func load() async {
        guard images.isEmpty, !loading, let config = AppConfig(info: Bundle.main.infoDictionary ?? [:]) else { return }
        loading = true
        defer { loading = false }
        if let loaded = try? await ArticleSearchService(config: config).basicImages(), !loaded.isEmpty {
            images = loaded
        }
    }
}

/// iOS 17-compatible, bounded session cache. Only the main actor reads/writes Images.
@MainActor
final class ProductImageCache {
    static let shared = ProductImageCache()
    private var images: [URL: Image] = [:]
    private var insertionOrder: [URL] = []

    func image(for url: URL) -> Image? { images[url] }

    func insert(_ image: Image, for url: URL) {
        guard images[url] == nil else { return }
        // Die Startseite lädt bis zu zwölf Karten je Reihe vorab.
        if insertionOrder.count >= 160 {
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
