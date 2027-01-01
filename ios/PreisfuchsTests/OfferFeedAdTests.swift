import Foundation
import Testing
@testable import Preisfuchs

struct OfferFeedAdTests {
    @Test func placementUsesFilteredOrderAndNeedsTenProducts() {
        let products = Array(1...12)
        #expect(OfferFeedAd.nextProduct(in: Array(products.prefix(9))) == nil)
        #expect(OfferFeedAd.nextProduct(in: Array(products.prefix(10))) == 9)
        let filtered = products.filter { $0 != 5 && $0 != 7 }
        #expect(OfferFeedAd.nextProduct(in: filtered) == 11)
        #expect(OfferFeedAd.nextProduct(in: Array(filtered.reversed())) == 2)
    }

    @Test func onlyBookedCompleteCampaignsRunFromStartUntilEnd() {
        let start = Date(timeIntervalSince1970: 1_800_000_000)
        let end = start.addingTimeInterval(60)
        let campaign = OfferFeedCampaign(id: "test-id", advertiser: "Test", message: "Vorschau",
                                         startsAt: start, endsAt: end)
        #expect(campaign.canStillRun(at: start.addingTimeInterval(-1)))
        #expect(!campaign.isActive(at: start.addingTimeInterval(-1)))
        #expect(campaign.isActive(at: start))
        #expect(campaign.isActive(at: end.addingTimeInterval(-1)))
        #expect(!campaign.isActive(at: end))
        #expect(!campaign.canStillRun(at: end))
        let incomplete = OfferFeedCampaign(id: "test-id", advertiser: "  ", message: "Vorschau",
                                           startsAt: start, endsAt: end)
        #expect(!incomplete.isActive(at: start))
    }

    @Test func previewSwitchAloneDoesNotEnableTheTestAd() {
        #expect(!LaunchFlags.offerFeedAdPreview(in: ["--preview-offer-feed-ad"]))
        #expect(!LaunchFlags.offerFeedAdPreview(in: ["--demo-data"]))
    }

    @Test func reportOnlyPrefillsCampaignIdentifier() throws {
        let campaign = OfferFeedCampaign(id: "test-id", advertiser: "Test", message: "Vorschau",
                                         startsAt: .distantPast, endsAt: .distantFuture)
        let url = try #require(OfferFeedAd.campaign(campaign).reportURL(subject: "Anzeige melden"))
        let components = try #require(URLComponents(url: url, resolvingAgainstBaseURL: false))
        #expect(components.scheme == "mailto")
        #expect(components.path == "support@korblo.de")
        #expect(components.queryItems == [URLQueryItem(name: "subject", value: "Anzeige melden [test-id]")])
    }
}
