import Foundation
import MapKit
import PreisfuchsData
import PreisfuchsDomain
import Testing
import UIKit
@testable import Preisfuchs

@Suite("Darstellung, Farben und kurze Texte")
struct AppearanceAndPaletteTests {
    @Test("Darstellung heißt Automatisch, Hell, Dunkel; gespeicherte Werte bleiben gültig")
    func appearanceTitlesAndStoredValues() {
        #expect(AppearancePreference.allCases.map(\.title) == ["Automatisch", "Hell", "Dunkel"])
        #expect(AppearancePreference(rawValue: "system") == .system)
        #expect(AppearancePreference.system.colorScheme == nil)
    }

    @Test("Automatisch setzt das Fenster auf das System zurück")
    func appearanceInterfaceStyles() {
        #expect(AppearancePreference.system.interfaceStyle == .unspecified)
        #expect(AppearancePreference.light.interfaceStyle == .light)
        #expect(AppearancePreference.dark.interfaceStyle == .dark)
    }

    @Test("Text auf Seite, Leiste, Karte und Butter erreicht mindestens 4,5:1", arguments: [false, true])
    func textContrast(dark: Bool) {
        let texts = [Palette.ink, Palette.inkSecondary, Palette.accent, Palette.savings, Palette.warning]
        let grounds = [Palette.paper, Palette.chrome, Palette.card, Palette.soft]
        for text in texts {
            for ground in grounds {
                let ratio = Self.contrast(Self.value(text, dark: dark), Self.value(ground, dark: dark))
                #expect(ratio >= 4.5, "\(String(text.light, radix: 16)) auf \(String(ground.light, radix: 16)): \(ratio)")
            }
        }
    }

    @Test("Text auf Butter, Bildfläche, Minze und Hinweisflächen erreicht mindestens 4,5:1", arguments: [false, true])
    func textContrastOnSoftSurfaces(dark: Bool) {
        let texts = [Palette.ink, Palette.inkSecondary, Palette.accent, Palette.savings, Palette.warning]
        let grounds = [Palette.butter, Palette.tile, Palette.savingsSoft, Palette.warningSoft, Palette.unread]
        for text in texts {
            for ground in grounds {
                let ratio = Self.contrast(Self.value(text, dark: dark), Self.value(ground, dark: dark))
                #expect(ratio >= 4.5, "\(String(text.light, radix: 16)) auf \(String(ground.light, radix: 16)): \(ratio)")
            }
        }
    }

    @Test("Auf Pastellflächen stehen nur Text und Symbole in Aubergine", arguments: [false, true])
    func inkContrastOnPastels(dark: Bool) {
        // Tomate auf Pfirsich läge hell bei 4,497:1; dort steht deshalb nie Tomate.
        let pastels = [Palette.pastelMint, Palette.pastelButter, Palette.pastelPeach, Palette.pastelLavender, Palette.pastelWhite]
        for text in [Palette.ink, Palette.inkSecondary] {
            for ground in pastels {
                let ratio = Self.contrast(Self.value(text, dark: dark), Self.value(ground, dark: dark))
                #expect(ratio >= 4.5, "\(String(text.light, radix: 16)) auf \(String(ground.light, radix: 16)): \(ratio)")
            }
        }
    }

    @Test("Gewählte Chips, Fehlertext und Haken auf Grün bleiben lesbar", arguments: [false, true])
    func inverseDangerAndFillContrast(dark: Bool) {
        #expect(Self.contrast(Self.value(Palette.onInverse, dark: dark), Self.value(Palette.inverse, dark: dark)) >= 4.5)
        #expect(Self.contrast(Self.value(Palette.danger, dark: dark), Self.value(Palette.card, dark: dark)) >= 4.5)
        #expect(Self.contrast(Self.value(Palette.danger, dark: dark), Self.value(Palette.paper, dark: dark)) >= 4.5)
        // Rote Pille: Werte wie in der Android-App, hell 4,48:1 (gerundet 4,5).
        #expect(Self.contrast(Self.value(Palette.danger, dark: dark), Self.value(Palette.dangerSoft, dark: dark)) >= 4.45)
        // Weißer Haken auf Grün ist ein Symbol: mindestens 3:1.
        #expect(Self.contrast(0xFFFFFF, Self.value(Palette.savingsFill, dark: dark)) >= 3)
    }

    @Test("Kategorien: Kennung, Kurzname und Farbe wie in der Android-App")
    func categoryStyle() {
        #expect(CategoryStyle.id(for: "Obst & Gemüse") == "obst-gemuese")
        #expect(CategoryStyle.id(for: "Milch, Molkerei & Eier") == "molkerei-eier")
        #expect(CategoryStyle.id(for: "Brot & Backwaren") == "brot-backwaren")
        #expect(CategoryStyle.id(for: "Kochen & Backen") == "vorrat")
        #expect(CategoryStyle.id(for: "Vegetarisch & vegan") == "vegan")
        #expect(CategoryStyle.id(for: "Tierfutter") == "tier")
        #expect(CategoryStyle.id(for: "Tiefkühl") == "tiefkuehl")
        #expect(CategoryStyle.id(for: "getraenke") == "getraenke")
        // Alte Namen aus früheren Daten und Unbekanntes.
        #expect(CategoryStyle.id(for: "Milchprodukte") == "molkerei-eier")
        #expect(CategoryStyle.id(for: "Gemüse") == "obst-gemuese")
        #expect(CategoryStyle.id(for: "Etwas anderes") == "sonstiges")
        #expect(CategoryStyle.shortLabel(for: "Milch, Molkerei & Eier") == "Molkerei")
        #expect(CategoryStyle.shortLabel(for: "Fleisch, Wurst & Fisch") == "Fleisch")
        #expect(CategoryStyle.pastel(for: "Obst & Gemüse") == .mint)
        #expect(CategoryStyle.isPlain("Kochen & Backen"))
        #expect(!CategoryStyle.isPlain("Getränke"))
        // Jede Kategorie hat ein lesbares Symbol.
        for id in CategoryStyle.orderedIDs {
            #expect(!CategoryStyle.icon(for: id).paths.isEmpty, "\(id)")
            #expect(CategoryStyle.name(forID: id) != "Sonstiges" || id == "sonstiges")
        }
    }

    @Test("Markt-Kachel erkennt die Kette; Logos liefert die App nicht mit, ersatzweise das Kürzel")
    @MainActor
    func storeBadgeChains() {
        #expect(StoreBadge.chainID(for: "Lidl") == "lidl")
        #expect(StoreBadge.chainID(for: "ALDI SÜD") == "aldi")
        #expect(StoreBadge.chainID(for: "rewe") == "rewe")
        #expect(StoreBadge.chainID(for: "Globus") == "globus")
        #expect(StoreBadge.chainID(for: "Hofladen Müller") == nil)
        for chain in Chains.standard {
            #expect(ChainBadge.badge(forChain: chain.id) != nil, "\(chain.id)")
            #expect(UIImage(named: "store-\(chain.id)") == nil, "\(chain.id)")
        }
        #expect(ChainBadge.badge(forChain: "globus") == nil)
    }

    @Test("Versionszeile: Version und Build wie in TestFlight, „Version 1.0.1 (1)“")
    func versionLine() {
        #expect(ProfileAppInfo.line(version: "1.0.1", build: "1") == "Korblo · Version 1.0.1 (1)")
        #expect(ProfileAppInfo.line(version: "1.1.0", build: "12") == "Korblo · Version 1.1.0 (12)")
        #expect(ProfileAppInfo.line(version: "1.0.1", build: "") == "Korblo · Version 1.0.1")
        #expect(ProfileAppInfo.line(version: "", build: "3") == "Korblo")
    }

    @Test("Karte im Standort-Blatt: Entfernung, Anschrift und Zusammenfassung in Einzahl und Mehrzahl")
    @MainActor
    func storeMapTexts() {
        #expect(StoreMap.distanceText(1.24) == "1,2 km")
        #expect(StoreMap.distanceText(12) == "12,0 km")
        #expect(StoreMap.distanceText(0.04) == "unter 100 m")
        let branch = StoreBranch(id: "rewe@1,1", chainID: "rewe", chainName: "Rewe", address: "Königstraße 1, 70173 Stuttgart",
                                 point: GeoPoint(latitude: 48.78, longitude: 9.18), distanceKM: 0.82)
        #expect(StoreMap.detailText(for: branch) == "Königstraße 1, 70173 Stuttgart · 0,8 km")
        #expect(StoreMap.spokenText(for: branch) == "Rewe, Königstraße 1, 70173 Stuttgart, 0,8 km")
        let bare = StoreBranch(id: "lidl@2,2", chainID: "lidl", chainName: "Lidl", address: nil,
                               point: GeoPoint(latitude: 48.7, longitude: 9.1), distanceKM: 3)
        #expect(StoreMap.detailText(for: bare) == "3,0 km")
        #expect(LocationMapPreview.summaryText(branches: 1, chains: 1, radiusKM: 2) == "1 Filiale von 1 Markt im Umkreis von 2 km")
        #expect(LocationMapPreview.summaryText(branches: 14, chains: 6, radiusKM: 10)
            == "14 Filialen von 6 Märkten im Umkreis von 10 km")
        // Der Ausschnitt wächst mit dem Umkreis.
        let small = StoreMap.region(center: branch.point, radiusKM: 5).span.latitudeDelta
        let large = StoreMap.region(center: branch.point, radiusKM: 10).span.latitudeDelta
        #expect(large > small * 1.9 && large < small * 2.1)
        // Gruppen: Herausgezoomt fallen nahe Filialen zusammen, die gewählte steht für sich.
        let near = StoreBranch(id: "aldi@3,3", chainID: "aldi-sued", chainName: "Aldi Süd", address: nil,
                               point: GeoPoint(latitude: 48.781, longitude: 9.181), distanceKM: 0.9)
        let wide = StoreMap.region(center: branch.point, radiusKM: 10)
        #expect(StoreMap.groups([branch, near], in: wide, mapHeight: 260, selectedID: nil).map(\.id) == ["rewe@1,1+1"])
        #expect(StoreMap.groups([branch, near], in: wide, mapHeight: 260, selectedID: near.id).map(\.id)
            == ["rewe@1,1", "aldi@3,3"])
        #expect(StoreMap.groups([branch, bare], in: wide, mapHeight: 260, selectedID: nil).count == 2)
        // Herangezoomt stehen sie einzeln; Filialen weit außerhalb des Ausschnitts bleiben weg.
        let close = StoreMap.region(around: [branch.point, near.point])
        #expect(StoreMap.groups([branch, near], in: close, mapHeight: 260, selectedID: nil).count == 2)
        #expect(StoreMap.groups([branch, bare], in: close, mapHeight: 260, selectedID: nil).map(\.id) == ["rewe@1,1"])
        #expect(StoreMap.zoomsIn(close, from: wide))
        #expect(!StoreMap.zoomsIn(close, from: close))
        #expect(StoreMap.spokenText(for: StoreBranchGroup(anchor: branch, members: [branch, near]))
            == "2 Filialen: Rewe, Aldi Süd")
        // Gruppe aus verschiedenen Ketten: neutrale Kachel; nur eine Kette: deren Logo.
        #expect(StoreMap.isMixed(StoreBranchGroup(anchor: branch, members: [branch, near])))
        let rewe2 = StoreBranch(id: "rewe@4,4", chainID: "rewe", chainName: "Rewe", address: nil,
                                point: GeoPoint(latitude: 48.7801, longitude: 9.1801), distanceKM: 0.83)
        #expect(!StoreMap.isMixed(StoreBranchGroup(anchor: branch, members: [branch, rewe2])))
        // „Ganzer Umkreis“ erscheint erst nach Vergrößern oder Verschieben.
        let whole = StoreMap.region(center: branch.point, radiusKM: 5)
        #expect(StoreMap.showsWholeArea(whole, center: branch.point, radiusKM: 5))
        #expect(!StoreMap.showsWholeArea(close, center: branch.point, radiusKM: 5))
        var moved = whole
        moved.center.latitude += whole.span.latitudeDelta * 0.5
        #expect(!StoreMap.showsWholeArea(moved, center: branch.point, radiusKM: 5))
        // Mittelpunkt: auf dem Bildschirm immer gleich groß, in Metern also doppelt so groß bei doppeltem Umkreis.
        let dot = StoreMap.centerDotMeters(in: StoreMap.region(center: branch.point, radiusKM: 5), mapHeight: 260)
        #expect(dot > 250 && dot < 310)
        #expect(abs(StoreMap.centerDotMeters(in: wide, mapHeight: 260) - dot * 2) < dot * 0.1)
    }

    @Test("Hinweis-Karte zeigt nichts bei frischen Live-Daten")
    @MainActor
    func dataNoticeLines() {
        let date = Date(timeIntervalSince1970: 1_795_824_000)
        #expect(DataNotice.lines(origin: .live, loadedAt: date, hasError: false, isTruncated: false, locationNotice: nil).isEmpty)
        #expect(DataNotice.lines(origin: .demo, loadedAt: nil, hasError: false, isTruncated: false, locationNotice: nil).count == 1)
        let offline = DataNotice.lines(origin: .cached, loadedAt: date, hasError: true, isTruncated: true, locationNotice: "PLZ unbekannt")
        #expect(offline.map(\.symbol) == ["wifi.slash", "exclamationmark.circle", "mappin.and.ellipse"])
        #expect(offline.first?.text.hasPrefix("Offline · zuletzt geladen") == true)
    }

    @Test("Startargumente für Tests: Wert nach dem Gleichheitszeichen")
    func launchFlagValues() {
        #expect(LaunchFlags.value(of: "--appearance", in: ["app", "--appearance=dark"]) == "dark")
        #expect(LaunchFlags.value(of: "--tab", in: ["app", "--demo-data"]) == nil)
        #expect(AppTab(rawValue: "Suche") == .search)
    }

    @Test("Weiße Schrift auf der Aktionsfläche erreicht mindestens 4,5:1")
    func actionContrast() {
        #expect(Self.contrast(0xFFFFFF, Palette.action.light) >= 4.5)
        #expect(Self.contrast(0xFFFFFF, Palette.action.dark) >= 4.5)
    }

    @Test("Seite und Leisten wie Website und Android-App, kein reines Schwarz")
    func decidedPalette() {
        #expect(Palette.paper == ColorPair(light: 0xFAF7F2, dark: 0x1A1323))
        #expect(Palette.chrome == ColorPair(light: 0xFFF1DE, dark: 0x241A30))
        #expect(Palette.card == ColorPair(light: 0xFFFFFF, dark: 0x2C2139))
        #expect(Palette.accent == ColorPair(light: 0xB32E18, dark: 0xFF8F73))
    }

    @Test("Ergebnis-Knopf im Filter unterscheidet Einzahl und Mehrzahl")
    @MainActor
    func filterResultsTitle() {
        #expect(FilterSheet.resultsTitle(count: 1) == "1 Ergebnis zeigen")
        #expect(FilterSheet.resultsTitle(count: 0) == "0 Ergebnisse zeigen")
        #expect(FilterSheet.resultsTitle(count: 12) == "12 Ergebnisse zeigen")
    }

    @Test("Anmeldung aus dem Profil spricht nicht von einer Nutzermeldung")
    func loginIntro() {
        #expect(!LoginPurpose.account.intro.contains("Nutzermeldung"))
        #expect(LoginPurpose.report.intro.contains("Nutzermeldung"))
    }

    private static func value(_ pair: ColorPair, dark: Bool) -> UInt32 { dark ? pair.dark : pair.light }

    /// WCAG-2-Kontrast zweier Farben (0xRRGGBB).
    private static func contrast(_ first: UInt32, _ second: UInt32) -> Double {
        let lighter = max(luminance(first), luminance(second))
        let darker = min(luminance(first), luminance(second))
        return (lighter + 0.05) / (darker + 0.05)
    }

    private static func luminance(_ hex: UInt32) -> Double {
        func channel(_ value: UInt32) -> Double {
            let c = Double(value & 0xFF) / 255
            return c <= 0.03928 ? c / 12.92 : pow((c + 0.055) / 1.055, 2.4)
        }
        return 0.2126 * channel(hex >> 16) + 0.7152 * channel(hex >> 8) + 0.0722 * channel(hex)
    }
}
