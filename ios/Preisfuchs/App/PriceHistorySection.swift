import Charts
import Foundation
import PreisfuchsData
import PreisfuchsDomain
import SwiftUI

/// „Preisverlauf“ der Produktseite: aufklappbare Karte mit Linie in Tomate, darunter Tiefst-, Durchschnitts-
/// und Höchstpreis. Geladen wird erst beim Aufklappen.
@MainActor
struct PriceHistorySection: View {
    let model: PriceListModel
    let product: GroceryProduct
    /// Meldet die Preis-Einordnung gegen den Durchschnitt, sobald der Verlauf geladen ist (nil ohne Verlauf).
    var onLevel: ((ProductPriceLevel?) -> Void)? = nil
    @State private var isExpanded = false
    @State private var history: ProductPriceHistory?
    @State private var isLoading = false
    @State private var errorMessage: String?
    @State private var retry = 0

    private var loadKey: HistoryLoadKey {
        HistoryLoadKey(productID: product.id, expanded: isExpanded, loadedAt: model.loadedAt, retry: retry)
    }

    /// Einordnung des günstigsten Preises gegen den Durchschnitt der Tagespreise. Basics zeigen als Verlauf
    /// nur die aktuellen Angebote je Kette; dafür gibt es keinen Durchschnitt über die Zeit.
    static func level(for product: GroceryProduct, history: ProductPriceHistory, now: Date = .now) -> ProductPriceLevel? {
        guard !BasicProduct.isBasic(product) else { return nil }
        let points = PriceHistory.dailyMinima(observations: history.observations, now: now)
        return ProductPriceLevel.level(current: product.cheapestPrice(now: now)?.price, history: points.map { $0.price })
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            ProductDisclosureHeader(title: "Preisverlauf", subtitle: "Niedrigster Preis je Tag, letzte 90 Tage",
                                    systemImage: "chart.xyaxis.line", identifier: "product.priceHistory",
                                    isExpanded: $isExpanded)
            if isExpanded {
                expandedContent
                    .padding(.horizontal, Metrics.Inset.card)
                    .padding(.bottom, Metrics.Inset.card)
            }
        }
        .productPageCard()
        .task(id: loadKey) {
            guard isExpanded else { return }
            await loadHistory()
        }
    }

    private var expandedContent: some View {
        VStack(alignment: .leading, spacing: Metrics.Space.three) {
            note("Je Tag der niedrigste beobachtete Preis der letzten 90 Tage. App- und personalisierte Preise sind ausgeschlossen.")
            if isLoading {
                ProgressView("Preisbeobachtungen werden geladen")
                    .korbloText(13, relativeTo: .footnote)
                    .foregroundStyle(AppColors.inkSecondary)
                    .tint(AppColors.accent)
            } else if let errorMessage {
                Text(errorMessage)
                    .korbloText(13, relativeTo: .footnote)
                    .foregroundStyle(AppColors.inkSecondary)
                Button("Erneut laden") { retry += 1 }
                    .buttonStyle(.korbloSecondaryCompact)
                    .accessibilityLabel("Preisverlauf erneut laden")
            } else if let history {
                historyContent(history)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private func note(_ text: String) -> some View {
        Text(text)
            .korbloText(12, relativeTo: .caption)
            .foregroundStyle(AppColors.inkSecondary)
    }

    @ViewBuilder
    private func historyContent(_ history: ProductPriceHistory) -> some View {
        let now = Date.now
        let points = PriceHistory.dailyMinima(observations: history.observations, now: now)
        if points.count < 2 {
            Text("Noch zu wenige Beobachtungen für einen Verlauf")
                .korbloText(13, relativeTo: .footnote)
                .foregroundStyle(AppColors.inkSecondary)
        } else {
            if let level = Self.level(for: product, history: history, now: now) {
                KorbloPill(level.label, tone: level.tone)
                    .accessibilityLabel(level.accessibilityText)
            }
            chart(points)
            stats(points)
        }
        if let latest = PriceHistory.latestObservation(observations: history.observations, now: now) {
            note("Jüngste Beobachtung: \(PriceFormatting.date(latest.observedAt))")
                .accessibilityIdentifier("product.priceHistory.provenance")
        }
        if history.truncated {
            note("Es wird nur ein Teil der öffentlich verfügbaren Beobachtungen angezeigt.")
        }
        note("Beobachtete Preise sind keine garantierten Marktpreise. Zwischen Beobachtungen können Daten fehlen.")
    }

    private func chart(_ points: [DailyPriceMinimum]) -> some View {
        Chart(points) { point in
            LineMark(
                x: .value("Beobachtungstag", point.date),
                y: .value("Niedrigster beobachteter Preis in Euro", NSDecimalNumber(decimal: point.price).doubleValue)
            )
            .interpolationMethod(.linear)
            .foregroundStyle(AppColors.accent)
            PointMark(
                x: .value("Beobachtungstag", point.date),
                y: .value("Niedrigster beobachteter Preis in Euro", NSDecimalNumber(decimal: point.price).doubleValue)
            )
            .foregroundStyle(AppColors.accent)
            .accessibilityLabel(Text(PriceFormatting.date(point.date)))
            .accessibilityValue(Text(PriceFormatting.euro(point.price)))
        }
        .chartXAxis {
            AxisMarks(values: .automatic(desiredCount: 4)) {
                AxisGridLine()
                AxisTick()
                AxisValueLabel(format: .dateTime.day().month())
            }
        }
        .chartYAxis {
            AxisMarks { value in
                AxisGridLine()
                AxisValueLabel {
                    if let price = value.as(Double.self) {
                        Text(price, format: .currency(code: "EUR").locale(Locale(identifier: "de_DE")))
                    }
                }
            }
        }
        .environment(\.locale, Locale(identifier: "de_DE"))
        .environment(\.calendar, Calendar.preisfuchs)
        .environment(\.timeZone, Calendar.preisfuchs.timeZone)
        .frame(height: 200)
        .accessibilityLabel("Preisverlauf: niedrigste beobachtete Preise je Tag")
        .accessibilityIdentifier("product.priceHistory.chart")
    }

    /// Tiefstpreis, Durchschnitt und Höchstpreis der Tagespreise (wie `PriceChart` in der Android-App).
    private func stats(_ points: [DailyPriceMinimum]) -> some View {
        let values = points.map { $0.price }
        let lowest = values.min() ?? Decimal(0)
        let highest = values.max() ?? Decimal(0)
        let sum = values.reduce(Decimal(0)) { $0 + $1 }
        let average = PriceAlertText.cents(sum / Decimal(max(values.count, 1)))
        return HStack(alignment: .top, spacing: Metrics.Space.two) {
            stat("Tiefstpreis", lowest)
            Spacer(minLength: 0)
            stat("Durchschnitt", average)
            Spacer(minLength: 0)
            stat("Höchstpreis", highest)
        }
    }

    private func stat(_ label: String, _ value: Decimal) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(label)
                .korbloText(12, relativeTo: .caption)
                .foregroundStyle(AppColors.inkSecondary)
            Text(PriceFormatting.euro(value))
                .korbloText(15, .bold, relativeTo: .subheadline)
                .foregroundStyle(AppColors.ink)
                .monospacedDigit()
        }
        .accessibilityElement(children: .combine)
    }

    private func loadHistory() async {
        isLoading = true
        errorMessage = nil
        history = nil
        defer { if !Task.isCancelled { isLoading = false } }
        do {
            let result = try await model.loadPriceHistory(for: product)
            try Task.checkCancellation()
            history = result
            onLevel?(Self.level(for: product, history: result))
        } catch {
            guard !Task.isCancelled else { return }
            errorMessage = "Der Preisverlauf konnte gerade nicht geladen werden."
        }
    }
}

private struct HistoryLoadKey: Hashable {
    let productID: String
    let expanded: Bool
    let loadedAt: Date?
    let retry: Int
}
