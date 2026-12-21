import SwiftUI

/// Kategorien der Startseite (Android `HomeCategories`): Reihe von Pastellkreisen mit Linien-Symbol und
/// Kurzname zum Wischen. „Sonstiges“ steht nur in der Suche. Tippen öffnet die Kategorie-Seite.
struct HomeCategories: View {
    /// Ein Kreis der Reihe.
    struct Entry: Identifiable, Equatable, Sendable {
        /// Kennung der Kategorie (`CategoryStyle.id`), z. B. `obst-gemuese`.
        let id: String
        /// Voller Name aus dem Katalog, z. B. „Obst & Gemüse“; öffnet die Kategorie-Seite.
        let name: String
    }

    let entries: [Entry]
    /// Öffnet die Kategorie mit diesem Namen (wie in `PriceListModel.categories`).
    let open: (String) -> Void

    /// Kreise zu den Kategorienamen des Katalogs in Markt-Reihenfolge: ohne „Sonstiges“ (dazu zählen
    /// auch unbekannte Namen) und je Kennung nur ein Kreis, falls alte und neue Namen zugleich vorkommen.
    nonisolated static func entries(from categories: [String]) -> [Entry] {
        var seen = Set<String>()
        return categories.compactMap { name in
            let id = CategoryStyle.id(for: name)
            guard id != "sonstiges", seen.insert(id).inserted else { return nil }
            return Entry(id: id, name: name)
        }
    }

    var body: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(alignment: .top, spacing: 6) {
                ForEach(entries) { entry in
                    Button { open(entry.name) } label: { circle(for: entry) }
                        .buttonStyle(.plain)
                        // VoiceOver liest den vollen Namen, nicht den Kurznamen unter dem Kreis.
                        .accessibilityLabel(entry.name)
                        .accessibilityHint("Öffnet die Kategorie")
                        .accessibilityIdentifier("home.category.\(entry.id)")
                }
            }
            .padding(.horizontal, Metrics.page)
        }
        .accessibilityElement(children: .contain)
        .accessibilityLabel("Kategorien")
        .accessibilityIdentifier("home.categories")
    }

    /// 65 pt breit: Kreis 56 pt, darunter der Kurzname.
    private func circle(for entry: Entry) -> some View {
        VStack(spacing: 6) {
            CategoryCircle(category: entry.name, size: 56)
            Text(LocalizedStringKey(CategoryStyle.shortLabel(for: entry.name)))
                .korbloText(11, .heavy, relativeTo: .caption2)
                .foregroundStyle(AppColors.ink)
                .lineLimit(1)
                .minimumScaleFactor(0.75)
        }
        .frame(width: 65)
        .contentShape(Rectangle())
    }
}

#Preview("Kategorien der Startseite") {
    HomeCategories(entries: HomeCategories.entries(from: CategoryStyle.orderedIDs.map(CategoryStyle.name(forID:))),
                   open: { _ in })
        .padding(.vertical)
        .background(AppColors.paper)
}
