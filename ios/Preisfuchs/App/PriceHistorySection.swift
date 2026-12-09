import Charts
import Foundation
import PreisfuchsDomain
import SwiftUI

@MainActor
struct PriceHistorySection: View {
    let model: PriceListModel
    let product: GroceryProduct
    @State private var isExpanded = false
    @State private var history: ProductPriceHistory?
    @State private var isLoading = false
    @State private var errorMessage: String?
    @State private var retry = 0

    private var loadKey: HistoryLoadKey {
        HistoryLoadKey(productID: product.id, expanded: isExpanded, loadedAt: model.loadedAt, retry: retry)
    }

    var body: some View {
        DisclosureGroup(isExpanded: $isExpanded) {
            VStack(alignment: .leading, spacing: 12) {
                Text("Je Tag der niedrigste beobachtete Preis der letzten 90 Tage. App- und personalisierte Preise sind ausgeschlossen.")
                    .font(.caption).foregroundStyle(AppColors.inkSecondary)
                if isLoading {
                    ProgressView("Preisbeobachtungen werden geladen")
                } else if let errorMessage {
                    Text(errorMessage).font(.footnote).foregroundStyle(AppColors.inkSecondary)
                    Button("Erneut laden") { retry += 1 }
                        .accessibilityLabel("Preisverlauf erneut laden")
                } else if let history {
                    historyContent(history)
                }
            }
            .padding(.top, 8)
        } label: {
            Label("Preisverlauf", systemImage: "chart.xyaxis.line")
                .font(.headline)
        }
        .accessibilityIdentifier("product.priceHistory")
        .task(id: loadKey) {
            guard isExpanded else { return }
            await loadHistory()
        }
    }

    @ViewBuilder
    private func historyContent(_ history: ProductPriceHistory) -> some View {
        let now = Date.now
        let points = PriceHistory.dailyMinima(observations: history.observations, now: now)
        if points.count < 2 {
            Text("Noch zu wenige Beobachtungen für einen Verlauf")
                .font(.footnote).foregroundStyle(AppColors.inkSecondary)
        } else {
            Chart(points) { point in
                LineMark(
                    x: .value("Beobachtungstag", point.date),
                    y: .value("Niedrigster beobachteter Preis in Euro", NSDecimalNumber(decimal: point.price).doubleValue)
                )
                .interpolationMethod(.linear)
                PointMark(
                    x: .value("Beobachtungstag", point.date),
                    y: .value("Niedrigster beobachteter Preis in Euro", NSDecimalNumber(decimal: point.price).doubleValue)
                )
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
        if let latest = PriceHistory.latestObservation(observations: history.observations, now: now) {
            Text("Jüngste Beobachtung: \(PriceFormatting.date(latest.observedAt))")
                .font(.caption).foregroundStyle(AppColors.inkSecondary)
                .accessibilityIdentifier("product.priceHistory.provenance")
        }
        if history.truncated {
            Text("Es wird nur ein Teil der öffentlich verfügbaren Beobachtungen angezeigt.")
                .font(.caption).foregroundStyle(AppColors.inkSecondary)
        }
        Text("Beobachtete Preise sind keine garantierten Marktpreise. Zwischen Beobachtungen können Daten fehlen.")
            .font(.caption).foregroundStyle(AppColors.inkSecondary)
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
