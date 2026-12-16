import PreisfuchsDomain
import SwiftUI

/// Zentrale Seite für Datenquellen, Lizenzen und den Hinweis auf KI-Bilder. Am Preis steht nur das
/// Beobachtungsdatum (Betreiberentscheidung 08.12.2026).
/// Aussehen wie mobile/src/app/einstellungen/datenquellen.tsx: Hinweis-Karte, Quellen mit Symbol und Lizenz.
struct DataSourcesScreen: View {
    let model: PriceListModel

    private var newestObservation: Date? {
        model.products.flatMap(\.prices).map(\.observedAt).max()
    }

    var body: some View {
        ProfilePage {
            ProfileNote("Anzeigen stehen in eigenen Bereichen außerhalb des Preisvergleichs.",
                        title: "Die Preisrangliste ist nicht käuflich.", systemImage: "checkmark.shield.fill", tone: .green)
            statusGroup
            priceSourcesGroup
            photosGroup
            locationGroup
            generatedImagesGroup
            brandAssetsGroup
            classificationGroup
        }
        .navigationTitle("Datenquellen")
        .navigationBarTitleDisplayMode(.inline)
        .accessibilityIdentifier("sources.screen")
    }

    // MARK: Stand der Daten

    private var statusGroup: some View {
        KorbloGroup("Preisbeobachtungen") {
            if model.origin == .demo {
                ProfileParagraph("Demo: Diese Beispieldaten sind keine Marktpreise.")
            } else {
                ProfileParagraph("Preise sind Beobachtungen aus offenen Quellen und Angebotsdaten, keine garantierten Filialpreise. Das Datum steht an jedem Preis.")
            }
            if let newestObservation {
                ProfileParagraph("Neueste geladene Beobachtung: \(PriceFormatting.date(newestObservation))",
                                 divider: model.loadedAt != nil)
            } else {
                ProfileParagraph("Noch keine Preisbeobachtungen geladen.", divider: model.loadedAt != nil)
            }
            if let loadedAt = model.loadedAt {
                ProfileParagraph("Daten auf diesem Gerät geladen: \(PriceFormatting.date(loadedAt))",
                                 secondary: true, divider: false)
            }
        }
    }

    // MARK: Quellen

    private var priceSourcesGroup: some View {
        KorbloGroup("Woher die Preise kommen") {
            DataSourceEntry(title: "Open Prices",
                            detail: "Preisfotos und Belege der Open-Food-Facts-Gemeinschaft, lizenziert unter der Open Database License (ODbL).",
                            license: "ODbL", systemImage: "tag", tint: AppColors.tintBlue)
            DataSourceEntry(title: "Prospekt-Angebote",
                            detail: "Angebote aus Händlerprospekten, erfasst über das Angebotsportal kaufDA. Sie gelten oft nur für eine Woche oder eine Region; ist das Enddatum bekannt, verschwinden sie danach.",
                            systemImage: "newspaper", tint: AppColors.tintOrange)
            DataSourceEntry(title: "Meldungen aus der App",
                            detail: "Preise und Kassenbons, die Nutzer melden, zählen erst nach einer Prüfung.",
                            systemImage: "person.2", tint: AppColors.tintViolet)
            ProfileLinkRow("Open Prices", address: "https://prices.openfoodfacts.org")
            ProfileLinkRow("Open Database License (ODbL)", address: "https://opendatacommons.org/licenses/odbl/1-0/",
                           divider: false)
        }
    }

    private var locationGroup: some View {
        KorbloGroup("Märkte und Standort") {
            DataSourceEntry(title: "Märkte und Filialen",
                            detail: "© OpenStreetMap-Mitwirkende, lizenziert unter der ODbL. Mit Postleitzahl zählen nur Preise von Ketten mit einer Filiale im gewählten Umkreis; Preise gelten je Kette, nicht je Filiale.",
                            license: "ODbL", systemImage: "map", tint: AppColors.tintTeal)
            ProfileLinkRow("© OpenStreetMap-Mitwirkende", address: "https://www.openstreetmap.org/copyright")
            ProfileParagraph("Die Karte im Standort-Blatt kommt von Apple Karten. Dein iPhone lädt den Kartenausschnitt direkt bei Apple; die Filialen darauf stammen aus OpenStreetMap.")
            ProfileParagraph("„Meinen Standort verwenden“ fragt den ungefähren Standort deines iPhones einmal ab, nie dauerhaft und nie im Hintergrund. Apple rechnet ihn in eine Postleitzahl um. Korblo bekommt und speichert nur die Postleitzahl, nicht den Standort.",
                             divider: false)
        }
    }

    private var photosGroup: some View {
        KorbloGroup("Produktdaten und Fotos") {
            DataSourceEntry(title: "Open Food Facts",
                            detail: "Produktdaten und Fotos für Lebensmittel. Fotos von Open Food Facts contributors.",
                            license: "Daten: ODbL · Fotos: CC BY-SA 3.0", systemImage: "barcode",
                            tint: AppColors.tintGreen, address: "https://world.openfoodfacts.org")
            DataSourceEntry(title: "Open Beauty Facts",
                            detail: "Produktdaten und Fotos für Drogerieartikel. Fotos von Open Beauty Facts contributors.",
                            license: "Daten: ODbL · Fotos: CC BY-SA 3.0", systemImage: "drop.fill",
                            tint: AppColors.tintViolet, address: "https://world.openbeautyfacts.org")
            DataSourceEntry(title: "Open Pet Food Facts",
                            detail: "Produktdaten und Fotos für Tierfutter. Fotos von Open Pet Food Facts contributors.",
                            license: "Daten: ODbL · Fotos: CC BY-SA 3.0", systemImage: "pawprint.fill",
                            tint: AppColors.tintOrange, address: "https://world.openpetfoodfacts.org")
            DataSourceEntry(title: "Open Products Facts",
                            detail: "Produktdaten und Fotos für weitere Artikel. Fotos von Open Products Facts contributors.",
                            license: "Daten: ODbL · Fotos: CC BY-SA 3.0", systemImage: "shippingbox.fill",
                            tint: AppColors.tintBlue, address: "https://world.openproductsfacts.org")
            ProfileLinkRow("Bildlizenz CC BY-SA 3.0", address: "https://creativecommons.org/licenses/by-sa/3.0/deed.de",
                           divider: false)
        }
    }

    /// Hinweis statt sichtbarem Kennzeichen am Bild (Betreiberentscheidung 08.12.2026);
    /// der Screenreader nennt sie „KI-Bild“.
    private var generatedImagesGroup: some View {
        KorbloGroup("KI-Produktbilder") {
            DataSourceEntry(title: "KI-Bilder von Artikeln",
                            detail: "Korblo rendert Studiofotos mit einem offenen Bildmodell. Vorlagen können aus den oben genannten Fotoquellen oder aus Händlerprospekten stammen. Für Bearbeitungen von CC-BY-SA-Fotos gilt die Lizenz der Vorlage.",
                            systemImage: "sparkles", tint: AppColors.tintRed)
            ProfileParagraph("Bei Basics zeigen KI-Bilder typische Ware ohne Marke. Kleine Schrift in KI-Bildern kann vom Original abweichen.",
                             divider: false)
        }
    }

    /// Logos der Ketten (aus der Datenbank) und die mit der App ausgelieferte Schrift Fredoka
    /// (Wortlaut wie in der Android-App).
    private var brandAssetsGroup: some View {
        KorbloGroup("Logos und Schrift") {
            DataSourceEntry(title: "Händlerlogos",
                            detail: "Aus Wikimedia Commons, gemeinfrei. Die Logos sind Marken der jeweiligen Händler und kennzeichnen nur den Markt; sie bedeuten keine Partnerschaft oder Empfehlung.",
                            systemImage: "storefront", tint: AppColors.tintOrange)
            DataSourceEntry(title: "Schrift Fredoka",
                            detail: "Für Überschriften und Preise, © The Fredoka Project Authors, mit der App ausgeliefert.",
                            license: "SIL Open Font License 1.1", systemImage: "textformat", tint: AppColors.tintGreen)
            ProfileLinkRow("SIL Open Font License 1.1", address: "https://openfontlicense.org", divider: false)
        }
    }

    private var classificationGroup: some View {
        KorbloGroup("Einordnung") {
            ProfileParagraph("Korblo vergleicht Beobachtungen, keine garantierten Filialpreise. Angaben können unvollständig oder veraltet sein. Beobachtungen über 30 Tage werden am Preis gekennzeichnet.")
            ProfileParagraph("Die Preisrangliste ist nicht käuflich. Anzeigen stehen in eigenen Bereichen außerhalb des Preisvergleichs.",
                             divider: false)
        }
    }
}

/// Eine Quelle mit Name, Lizenz und Angabe, welche Daten sie liefert.
private struct DataSourceEntry: View {
    let title: String
    let detail: String
    var license: String? = nil
    let systemImage: String
    let tint: Color
    var address: String? = nil
    var divider = true

    var body: some View {
        HStack(alignment: .top, spacing: Metrics.Space.three) {
            TintedIcon(systemImage: systemImage, tint: tint)
            VStack(alignment: .leading, spacing: Metrics.Space.one) {
                if let address, let url = URL(string: address) {
                    Link(destination: url) {
                        Text(title)
                            .underline()
                            .korbloText(15, .semibold, relativeTo: .subheadline)
                            .foregroundStyle(AppColors.accent)
                    }
                } else {
                    Text(title)
                        .korbloText(15, .semibold, relativeTo: .subheadline)
                        .foregroundStyle(AppColors.ink)
                }
                if let license {
                    Text(license)
                        .korbloText(12, .semibold, relativeTo: .caption)
                        .foregroundStyle(AppColors.inkSecondary)
                }
                Text(detail)
                    .korbloText(13, relativeTo: .footnote)
                    .lineSpacing(2)
                    .foregroundStyle(AppColors.inkSecondary)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        .padding(.horizontal, Metrics.Inset.card)
        .padding(.vertical, Metrics.Inset.compact)
        .overlay(alignment: .bottom) {
            if divider { ProfileDivider(leading: Metrics.Inset.card + 36 + Metrics.Space.three) }
        }
        .accessibilityElement(children: address == nil ? .combine : .contain)
    }
}
