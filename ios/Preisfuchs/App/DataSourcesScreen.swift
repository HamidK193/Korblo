import PreisfuchsDomain
import SwiftUI

/// Einzige Stelle mit Datenquellen und Pflicht-Nennungen der Lizenzen (ODbL, CC BY-SA, OpenStreetMap) sowie dem
/// Hinweis auf KI-Bilder. Am Preis steht nur das Beobachtungsdatum (Betreiberentscheidung 08.12.2026).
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
            catalogSourcesGroup
            photosGroup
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

    private var catalogSourcesGroup: some View {
        KorbloGroup("Produkte, Märkte und Standort") {
            DataSourceEntry(title: "Produktdaten",
                            detail: "Namen, Marken, Packungsgrößen und Kategorien aus Open Food Facts, lizenziert unter der ODbL.",
                            license: "ODbL", systemImage: "barcode", tint: AppColors.tintGreen)
            ProfileLinkRow("Open Food Facts", address: "https://world.openfoodfacts.org")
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
        KorbloGroup("Produktfotos") {
            DataSourceEntry(title: "Fotos von Open Food Facts",
                            detail: "Fotos und Vorlagen stammen von Open Food Facts und seinen Mitwirkenden (Open Food Facts contributors), lizenziert unter CC BY-SA 3.0. Die Zuordnung erfolgt über EAN/GTIN; Quelle und Lizenz stehen am Foto in der Produktansicht.",
                            license: "CC BY-SA 3.0", systemImage: "photo", tint: AppColors.tintGreen)
            ProfileLinkRow("Bildlizenz: CC BY-SA 3.0", address: "https://creativecommons.org/licenses/by-sa/3.0/deed.de")
            ProfileParagraph("Fehlende Bilder ersetzt ein Kategorie-Symbol.", secondary: true, divider: false)
        }
    }

    /// Hinweis statt sichtbarem Kennzeichen am Bild (Betreiberentscheidung 08.12.2026);
    /// der Screenreader nennt sie „KI-Bild“.
    private var generatedImagesGroup: some View {
        KorbloGroup("KI-Produktbilder") {
            DataSourceEntry(title: "KI-Bilder von Artikeln",
                            detail: "Manche Artikelbilder sind KI-Bilder: Ein offenes Bildmodell (FLUX.2 klein) erzeugt sie aus dem Open-Food-Facts-Foto des Artikels. Sie stehen wie die Vorlage unter CC BY-SA 3.0. Kleine Schrift auf diesen Bildern kann vom Original abweichen.",
                            license: "CC BY-SA 3.0", systemImage: "sparkles", tint: AppColors.tintRed)
            ProfileParagraph("Die Bilder der Basics (z. B. „Butter · 250 g“) erzeugt dasselbe Bildmodell oder ein zweites offenes Bildmodell (Z-Image-Turbo) ohne Vorlage als typische Ware ohne Marke. Sie zeigen keinen bestimmten Artikel.",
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

/// Eine Quelle: Symbol in Farbe, Name, Lizenz als kleine Marke und was sie liefert.
private struct DataSourceEntry: View {
    let title: String
    let detail: String
    var license: String? = nil
    let systemImage: String
    let tint: Color
    var divider = true

    var body: some View {
        HStack(alignment: .top, spacing: Metrics.Space.three) {
            TintedIcon(systemImage: systemImage, tint: tint)
            VStack(alignment: .leading, spacing: Metrics.Space.one) {
                Text(title)
                    .korbloText(15, .semibold, relativeTo: .subheadline)
                    .foregroundStyle(AppColors.ink)
                if let license { KorbloPill(license) }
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
        .accessibilityElement(children: .combine)
    }
}
