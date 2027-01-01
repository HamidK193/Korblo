import SwiftUI
import UIKit

/// Eine direkt gebuchte Kampagne. Termine als absolute Zeitpunkte mit explizitem UTC-Offset konfigurieren.
struct OfferFeedCampaign: Sendable {
    struct Artwork: Sendable {
        let assetName: String
        let accessibilityLabel: String
    }

    let id: String
    let advertiser: String
    let message: String
    let startsAt: Date
    let endsAt: Date
    var artwork: Artwork? = nil

    // Nach Freigabe mit den geprüften Kampagnendaten belegen. Ohne Buchung bleibt der Platz leer.
    static let booked: Self? = nil

    func canStillRun(at date: Date) -> Bool {
        !id.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
            && !advertiser.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
            && !message.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
            && startsAt < endsAt && date < endsAt
    }

    func isActive(at date: Date) -> Bool {
        startsAt <= date && canStillRun(at: date)
    }
}

enum OfferFeedAd {
    case campaign(OfferFeedCampaign)
    case preview

    /// Die Reihenfolge gilt für die tatsächlich sichtbare Auswahl nach Filter und Sortierung.
    static func nextProduct<Product>(in products: [Product]) -> Product? {
        guard products.count >= 10 else { return nil }
        return products[8]
    }

    func reportURL(subject: String) -> URL? {
        let id = switch self {
        case .campaign(let campaign): campaign.id
        case .preview: "testanzeige"
        }
        var mail = URLComponents(url: LegalLinks.supportMail, resolvingAgainstBaseURL: false)
        mail?.queryItems = [URLQueryItem(name: "subject", value: "\(subject) [\(id)]")]
        return mail?.url
    }
}

struct OfferFeedAdCard: View {
    let ad: OfferFeedAd
    @Environment(\.appLanguage) private var language

    var body: some View {
        VStack(alignment: .leading, spacing: Metrics.Space.one) {
            label
                .korbloText(.label)
                .foregroundStyle(AppColors.inkSecondary)
                .accessibilityIdentifier("offers.ad.label")
            switch ad {
            case .campaign(let campaign):
                if let artwork = campaign.artwork,
                   !artwork.accessibilityLabel.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty,
                   let image = UIImage(named: artwork.assetName) {
                    Image(uiImage: image)
                        .resizable()
                        .scaledToFit()
                        .frame(maxWidth: .infinity, maxHeight: 160)
                        .accessibilityLabel(Text(verbatim: artwork.accessibilityLabel))
                }
                Text(verbatim: campaign.advertiser)
                    .korbloText(.label)
                Text(verbatim: campaign.message)
                    .korbloText(.body)
                Text("Der Anbieter hat diesen Platz direkt bei Korblo gebucht.")
                    .korbloText(13, relativeTo: .caption)
                    .foregroundStyle(AppColors.inkSecondary)
            case .preview:
                Text("Korblo")
                    .korbloText(.label)
                Text("Vorschau eines Anzeigenplatzes")
                    .korbloText(.body)
            }
            if let report = ad.reportURL(subject: language.text("Anzeige melden")) {
                Link("Anzeige melden", destination: report)
                    .buttonStyle(.korbloSecondaryCompact)
                    .accessibilityIdentifier("offers.ad.report")
            }
        }
        .foregroundStyle(AppColors.ink)
        .frame(maxWidth: .infinity, alignment: .leading)
        .korbloCard(padding: Metrics.Inset.row, radius: Metrics.Radius.row)
        .accessibilityElement(children: .contain)
        .accessibilityIdentifier("offers.ad")
    }

    private var label: Text {
        switch ad {
        case .campaign: Text("Anzeige")
        case .preview: Text("Testanzeige")
        }
    }
}

#Preview("Testanzeige im Angebotsfeed") {
    OfferFeedAdCard(ad: .preview).padding()
}
