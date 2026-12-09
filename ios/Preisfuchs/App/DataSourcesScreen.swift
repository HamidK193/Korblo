import PreisfuchsDomain
import SwiftUI

/// Einzige Stelle mit Datenquellen und Pflicht-Nennungen der Lizenzen.
/// Am Preis steht nur das Beobachtungsdatum (Betreiberentscheidung 08.12.2026).
struct DataSourcesScreen: View {
    let model: PriceListModel

    private var newestObservation: Date? {
        model.products.flatMap(\.prices).map(\.observedAt).max()
    }

    var body: some View {
        List {
            Group {
                KorbloSection("Preisbeobachtungen") {
                    if model.origin == .demo {
                        Text("Demo: Diese Beispieldaten sind keine Marktpreise.")
                    } else {
                        Text("Preise sind Beobachtungen aus offenen Quellen und Angebotsdaten, keine garantierten Filialpreise. Das Datum steht an jedem Preis.")
                    }
                    if let newestObservation {
                        Text("Neueste geladene Beobachtung: \(PriceFormatting.date(newestObservation))")
                    } else {
                        Text("Noch keine Preisbeobachtungen geladen.")
                    }
                    if let loadedAt = model.loadedAt {
                        Text("Daten auf diesem Gerät geladen: \(PriceFormatting.date(loadedAt))")
                            .font(.footnote).foregroundStyle(AppColors.inkSecondary)
                    }
                }
                KorbloSection("Lizenzen") {
                    VStack(alignment: .leading, spacing: 4) {
                        Text("Preis- und Produktdaten")
                        Text("Open Prices und Open Food Facts, lizenziert unter der Open Database License (ODbL).")
                            .font(.footnote).foregroundStyle(AppColors.inkSecondary)
                    }
                    Link("Open Prices", destination: URL(string: "https://prices.openfoodfacts.org")!)
                    Link("Open Food Facts", destination: URL(string: "https://world.openfoodfacts.org")!)
                    Link("Open Database License (ODbL)", destination: URL(string: "https://opendatacommons.org/licenses/odbl/1-0/")!)
                    VStack(alignment: .leading, spacing: 4) {
                        Text("Märkte und Öffnungszeiten")
                        Text("© OpenStreetMap-Mitwirkende, lizenziert unter der ODbL.")
                            .font(.footnote).foregroundStyle(AppColors.inkSecondary)
                    }
                    Link("© OpenStreetMap-Mitwirkende", destination: URL(string: "https://www.openstreetmap.org/copyright")!)
                }
                KorbloSection("Produktfotos") {
                    Link("Open Food Facts", destination: URL(string: "https://world.openfoodfacts.org")!)
                    Link("Bildlizenz: CC BY-SA 3.0", destination: URL(string: "https://creativecommons.org/licenses/by-sa/3.0/deed.de")!)
                    Text("Fotos stammen von Open Food Facts und seinen Mitwirkenden. Die Zuordnung erfolgt über EAN/GTIN. Urheber und Lizenz stehen am jeweiligen Foto in der Produktansicht.")
                    Text("Ein eigenes Änderungsdatum der Bilder ist in der App nicht verfügbar. Fehlende Bilder werden durch ein Kategorie-Symbol ersetzt.")
                        .font(.footnote).foregroundStyle(AppColors.inkSecondary)
                }
                KorbloSection("KI-Produktbilder") {
                    // Hinweis statt sichtbarem Kennzeichen am Bild (Betreiberentscheidung 08.12.2026).
                    Text("Die Bilder der Basics (z. B. „Butter · 250 g“) sind KI-Bilder: Ein Bildmodell erzeugt sie als typische Ware ohne Marke. Sie zeigen keinen bestimmten Artikel; Schrift auf diesen Bildern ist nicht verbindlich.")
                }
                KorbloSection("Einordnung") {
                    Text("Korblo vergleicht Beobachtungen, keine garantierten Filialpreise. Angaben können unvollständig oder veraltet sein. Beobachtungen über 30 Tage werden am Preis gekennzeichnet.")
                    Text("Die Preisrangliste ist nicht käuflich. Anzeigen stehen in eigenen Bereichen außerhalb des Preisvergleichs.")
                }
            }
            .listRowBackground(AppColors.card)
        }
        .korbloScreen()
        .navigationTitle("Datenquellen")
        .navigationBarTitleDisplayMode(.inline)
    }
}
