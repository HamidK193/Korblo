import SwiftUI

/// Kopf der Startseite (Android `HomeHeader`): Creme bis unter die Statusleiste, Wortmarke links, rechts
/// Standort und Glocke, darunter das Suchfeld mit Scanner-Knopf. Seit UX v3 kompakter (kleinere Wortmarke,
/// engere Abstände), damit Korb, „Oft gekauft“ und Angebote auf den ersten Bildschirm passen. Die
/// System-Navigationsleiste blendet `HomeScreen` aus.
struct HomeHeader: View {
    let model: PriceListModel
    /// Öffnet „Mitteilungen“ (Preisalarme) im `NavigationStack` der Startseite.
    let openNotifications: () -> Void
    /// Öffnet den Barcode-Scanner als Blatt.
    let openScanner: () -> Void

    var body: some View {
        VStack(spacing: 10) {
            topRow
            HomeSearchField(search: { model.selectedTab = .search }, scan: openScanner)
        }
        .padding(.horizontal, Metrics.page)
        .padding(.top, Metrics.Space.one)
        .padding(.bottom, Metrics.Space.three)
        .background { chrome }
    }

    private var topRow: some View {
        HStack(spacing: Metrics.Space.two) {
            // Wortmarke aus docs/brand (Fredoka Bold als Pfad, roter Ring); eigene Fassung für Dunkel.
            Image("Wordmark")
                .resizable()
                .scaledToFit()
                .frame(height: 22)
                .layoutPriority(1)
                .accessibilityLabel("Korblo")
                .accessibilityAddTraits(.isHeader)
            Spacer(minLength: Metrics.Space.two)
            LocationButton(compact: true)
            bell
        }
        .frame(minHeight: Metrics.touch)
    }

    /// Glocke für Mitteilungen; ein roter Punkt zeigt ungelesene Treffer von Preisalarmen.
    private var bell: some View {
        let unread = model.priceAlerts.unreadCount
        let unreadText: String = unread > 0 ? "\(unread) ungelesen" : ""
        return RoundIconButton(systemImage: "bell", label: "Mitteilungen", tint: AppColors.inkSecondary,
                               background: Color.clear, action: openNotifications)
            .overlay(alignment: .topTrailing) {
                if unread > 0 {
                    Circle()
                        .fill(AppColors.action)
                        .frame(width: 8, height: 8)
                        .padding(.top, 11)
                        .padding(.trailing, 11)
                        .allowsHitTesting(false)
                        .accessibilityHidden(true)
                }
            }
            .accessibilityValue(unreadText)
            .accessibilityIdentifier("home.notifications")
    }

    /// Creme-Fläche bis unter die Statusleiste, unten rund wie in der Android-App. Die Unterkante
    /// (`chromeLine`, 1 pt) entsteht aus derselben Form, einen Punkt höher in Creme übermalt.
    private var chrome: some View {
        let shape = UnevenRoundedRectangle(bottomLeadingRadius: Metrics.Radius.hero,
                                           bottomTrailingRadius: Metrics.Radius.hero, style: .continuous)
        return ZStack {
            shape.fill(AppColors.chromeLine)
            shape.fill(AppColors.chrome).padding(.bottom, 1)
        }
        .ignoresSafeArea(edges: .top)
    }
}

#Preview("Kopf der Startseite") {
    let model = PriceListModel(environment: .demo)
    VStack(spacing: 0) {
        HomeHeader(model: model, openNotifications: {}, openScanner: {})
        Spacer()
    }
    .background(AppColors.paper)
}
