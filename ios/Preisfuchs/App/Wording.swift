import Foundation

/// Feste Wörter der App an einer Stelle, damit iPhone, Android und Website dasselbe sagen
/// (docs/BRANDING.md „Begriffe“, docs/APP_ABGLEICH.md).
///
/// Betreiberentscheidung 12.12.2026: Die Einkaufsliste heißt **„Korb“**, nicht mehr „Liste“.
/// Jeder sichtbare Text und jedes VoiceOver-Label zum Korb kommt aus dieser Datei; kein Screen
/// schreibt „Liste“ oder „Korb“ selbst aus. So bleibt eine spätere Wortänderung eine Zeile.
enum Wording {
    // MARK: Korb (früher „Liste“) – Wortlaut aus docs/BRANDING.md „Begriffe“

    /// Name des Tabs und Überschrift der Seite.
    static let basket = "Korb"
    static let copyBasketForShopping = "Für Einkauf kopieren"
    /// Hinzufügen-Knopf an Karten und auf der Produktseite.
    static let addToBasket = "In den Korb"
    /// VoiceOver-Aktion und Label am Hinzufügen-Knopf.
    static let addToBasketAction = "In den Korb legen"
    /// Derselbe Knopf, wenn das Produkt schon im Korb liegt.
    static let removeFromBasket = "Aus dem Korb nehmen"
    /// Zustand am Knopf oder an der Karte.
    static let inBasket = "Im Korb"
    /// Kleine Zeile auf der Startseite, falls sie gezeigt wird (keine große Überschrift mehr).
    static let basketQuestion = "Was kommt in den Korb?"
    /// Leerer Korb.
    static let basketEmptyTitle = "Dein Korb ist leer"
    static let basketEmptyText = "Suche ein Produkt und tippe auf „In den Korb“."
    /// Knopf, der vom leeren Korb zur Suche führt.
    static let findProducts = "Produkte suchen"
    /// Umschalter auf der Korb-Seite (unverändert).
    static let basketSegmentShopping = "Einkauf"
    static let basketSegmentFavorites = "Favoriten"
    /// Mehrere Körbe.
    static let baskets = "Körbe"
    static let myBaskets = "Meine Körbe"
    static let newBasket = "Neuer Korb"
    /// Korb mit anderen teilen: Titel des Blatts.
    static let shareBasket = "Korb teilen"

    // MARK: Gemeinsam einkaufen (docs/UX_V3_EINFACH.md, „Gemeinsam einkaufen sichtbar machen“)

    /// Sichtbarer Knopf im Korb-Kopf neben „…“.
    static let share = "Teilen"
    static let shareTogether = "Gemeinsam bearbeiten"
    static let shareTogetherText =
        "Lade Partner, Familie oder WG ein. Neue Artikel und Haken seht ihr sofort. Zu zweit kostenlos."
    static let shareCopy = "Als Kopie senden"
    static let shareCopyText = "Spätere Änderungen kommen nicht an."
    /// Einmalige Hinweis-Karte im Korb ab 3 Artikeln.
    static let shareHintTitle = "Zusammen einkaufen?"
    static let shareHintText =
        "Teile den Korb mit jemandem aus deinem Haushalt. Neue Artikel und Haken seht ihr beide sofort."
    static let shareHintInvite = "Jemanden einladen"
    static let shareHintClose = "Schließen"
    /// Profil-Eintrag und Seite für Gruppen, Einladungen und Code.
    static let manageBaskets = "Körbe verwalten"
    static let ownBaskets = "Eigene Körbe"
    static let sharedBaskets = "Gemeinsame Körbe"
    static let newGroupBasket = "Neuer gemeinsamer Korb"
    static let inviteMember = "Mitglied einladen"
    static let groups = "Gemeinsam einkaufen"
    static let enterInviteCode = "Einladungscode eingeben"
    static let inviteSomeone = "Jemanden einladen"
    /// Korb ohne Rückfrage leeren; danach kurz „Rückgängig“ (Festlegung 13.12.2026 für alle Plattformen).
    static let clearBasket = "Korb leeren"
    static let basketCleared = "Korb geleert"
    static let clearBasketHint = "Entfernt alle Artikel aus diesem Korb. Danach ist kurz Rückgängig möglich."
    static let restoreBasket = "Rückgängig: Artikel wieder in den Korb legen"
    /// Hinweisleiste nach Aktionen ohne Rückfrage.
    static let undo = "Rückgängig"
    static let undoHint = "Rückgängig ist kurz möglich."
    /// Preisalarm ohne Rückfrage löschen, danach kurz „Rückgängig“.
    static let alertDeletedHere = "Preisalarm gelöscht"
    static func alertDeleted(_ itemName: String) -> String { "Preisalarm für \(itemName) gelöscht" }
    static func restoreAlert(_ itemName: String) -> String { "Rückgängig: Preisalarm für \(itemName) wiederherstellen" }
    static let sharedBasket = "Geteilter Korb"
    /// Einkaufsmodus (unverändert).
    static let shoppingMode = "Einkaufsmodus"
    static let shoppingDone = "Einkauf fertig"

    /// „Milch in den Korb legen“ für VoiceOver am Knopf einer Karte.
    static func addToBasketAction(_ productName: String) -> String { "\(productName) in den Korb legen" }

    /// Menge eines Artikels im Korb, z. B. in der Mengenwahl der Produktseite („2 im Korb“).
    static func inBasketCount(_ quantity: Int) -> String { "\(quantity) im Korb" }

    /// VoiceOver am Eckknopf einer Karte im Korb: „Milch 1 l, 2 im Korb, Menge ändern“.
    static func changeQuantityAction(_ title: String, quantity: Int) -> String {
        "\(title), \(inBasketCount(quantity)), Menge ändern"
    }

    /// Zähler: Anzahl verschiedener Artikel, nicht die Summe der Mengen („1 Artikel“, „4 Artikel“).
    static func articleCount(_ count: Int) -> String { "\(count) Artikel" }

    /// Auswahl im Dialog „Korb leeren?“: bei einem Artikel ohne „Alle“.
    static func removeAllArticles(_ count: Int) -> String {
        count == 1 ? "Artikel entfernen" : "Alle \(articleCount(count)) entfernen"
    }

    /// Hinweis unter der Summe nach dem Einkauf: „1 Artikel … ist“, „3 Artikel … sind“.
    static func unpricedNote(_ count: Int) -> String {
        "\(articleCount(count)) ohne bekannten Preis \(count == 1 ? "ist" : "sind") nicht eingerechnet."
    }

    /// Kassenbon: „1 Zeile erkannt“, „12 Zeilen erkannt“.
    static func recognizedLines(_ count: Int) -> String {
        count == 1 ? "1 Zeile erkannt" : "\(count) Zeilen erkannt"
    }

    // MARK: Weiterempfehlen (Profil → Hilfe, Auftrag A5 in docs/MARKETING.md)

    /// Eintrag im Profil; teilt `recommendText` über das Teilen des Systems. Der Satz verspricht bewusst keine
    /// „Preise in deiner Nähe“ (Kernbotschaft in docs/MARKETING.md, Abschnitt 1).
    static let recommend = "Korblo weiterempfehlen"
    static let recommendText =
        "Korblo: Supermarkt-Angebote vergleichen, Korb planen, gemeinsam Preise sammeln. https://korblo.de"

    // MARK: Tabs – Start · Suche · Angebote · Korb · Profil

    static let tabHome = "Start"
    static let tabSearch = "Suche"
    static let tabOffers = "Angebote"
    static let tabProfile = "Profil"
}
