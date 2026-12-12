import SwiftUI

/// Ungebuchter Anzeigenplatz als Vorschau: Kachelfläche mit Rand und kleinem „Anzeige“ wie in der Android-App.
/// Steht immer außerhalb jeder Preisliste und liefert nie Produkte oder Preisbeobachtungen.
struct AdSlot: View {
    var body: some View {
        VStack(alignment: .leading, spacing: Metrics.Space.one) {
            Text("Anzeige")
                .korbloText(11, .bold, relativeTo: .caption2)
                .foregroundStyle(AppColors.inkSecondary)
                .accessibilityIdentifier("ad.label")
            Label("Ungebuchter Anzeigenplatz", systemImage: "megaphone")
                .korbloText(14, .semibold, relativeTo: .subheadline)
                .foregroundStyle(AppColors.ink)
            Text("Vorschau · keine Kampagne gebucht")
                .korbloText(12, relativeTo: .caption)
                .foregroundStyle(AppColors.inkSecondary)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(Metrics.Inset.row)
        .background(AppColors.tile, in: RoundedRectangle(cornerRadius: Metrics.Radius.medium, style: .continuous))
        .overlay {
            RoundedRectangle(cornerRadius: Metrics.Radius.medium, style: .continuous)
                .strokeBorder(AppColors.border, lineWidth: 1)
                .allowsHitTesting(false)
        }
        .accessibilityElement(children: .contain)
        .accessibilityIdentifier("ad.slot")
    }
}

#Preview("Ungebuchter Anzeigenplatz") { AdSlot().padding() }
