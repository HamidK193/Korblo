import Foundation
import PreisfuchsDomain
import Testing

@Suite("Liste teilen als Web-Link")
struct ListShareLinkTests {
    @Test("Basics mit Typ-ID, Katalogartikel als article:<uuid>, lesbar wie im Web")
    func format() throws {
        let url = try #require(ListShareLink.url(items: [
            (id: "butter_250", quantity: 2),
            (id: "9891E431-9243-59D3-BDB4-9B8D8E03A094", quantity: 1)
        ]))
        #expect(url.absoluteString
            == "https://korblo.de/app/?cart=butter_250:2,article:9891e431-9243-59d3-bdb4-9b8d8e03a094:1")
        let cart = try #require(URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems?.first { $0.name == "cart" })
        #expect(cart.value == "butter_250:2,article:9891e431-9243-59d3-bdb4-9b8d8e03a094:1")
    }

    @Test("Menge 1–99, höchstens 50 Artikel, unbekannte IDs und Doppelte fallen weg")
    func limits() throws {
        let url = try #require(ListShareLink.url(items: [
            (id: "milk_15", quantity: 0), (id: "eggs_10", quantity: 250), (id: "milk_15", quantity: 3),
            (id: "milk_15__x1y2", quantity: 1), (id: "review:abc", quantity: 1), (id: "", quantity: 1)
        ]))
        #expect(url.absoluteString == "https://korblo.de/app/?cart=milk_15:1,eggs_10:99")

        let many = (0..<60).map { (id: "type_\($0)", quantity: 1) }
        let long = try #require(ListShareLink.url(items: many))
        #expect(long.absoluteString.components(separatedBy: ",").count == ListShareLink.maxItems)
        #expect(ListShareLink.url(items: []) == nil)
        #expect(ListShareLink.url(items: [(id: "review:abc", quantity: 1)]) == nil)
    }
}
