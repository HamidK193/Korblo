import SwiftUI

/// Korblo Plus: was es kostenlos und mit Plus gibt (docs/MONETARISIERUNG.md, wie mobile/src/app/plus.tsx).
/// Der Kauf folgt später (RevenueCat, docs/START_LISTE.md); bis dahin „Bald verfügbar“.
struct PlusScreen: View {
    /// Grenzen nach docs/MONETARISIERUNG.md (Betreiberentscheidung 08.12.2026).
    private struct Row: Identifiable {
        let feature: String
        let free: String
        let plus: String
        var id: String { feature }
    }

    private static let comparison: [Row] = [
        Row(feature: "Preisvergleich & Liste", free: "✓", plus: "✓"),
        Row(feature: "Liste als Kopie senden", free: "✓", plus: "✓"),
        Row(feature: "Personen pro Gruppe", free: "2", plus: "bis 6"),
        Row(feature: "Gruppen (Familie, WG)", free: "1", plus: "bis 3"),
        Row(feature: "Live geteilte Listen", free: "1", plus: "unbegrenzt"),
        Row(feature: "Preisalarme", free: "3", plus: "unbegrenzt"),
        Row(feature: "Preisverlauf", free: "8 Wochen", plus: "12 Monate"),
        Row(feature: "Aufteilen auf Märkte", free: "2", plus: "3"),
        Row(feature: "Werbefrei", free: "–", plus: "✓"),
    ]

    private static func spoken(_ value: String) -> String {
        switch value {
        case "✓": "ja"
        case "–": "nein"
        default: value
        }
    }

    var body: some View {
        List {
            Group {
                Section {
                    VStack(alignment: .leading, spacing: 8) {
                        Text("Bald verfügbar")
                            .font(.caption.weight(.bold))
                            .foregroundStyle(.white)
                            .padding(.horizontal, 8)
                            .padding(.vertical, 3)
                            .background(AppColors.action, in: Capsule())
                        Text("Korblo Plus")
                            .font(.largeTitle.bold())
                            .accessibilityAddTraits(.isHeader)
                        Text("Mehr sparen, ohne Werbung – ein Abo für deine ganze Familie oder WG.")
                            .foregroundStyle(AppColors.inkSecondary)
                    }
                    .padding(.vertical, 4)
                }
                KorbloSection("Kostenlos und mit Plus") {
                    ForEach(Self.comparison) { row in
                        HStack(alignment: .firstTextBaseline) {
                            Text(row.feature).frame(maxWidth: .infinity, alignment: .leading)
                            Text(row.free)
                                .foregroundStyle(AppColors.inkSecondary)
                                .frame(minWidth: 64)
                            Text(row.plus)
                                .fontWeight(.semibold)
                                .frame(minWidth: 84)
                        }
                        .font(.subheadline)
                        .accessibilityElement(children: .ignore)
                        .accessibilityLabel("\(row.feature): kostenlos \(Self.spoken(row.free)), mit Plus \(Self.spoken(row.plus))")
                    }
                }
                Section {
                    Text("Plus kann man in der App noch nicht kaufen. Sobald es losgeht, steht es hier.")
                        .font(.footnote)
                        .foregroundStyle(AppColors.inkSecondary)
                }
            }
            .listRowBackground(AppColors.card)
        }
        .korbloScreen()
        .navigationTitle("Korblo Plus")
        .navigationBarTitleDisplayMode(.inline)
        .accessibilityIdentifier("plus.screen")
    }
}
