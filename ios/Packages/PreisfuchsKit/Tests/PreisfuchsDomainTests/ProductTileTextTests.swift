import PreisfuchsDomain
import Testing

@Suite("Schrift-Kachel")
struct ProductTileTextTests {
    @Test("Marke, Name ohne Marke und Packung")
    func splitsBrandNameAndPack() {
        let tile = ProductTileText(brand: "Müller", name: "Müller Joghurt mit der Ecke Schoko Flakes", packageSize: "150 g")
        #expect(tile == ProductTileText(brand: "Müller", name: "Joghurt mit der Ecke Schoko Flakes", packageSize: "150 g"))
        #expect(tile.name == "Joghurt mit der Ecke Schoko Flakes")
    }

    @Test("Marke nur als ganzes Wort, Name nie leer")
    func keepsNameWhenBrandIsNoWordOrWholeName() {
        #expect(ProductTileText(brand: "Müllermilch", name: "Müller Joghurt", packageSize: "").name == "Müller Joghurt")
        #expect(ProductTileText(brand: "Müllermilch", name: "Müller Joghurt", packageSize: "").packageSize == nil)
        #expect(ProductTileText(brand: "Beck's", name: "Beck's", packageSize: "20 × 0,5 l").name == "Beck's")
        #expect(ProductTileText(brand: nil, name: "  Bio  Eier ", packageSize: nil).brand == nil)
        #expect(ProductTileText(brand: nil, name: "  Bio  Eier ", packageSize: nil).name == "Bio Eier")
        #expect(ProductTileText(brand: "Landliebe", name: "Butter Landliebe", packageSize: "250 g").name == "Butter")
        #expect(ProductTileText(brand: "Gut & Günstig", name: "Eier gut & günstig, 10 Stück", packageSize: nil).name == "Eier, 10 Stück")
    }
}
