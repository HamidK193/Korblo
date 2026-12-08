import PreisfuchsDomain
import SwiftUI

/// Details zu einer Preisbeobachtung. Die Herkunft steht bewusst nicht am Preis
/// (Betreiberentscheidung 08.12.2026); Lizenzen nennt die Seite „Datenquellen“.
struct PriceDetailsSheet: View {
    let price: PriceObservation
    @Environment(\.dismiss) private var dismiss

    private var details: PriceSourceDetails { PriceSourceDetails(observation: price) }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    Text("Zu diesem Preis")
                        .font(.title2.bold())
                        .accessibilityAddTraits(.isHeader)
                    Text(PriceFormatting.euro(price.price))
                        .font(.title2.monospacedDigit())
                    Text(details.observedAtText)
                    if let validity = details.validityText {
                        Text(validity)
                    }
                    detail("Markt", value: details.retailer)
                    detail("Ort", value: details.location)
                    Text(PriceSourceDetails.disclaimer)
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                        .padding(12)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .background(Color.secondary.opacity(0.06), in: RoundedRectangle(cornerRadius: 12))
                    Text("Datenquellen und Lizenzen stehen im Profil unter „Datenquellen“.")
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding()
            }
            .navigationTitle("Preisdetails")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) {
                    Button("Schließen") { dismiss() }
                }
            }
        }
        .presentationDragIndicator(.visible)
        .accessibilityIdentifier("priceDetails.sheet")
    }

    private func detail(_ title: String, value: String) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(title).font(.caption).foregroundStyle(.secondary)
            Text(value)
        }
        .accessibilityElement(children: .combine)
    }
}
