import Foundation
import PreisfuchsData
import PreisfuchsDomain

extension AppLanguage {
    func alarmCondition(_ alert: PriceAlert) -> String? {
        if let price = alert.maxPrice {
            return text("höchstens %@", fallback: "höchstens %@", PriceAlertText.euro(price))
        }
        if let price = alert.baselinePrice {
            return text("günstiger als %@", fallback: "günstiger als %@", PriceAlertText.euro(price))
        }
        return nil
    }

    func alarmFromPrice(_ price: Decimal, reference: String?) -> String {
        let amount = PriceAlertText.euro(price)
        let reference = reference?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
        return reference.isEmpty ? text("ab %@", fallback: "ab %@", amount)
            : text("ab %@ je %@", fallback: "ab %@ je %@", amount, reference)
    }

    func alarmPriceAt(_ amount: String, retailer: String?) -> String {
        let retailer = retailer?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
        return retailer.isEmpty ? amount : text("%@ bei %@", fallback: "%@ bei %@", amount, retailer)
    }

    func restoreAlarmLabel(_ name: String) -> String {
        text("Rückgängig: Preisalarm für %@ wiederherstellen",
             fallback: "Rückgängig: Preisalarm für %@ wiederherstellen", name)
    }
}
