import PreisfuchsDomain
import SwiftUI

struct PriceSourceSheet: View {
    let price: PriceObservation
    @Environment(\.dismiss) private var dismiss

    private var details: PriceSourceDetails { PriceSourceDetails(observation: price) }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    Text("Woher kommt dieser Preis?")
                        .font(.title2.bold())
                        .accessibilityAddTraits(.isHeader)
                    Text(PriceFormatting.euro(price.price))
                        .font(.title2.monospacedDigit())
                    detail("Quelle", value: details.source)
                    if let status = details.userReportStatusText {
                        detail("Nutzermeldung", value: status)
                    }
                    Text(details.observedAtText)
                    if let validity = details.validityText {
                        Text(validity)
                    }
                    detail("Markt", value: details.retailer)
                    detail("Ort", value: details.location)
                    if let url = details.sourceURL {
                        VStack(alignment: .leading, spacing: 4) {
                            Link("Quelle öffnen", destination: url)
                            Text(url.absoluteString)
                                .font(.caption)
                                .foregroundStyle(.secondary)
                        }
                    } else if let sourceDetail = details.sourceDetail {
                        detail("Lizenz / Quellenhinweis", value: sourceDetail)
                    }
                    Text(PriceSourceDetails.disclaimer)
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                        .padding(12)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .background(Color.secondary.opacity(0.06), in: RoundedRectangle(cornerRadius: 12))
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding()
            }
            .navigationTitle("Preisherkunft")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) {
                    Button("Schließen") { dismiss() }
                }
            }
        }
        .presentationDragIndicator(.visible)
        .accessibilityIdentifier("priceSource.sheet")
    }

    private func detail(_ title: String, value: String) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(title).font(.caption).foregroundStyle(.secondary)
            Text(value)
        }
        .accessibilityElement(children: .combine)
    }
}
