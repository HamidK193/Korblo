import SwiftUI

/// Suchfeld im Kopf der Startseite (Android `HomeHeader`): weiße Pille auf Creme mit Lupe und Scanner-Knopf.
/// Sieht aus wie ein Feld, ist aber ein Knopf: Getippt wird erst im Tab „Suche“, sonst blitzt hier die
/// Tastatur auf. Der Scanner-Knopf liegt neben dem Such-Knopf, nicht darin.
struct HomeSearchField: View {
    /// Öffnet den Tab „Suche“.
    let search: () -> Void
    /// Öffnet den Barcode-Scanner.
    let scan: () -> Void

    /// Höhe der Pille; der Scanner-Knopf (44 pt) sitzt mit gleichem Rand darin.
    private static let height: CGFloat = 52

    var body: some View {
        HStack(spacing: Metrics.Space.one) {
            searchButton
            scannerButton
        }
        .padding(.trailing, (Self.height - Metrics.touch) / 2)
        .frame(minHeight: Self.height)
        .background(AppColors.card, in: Capsule())
        // Harte Unterkante wie `boxShadow: 0 2px 0` in der Android-App.
        .background { Capsule().fill(AppColors.fieldShadow).offset(y: 2) }
    }

    private var searchButton: some View {
        Button(action: search) {
            HStack(spacing: 10) {
                Image(systemName: "magnifyingglass")
                    .font(.system(size: 18, weight: .semibold))
                    .foregroundStyle(AppColors.ink)
                    .accessibilityHidden(true)
                Text("Produkt oder Marke suchen")
                    .korbloText(16, relativeTo: .callout)
                    .foregroundStyle(AppColors.inkSecondary)
                    .lineLimit(1)
                    .minimumScaleFactor(0.8)
                Spacer(minLength: 0)
            }
            .padding(.leading, 18)
            .frame(maxWidth: .infinity, minHeight: Self.height, alignment: .leading)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel("Lebensmittel suchen")
        .accessibilityHint("Öffnet die Suche")
        .accessibilityIdentifier("home.search")
    }

    private var scannerButton: some View {
        Button(action: scan) {
            Image(systemName: "barcode.viewfinder")
                .font(.system(size: 20, weight: .semibold))
                .foregroundStyle(Color.white)
                .frame(width: Metrics.touch, height: Metrics.touch)
                .background(AppColors.action, in: Circle())
                .contentShape(Circle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel("Barcode scannen")
        .accessibilityIdentifier("home.scanner")
    }
}

#Preview("Suchfeld der Startseite") {
    HomeSearchField(search: {}, scan: {})
        .padding(Metrics.page)
        .background(AppColors.chrome)
}
