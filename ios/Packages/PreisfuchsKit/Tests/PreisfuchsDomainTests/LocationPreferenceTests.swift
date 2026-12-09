import PreisfuchsDomain
import Testing

@Suite("Standort · genau fünf Ziffern")
struct LocationPreferenceTests {
    @Test("Vier, sechs und sonstige ungültige Eingaben werden abgelehnt", arguments: ["1234", "123456", "12a45", "123 5", " 12345", "12345 ", "１２３４５", "١٢٣٤٥", "", "12345\n"])
    func rejectsPostalCodes(_ value: String) {
        #expect(!LocationPreference.isValidPostalCode(value))
        #expect(LocationPreference(postalCode: value, radiusKM: 10) == nil)
    }

    @Test("Fünf ASCII-Ziffern einschließlich führender Null sind gültig", arguments: ["10115", "01067", "99999"])
    func acceptsPostalCodes(_ value: String) {
        #expect(LocationPreference(postalCode: value, radiusKM: 10)?.postalCode == value)
    }

    @Test("Ungültiger Radius wird abgelehnt", arguments: [0.0, -1.0, Double.infinity, Double.nan])
    func invalidRadius(_ value: Double) {
        #expect(LocationPreference(postalCode: "01067", radiusKM: value) == nil)
    }

    @Test("Umkreis-Stufen wie Web und Android, Standard 5 km")
    func radiusOptions() {
        #expect(LocationPreference.radiusOptions == [2, 5, 10, 15, 25])
        #expect(LocationPreference.defaultRadiusKM == 5)
    }

    @Test("Werte vom früheren Schieber gelten als nächste Stufe (bei Gleichstand die kleinere)",
          arguments: [(1.0, 2.0), (3.0, 2.0), (7.5, 5.0), (10.0, 10.0), (12.0, 10.0), (20.0, 15.0), (30.0, 25.0), (100.0, 25.0)])
    func nearestRadius(_ stored: Double, _ expected: Double) {
        #expect(LocationPreference.nearestRadius(stored) == expected)
        #expect(LocationPreference(postalCode: "01067", radiusKM: stored)?.radiusKM == expected)
    }

    @Test("Unlesbare Werte ergeben den Standard")
    func nearestRadiusFallback() {
        #expect(LocationPreference.nearestRadius(0) == 5)
        #expect(LocationPreference.nearestRadius(-3) == 5)
        #expect(LocationPreference.nearestRadius(.nan) == 5)
    }
}
