import Foundation

/// Einordnung des günstigsten Preises gegen den Durchschnitt des Preisverlaufs (Android `priceLevel`):
/// ab 10 % darunter „Gerade günstig“, ab 10 % darüber „Gerade teuer“, sonst „Normaler Preis“.
enum ProductPriceLevel: Equatable, Sendable {
    case low(percent: Int)
    case normal
    case high(percent: Int)

    /// `history`: Tagespreise des Verlaufs. nil ohne aktuellen Preis oder mit weniger als zwei Tagen.
    static func level(current: Decimal?, history: [Decimal]) -> ProductPriceLevel? {
        guard let current, current > 0, history.count >= 2 else { return nil }
        let sum = history.reduce(Decimal(0)) { $0 + $1 }
        let average = sum / Decimal(history.count)
        guard average > 0 else { return nil }
        let ratio = NSDecimalNumber(decimal: current / average).doubleValue
        guard ratio.isFinite else { return nil }
        let percent = Int(((ratio - 1) * 100).rounded())
        if percent <= -10 { return .low(percent: -percent) }
        if percent >= 10 { return .high(percent: percent) }
        return .normal
    }

    /// Text der Pille, wie `PriceLevelPill` in der Android-App.
    func label(in language: AppLanguage) -> String {
        switch self {
        case let .low(percent): language.text("Gerade günstig · %lld %% unter Ø", fallback: "Gerade günstig · %lld %% unter Ø", percent)
        case .normal: language.text("Normaler Preis")
        case let .high(percent): language.text("Gerade teuer · +%lld %% über Ø", fallback: "Gerade teuer · +%lld %% über Ø", percent)
        }
    }

    /// Farbe der Pille: Minze für günstig, Rot für teuer, sonst neutral.
    var tone: KorbloPill.Tone {
        switch self {
        case .low: .green
        case .normal: .gray
        case .high: .red
        }
    }

    /// Ausgeschrieben für VoiceOver.
    func accessibilityText(in language: AppLanguage) -> String {
        switch self {
        case let .low(percent):
            let format = "Gerade günstig, %lld Prozent unter dem Durchschnitt"
            return language.text(format, fallback: format, percent)
        case .normal: return language.text("Normaler Preis")
        case let .high(percent):
            let format = "Gerade teuer, %lld Prozent über dem Durchschnitt"
            return language.text(format, fallback: format, percent)
        }
    }
}
