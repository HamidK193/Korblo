import PreisfuchsDomain
import Testing

@Suite("Gemeinsame Körbe: Texte und Hinweis-Karte")
struct SharedBasketTests {
    @Test("„Gemeinsam mit Anna“ und „Gemeinsam mit Anna und 2 weiteren“")
    func together() {
        #expect(SharedBasketText.together([]) == nil)
        #expect(SharedBasketText.together([" "]) == nil)
        #expect(SharedBasketText.together(["Anna"]) == "Gemeinsam mit Anna")
        #expect(SharedBasketText.together(["Anna", "Ben", "Cem"]) == "Gemeinsam mit Anna und 2 weiteren")
        #expect(SharedBasketText.byline("Anna") == "von Anna")
    }

    @Test("Initialen für die Kreise")
    func initials() {
        #expect(SharedBasketText.initials("Anna") == "A")
        #expect(SharedBasketText.initials("anna berg") == "AB")
        #expect(SharedBasketText.initials("hamid.k") == "HK")
        #expect(SharedBasketText.initials("Ölfa Ünal Zed") == "ÖÜ")
        #expect(SharedBasketText.initials("  ") == "?")
    }

    @Test("Hinweis-Karte ab 3 Artikeln, nur ungeteilt, bearbeitbar, nicht geschlossen und ohne Warnkarte")
    func hint() {
        #expect(ShareHint.isVisible(articleCount: 3, isShared: false, isDismissed: false, canEdit: true, hasWarning: false))
        #expect(!ShareHint.isVisible(articleCount: 2, isShared: false, isDismissed: false, canEdit: true, hasWarning: false))
        #expect(!ShareHint.isVisible(articleCount: 5, isShared: true, isDismissed: false, canEdit: true, hasWarning: false))
        #expect(!ShareHint.isVisible(articleCount: 5, isShared: false, isDismissed: true, canEdit: true, hasWarning: false))
        #expect(!ShareHint.isVisible(articleCount: 5, isShared: false, isDismissed: false, canEdit: false, hasWarning: false))
        #expect(!ShareHint.isVisible(articleCount: 5, isShared: false, isDismissed: false, canEdit: true, hasWarning: true))
    }
}
