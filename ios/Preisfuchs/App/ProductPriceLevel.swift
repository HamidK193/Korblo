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
    var label: String {
        switch self {
        case let .low(percent): "Gerade günstig · \(percent) % unter Ø"
        case .normal: "Normaler Preis"
        case let .high(percent): "Gerade teuer · +\(percent) % über Ø"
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
    var accessibilityText: String {
        switch self {
        case let .low(percent): "Gerade günstig, \(percent) Prozent unter dem Durchschnitt"
        case .normal: "Normaler Preis"
        case let .high(percent): "Gerade teuer, \(percent) Prozent über dem Durchschnitt"
        }
    }
}
