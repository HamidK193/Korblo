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
                KorbloSection("Woher die Preise kommen") {
                    source("Open Prices",
                           "Preisfotos und Belege der Open-Food-Facts-Gemeinschaft, lizenziert unter der Open Database License (ODbL).")
                    source("Prospekt-Angebote",
                           "Angebote aus Händlerprospekten, erfasst über das Angebotsportal kaufDA. Sie gelten oft nur für eine Woche oder eine Region; ist das Enddatum bekannt, verschwinden sie danach.")
                    source("Meldungen aus der App",
                           "Preise und Kassenbons, die Nutzer melden, zählen erst nach einer Prüfung.")
                    Link("Open Prices", destination: URL(string: "https://prices.openfoodfacts.org")!)
                    Link("Open Database License (ODbL)", destination: URL(string: "https://opendatacommons.org/licenses/odbl/1-0/")!)
                }
                KorbloSection("Produkte, Märkte und Standort") {
                    source("Produktdaten",
                           "Namen, Marken, Packungsgrößen und Kategorien aus Open Food Facts, lizenziert unter der ODbL.")
                    Link("Open Food Facts", destination: URL(string: "https://world.openfoodfacts.org")!)
                    source("Märkte und Filialen",
                           "© OpenStreetMap-Mitwirkende, lizenziert unter der ODbL. Mit Postleitzahl zählen nur Preise von Ketten mit einer Filiale im gewählten Umkreis; Preise gelten je Kette, nicht je Filiale.")
                    Link("© OpenStreetMap-Mitwirkende", destination: URL(string: "https://www.openstreetmap.org/copyright")!)
                }
                KorbloSection("Produktfotos") {
                    Text("Fotos und Vorlagen stammen von Open Food Facts und seinen Mitwirkenden (Open Food Facts contributors), lizenziert unter CC BY-SA 3.0. Die Zuordnung erfolgt über EAN/GTIN; Quelle und Lizenz stehen am Foto in der Produktansicht.")
                    Link("Bildlizenz: CC BY-SA 3.0", destination: URL(string: "https://creativecommons.org/licenses/by-sa/3.0/deed.de")!)
                    Text("Fehlende Bilder ersetzt ein Kategorie-Symbol.")
                        .font(.footnote).foregroundStyle(AppColors.inkSecondary)
                }
                KorbloSection("KI-Produktbilder") {
                    // Hinweis statt sichtbarem Kennzeichen am Bild (Betreiberentscheidung 08.12.2026);
                    // der Screenreader nennt sie „KI-Bild“.
                    Text("Manche Artikelbilder sind KI-Bilder: Ein offenes Bildmodell (FLUX.2 klein) erzeugt sie aus dem Open-Food-Facts-Foto des Artikels. Sie stehen wie die Vorlage unter CC BY-SA 3.0. Kleine Schrift auf diesen Bildern kann vom Original abweichen.")
                    Text("Die Bilder der Basics (z. B. „Butter · 250 g“) erzeugt dasselbe Bildmodell oder ein zweites offenes Bildmodell (Z-Image-Turbo) ohne Vorlage als typische Ware ohne Marke. Sie zeigen keinen bestimmten Artikel.")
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

    private func source(_ title: String, _ detail: String) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(title)
            Text(detail).font(.footnote).foregroundStyle(AppColors.inkSecondary)
        }
    }
}
