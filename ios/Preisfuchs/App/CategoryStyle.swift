import SwiftUI

/// Kategorie-Kennung, Kurzname, Pastellfarbe und Linien-Symbol wie in der Android-App
/// (mobile/src/components/category-icon.tsx). Die App kennt Kategorien als Namen aus dem Katalog
/// („Obst & Gemüse“); alte Namen („Milchprodukte“) werden über Stichwörter erkannt.
enum CategoryStyle {
    enum Pastel: Sendable { case mint, butter, peach, lavender, white }

    /// Reihenfolge wie data/categories.json; „sonstiges“ erscheint nicht auf der Startseite.
    static let orderedIDs = [
        "obst-gemuese", "brot-backwaren", "molkerei-eier", "kaese", "fleisch-fisch", "vegan", "tiefkuehl",
        "fertiges-feinkost", "vorrat", "fruehstueck", "suesses-snacks", "getraenke", "drogerie-haushalt",
        "baby", "tier", "sonstiges",
    ]

    private static let names: [String: String] = [
        "obst-gemuese": "Obst & Gemüse",
        "brot-backwaren": "Brot & Backwaren",
        "molkerei-eier": "Milch, Molkerei & Eier",
        "kaese": "Käse",
        "fleisch-fisch": "Fleisch, Wurst & Fisch",
        "vegan": "Vegetarisch & vegan",
        "tiefkuehl": "Tiefkühl",
        "fertiges-feinkost": "Fertiges & Feinkost",
        "vorrat": "Kochen & Backen",
        "fruehstueck": "Frühstück",
        "suesses-snacks": "Süßes & Snacks",
        "getraenke": "Getränke",
        "drogerie-haushalt": "Drogerie & Haushalt",
        "baby": "Baby",
        "tier": "Tierfutter",
        "sonstiges": "Sonstiges",
    ]

    private static let shortLabels: [String: String] = [
        "obst-gemuese": "Obst",
        "brot-backwaren": "Brot",
        "molkerei-eier": "Molkerei",
        "kaese": "Käse",
        "fleisch-fisch": "Fleisch",
        "vegan": "Veggie",
        "tiefkuehl": "Tiefkühl",
        "fertiges-feinkost": "Feinkost",
        "vorrat": "Kochen",
        "fruehstueck": "Frühstück",
        "suesses-snacks": "Süßes",
        "getraenke": "Getränke",
        "drogerie-haushalt": "Drogerie",
        "baby": "Baby",
        "tier": "Tierfutter",
        "sonstiges": "Sonstiges",
    ]

    private static let pastels: [String: Pastel] = [
        "obst-gemuese": .mint,
        "brot-backwaren": .peach,
        "molkerei-eier": .butter,
        "kaese": .lavender,
        "fleisch-fisch": .white,
        "vegan": .mint,
        "tiefkuehl": .lavender,
        "fertiges-feinkost": .peach,
        "vorrat": .white,
        "fruehstueck": .butter,
        "suesses-snacks": .peach,
        "getraenke": .lavender,
        "drogerie-haushalt": .mint,
        "baby": .butter,
        "tier": .peach,
        "sonstiges": .white,
    ]

    /// Stichwörter für Namen, die nicht genau in der Liste stehen. Reihenfolge zählt:
    /// „Brot & Backwaren“ vor „backen“, „Tierfutter“ zuletzt.
    private static let keywords: [(keys: [String], id: String)] = [
        (["vegan", "vegetarisch", "veggie"], "vegan"),
        (["käse", "kaese"], "kaese"),
        (["brot", "backwaren"], "brot-backwaren"),
        (["milch", "molkerei", "eier"], "molkerei-eier"),
        (["obst", "frucht", "gemüse", "gemuese"], "obst-gemuese"),
        (["tiefkühl", "tiefkuehl"], "tiefkuehl"),
        (["fertiges", "feinkost", "frische"], "fertiges-feinkost"),
        (["frühstück", "fruehstueck"], "fruehstueck"),
        (["vorrat", "trockenware", "backen", "kochen"], "vorrat"),
        (["süß", "suess", "snack"], "suesses-snacks"),
        (["getränk", "getraenk"], "getraenke"),
        (["fleisch", "fisch", "wurst"], "fleisch-fisch"),
        (["drogerie", "haushalt"], "drogerie-haushalt"),
        (["baby"], "baby"),
        (["tier"], "tier"),
    ]

    /// Kennung zu einem Kategorienamen oder einer Kennung; unbekannt wird „sonstiges“.
    static func id(for category: String) -> String {
        if names[category] != nil { return category }
        if let exact = names.first(where: { $0.value == category })?.key { return exact }
        let value = category.lowercased()
        return keywords.first { entry in entry.keys.contains { value.contains($0) } }?.id ?? "sonstiges"
    }

    /// Voller Name der Kategorie (wie im Katalog) zu einer Kennung.
    static func name(forID id: String) -> String { names[id] ?? "Sonstiges" }

    static func title(for category: String, language: AppLanguage) -> String {
        guard language != .de else { return category }
        let code = id(for: category)
        guard code != "sonstiges" || category == code || category == "Sonstiges",
              let standard = names[code] else { return category }
        return language.text("catalog.category.\(code)", fallback: standard)
    }

    /// Kurzname unter dem Kreis auf der Startseite („Obst“, „Molkerei“).
    static func shortLabel(for category: String) -> String { shortLabels[id(for: category)] ?? category }

    static func pastel(for category: String) -> Pastel { pastels[id(for: category)] ?? .white }

    /// Kategorie ohne eigene Farbe: weißer Kreis mit Rand.
    static func isPlain(_ category: String) -> Bool { pastel(for: category) == .white }

    /// Kreisfarbe der Kategorie. Mit `surface` (Bildfläche auf weißer Karte) wird Weiß zu Creme,
    /// damit Karten ohne Foto nicht leer wirken.
    static func tint(for category: String, surface: Bool = false) -> Color {
        switch pastel(for: category) {
        case .mint: AppColors.pastelMint
        case .butter: AppColors.pastelButter
        case .peach: AppColors.pastelPeach
        case .lavender: AppColors.pastelLavender
        case .white: surface ? AppColors.tile : AppColors.pastelWhite
        }
    }

    /// Linien-Symbol im 24er Raster (Strich 1,8, runde Enden), dieselben Pfade wie in der Android-App.
    static func icon(for category: String) -> LineIcon {
        icons[id(for: category)] ?? icons["sonstiges"] ?? LineIcon(paths: [])
    }

    private static func circle(_ x: Double, _ y: Double, _ radius: Double) -> LineIconCircle {
        LineIconCircle(x: x, y: y, radius: radius)
    }

    private static let icons: [String: LineIcon] = [
        "obst-gemuese": LineIcon(paths: ["M12 7.5V5M12 5c1-1.5 3-2 4.5-1.5"], circles: [circle(12, 14, 6.5)]),
        "brot-backwaren": LineIcon(paths: ["M5 11a7 4.5 0 0 1 14 0v8H5z", "M9.5 11.5v3M14.5 11.5v3"]),
        "molkerei-eier": LineIcon(paths: ["M8 3h8v3l2 3v12H6V9l2-3z", "M6 9h12"]),
        "kaese": LineIcon(paths: ["M3 10l11-5 7 5v9H3z", "M3 10h18"], circles: [circle(8, 14.5, 1.4), circle(15, 15, 1.8)]),
        "fleisch-fisch": LineIcon(paths: ["M3 12c3-4.5 9-6 14-2l4-3v10l-4-3c-5 4-11 2.5-14-2z"], circles: [circle(8, 11.5, 0.8)]),
        "vegan": LineIcon(paths: ["M5 19c0-8 5-14 14-14 0 9-6 14-14 14z", "M5 19l8-8"]),
        "tiefkuehl": LineIcon(paths: ["M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9", "M9.5 4.5L12 6.5l2.5-2M9.5 19.5L12 17.5l2.5 2"]),
        "fertiges-feinkost": LineIcon(paths: ["M4 11h16a8 8 0 0 1-16 0z", "M9.5 8c0-1.5 1-2 1-3.5M13.5 8c0-1.5 1-2 1-3.5"]),
        "vorrat": LineIcon(paths: ["M8 4h8v3H8z", "M7 7h10v13H7z", "M7 12h10"]),
        "fruehstueck": LineIcon(paths: [
            "M5 10h11v4a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5z", "M16 11h1.5a2.5 2.5 0 0 1 0 5H16",
            "M9 4c0 1.5-1 2-1 3.5M12.5 4c0 1.5-1 2-1 3.5",
        ]),
        "suesses-snacks": LineIcon(paths: ["M7.8 10.3L4 8v8l3.8-2.3M16.2 10.3L20 8v8l-3.8-2.3"], circles: [circle(12, 12, 4.5)]),
        "getraenke": LineIcon(paths: ["M9 3h6M10 3v4l-3 4v10h10V11l-3-4V3", "M7 14h10"]),
        "drogerie-haushalt": LineIcon(paths: ["M7 11a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v9H7z", "M11 9V6h2v3", "M12 6V3.5M12 3.5H8.5"]),
        "baby": LineIcon(paths: [
            "M6 11.5c0-1.5 2.5-2.5 6-2.5s6 1 6 2.5-2.5 2.5-6 2.5-6-1-6-2.5z", "M10.5 9c0-3 .5-5 1.5-5s1.5 2 1.5 5",
        ], circles: [circle(12, 17.5, 3)]),
        "tier": LineIcon(paths: ["M8 17.5c0-3 2-5.5 4-5.5s4 2.5 4 5.5c0 2-1.8 2.5-4 2.5s-4-.5-4-2.5z"],
                              circles: [circle(6.5, 10.5, 1.7), circle(10, 6.5, 1.7), circle(14, 6.5, 1.7), circle(17.5, 10.5, 1.7)]),
        "sonstiges": LineIcon(paths: ["M4 8l8-4 8 4v9l-8 4-8-4z", "M4 8l8 4 8-4", "M12 12v9"]),
    ]
}

/// Linien-Symbol einer Kategorie; rein optisch, den Namen nennt der umgebende Text.
struct CategoryIcon: View {
    /// Kategoriename aus dem Katalog oder Kennung.
    let category: String
    var size: CGFloat = 26
    var color: Color = AppColors.ink

    var body: some View {
        LineIconShape(icon: CategoryStyle.icon(for: category))
            .stroke(color, style: StrokeStyle(lineWidth: 1.8 * size / 24, lineCap: .round, lineJoin: .round))
            .frame(width: size, height: size)
            .accessibilityHidden(true)
    }
}

/// Pastellkreis mit Kategorie-Symbol (Startseite 56 pt, Symbol 26 pt). Kategorien ohne eigene
/// Farbe bekommen einen weißen Kreis mit Rand.
struct CategoryCircle: View {
    let category: String
    var size: CGFloat = 56

    var body: some View {
        Circle()
            .fill(CategoryStyle.tint(for: category))
            .overlay {
                if CategoryStyle.isPlain(category) {
                    Circle().strokeBorder(AppColors.border, lineWidth: 1)
                }
            }
            .overlay { CategoryIcon(category: category, size: size * 26 / 56) }
            .frame(width: size, height: size)
            .accessibilityHidden(true)
    }
}

#Preview("Kategorien") {
    ScrollView(.horizontal) {
        HStack(spacing: 6) {
            ForEach(CategoryStyle.orderedIDs, id: \.self) { id in
                VStack(spacing: 6) {
                    CategoryCircle(category: id)
                    Text(CategoryStyle.shortLabel(for: id)).korbloText(11, .heavy)
                }
                .frame(width: 65)
            }
        }
        .padding()
    }
    .background(AppColors.paper)
}
