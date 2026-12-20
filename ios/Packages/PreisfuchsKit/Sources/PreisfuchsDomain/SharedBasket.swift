import Foundation

/// Texte für gemeinsame Körbe (docs/UX_V3_EINFACH.md, „Gemeinsam einkaufen sichtbar machen“, Punkt 4).
public enum SharedBasketText {
    /// „Gemeinsam mit Anna“ bzw. „Gemeinsam mit Anna und 2 weiteren“; nil ohne andere Personen.
    public static func together(_ names: [String]) -> String? {
        let names = names.map { $0.trimmingCharacters(in: .whitespacesAndNewlines) }.filter { !$0.isEmpty }
        guard let first = names.first else { return nil }
        let others = names.count - 1
        return others == 0 ? "Gemeinsam mit \(first)" : "Gemeinsam mit \(first) und \(others) weiteren"
    }

    /// Kleine Zeile am Artikel, den jemand anderes hinzugefügt oder abgehakt hat.
    public static func byline(_ name: String) -> String { "von \(name)" }

    /// Initialen für den kleinen Kreis: erster Buchstabe der ersten zwei Wörter („Anna Berg“ → „AB“).
    public static func initials(_ name: String) -> String {
        let words = name.split(whereSeparator: { $0.isWhitespace || $0 == "." || $0 == "_" || $0 == "-" })
        let letters = words.prefix(2).compactMap { $0.first(where: { $0.isLetter || $0.isNumber }) }
        return letters.isEmpty ? "?" : String(letters).uppercased()
    }
}

/// Einmalige Hinweis-Karte „Zusammen einkaufen?“ im Korb (Punkt 3).
public enum ShareHint {
    /// Ab so vielen Artikeln lohnt der Hinweis.
    public static let minimumArticles = 3

    /// Sichtbar, wenn der Korb mindestens 3 Artikel hat, nicht geteilt und bearbeitbar ist, die Karte nicht
    /// geschlossen wurde und keine Warnkarte (z. B. Speicherfehler) dasteht: Sie ist die eine Hinweis-Karte der Seite.
    /// Im Einkaufsmodus erscheint sie nie (dort zeigt die App den Korb nicht).
    public static func isVisible(articleCount: Int, isShared: Bool, isDismissed: Bool, canEdit: Bool,
                                 hasWarning: Bool) -> Bool {
        articleCount >= minimumArticles && !isShared && !isDismissed && canEdit && !hasWarning
    }
}
