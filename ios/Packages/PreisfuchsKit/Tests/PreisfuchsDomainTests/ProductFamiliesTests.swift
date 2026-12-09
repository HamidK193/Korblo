import Foundation
import PreisfuchsDomain
import Testing

@Suite("Gleiche Produkte zusammenführen")
struct ProductFamiliesTests {
    @Test("Größenschlüssel aus Menge und Einheit, sonst aus dem Text")
    func sizeKey() {
        #expect(ProductFamilies.sizeKey(total: Decimal(string: "1.5E+3"), unit: "ml", packageSize: "1.5l") == "1500 ml")
        #expect(ProductFamilies.sizeKey(total: 1500, unit: "ML", packageSize: nil) == "1500 ml")
        #expect(ProductFamilies.sizeKey(total: nil, unit: "ml", packageSize: "1,5 L") == "1.5l")
        #expect(ProductFamilies.sizeKey(total: nil, unit: nil, packageSize: " ") == nil)
    }

    @Test("Größe zum Anzeigen")
    func sizeLabel() {
        #expect(ProductFamilies.sizeLabel(total: 1500, unit: "ml", packageSize: nil) == "1,5 l")
        #expect(ProductFamilies.sizeLabel(total: 330, unit: "ml", packageSize: nil) == "330 ml")
        #expect(ProductFamilies.sizeLabel(total: 1000, unit: "g", packageSize: nil) == "1 kg")
        #expect(ProductFamilies.sizeLabel(total: 800, unit: "g", count: 8, amount: 100, packageSize: nil) == "8 × 100 g")
        #expect(ProductFamilies.sizeLabel(total: nil, unit: nil, packageSize: "6 Stück") == "6 Stück")
    }

    private struct Row {
        let id: String
        var family: String? = "saskia:still wasser"
        var size: String? = "1500 ml"
        var priced = false
        var image = false
    }

    private func merge(_ rows: [Row]) -> [String] {
        ProductFamilies.mergeDuplicates(rows) {
            ProductFamilies.Info(familyKey: $0.family, sizeKey: $0.size, hasPrice: $0.priced, hasImage: $0.image)
        }.map(\.id)
    }

    @Test("Dubletten werden eine Zeile an der Stelle des ersten Treffers, mit Preis vor Bild")
    func mergeDuplicates() {
        #expect(merge([
            Row(id: "a"), Row(id: "b", family: "other"), Row(id: "c", image: true),
            Row(id: "d", priced: true), Row(id: "e", size: "9000 ml")
        ]) == ["d", "b", "e"])
        #expect(merge([Row(id: "a"), Row(id: "b", image: true), Row(id: "c", image: true)]) == ["b"])
    }

    @Test("Ohne Familie oder Größe wird nie zusammengeführt")
    func neverMergeUnknown() {
        #expect(merge([
            Row(id: "a", family: nil), Row(id: "b", family: nil), Row(id: "c", size: nil), Row(id: "d", size: nil)
        ]) == ["a", "b", "c", "d"])
    }

    private func member(_ id: String, _ total: Decimal, image: Bool = false) -> ProductFamilies.Member {
        ProductFamilies.Member(articleID: id, sizeKey: ProductFamilies.sizeKey(total: total, unit: "ml", packageSize: nil),
                               size: ProductFamilies.sizeLabel(total: total, unit: "ml", packageSize: nil),
                               amount: total, hasImage: image)
    }

    private func price(_ id: String, _ price: Decimal, unit: Decimal) -> ProductFamilies.Price {
        ProductFamilies.Price(articleID: id, price: price, unitPrice: unit, unit: "l", observedAt: Date(timeIntervalSince1970: 1_796_000_000))
    }

    @Test("Andere Größen nach Grundpreis, ohne Preis zuletzt, ohne die eigene Größe")
    func otherSizes() {
        let members = [
            member("own", 330), member("dup", 330), member("l1", 1000), member("l1b", 1000, image: true),
            member("l2", 2000), member("can", 500), member("big", 7500)
        ]
        let prices = [
            price("l1", 1.49, unit: 1.49), price("l1b", 1.29, unit: 1.29),
            price("l2", 1.99, unit: 0.995), price("dup", 0.5, unit: 1.52)
        ]
        let sizes = ProductFamilies.otherSizes(currentArticleID: "own", members: members, prices: prices)
        #expect(sizes.map(\.articleID) == ["l2", "l1b", "can", "big"])
        #expect(sizes.map(\.size) == ["2 l", "1 l", "500 ml", "7,5 l"])
        #expect(sizes[1].price == 1.29)
        #expect(sizes[2].price == nil)
        #expect(ProductFamilies.otherSizes(currentArticleID: "own", members: Array(members.prefix(2)), prices: prices).isEmpty)
    }

    @Test("Mit Preis aber ohne Grundpreis hinter denen mit Grundpreis")
    func sorting() {
        let sorted = ProductFamilies.sorted([
            ProductFamilies.SizeOption(articleID: "a", size: "a"),
            ProductFamilies.SizeOption(articleID: "b", size: "b", price: 1),
            ProductFamilies.SizeOption(articleID: "c", size: "c", price: 2, unitPrice: 2)
        ])
        #expect(sorted.map(\.articleID) == ["c", "b", "a"])
    }
}
