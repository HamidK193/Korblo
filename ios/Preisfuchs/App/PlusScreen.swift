import PreisfuchsDomain
import StoreKit
import SwiftUI

/// Korblo Plus: was es kostenlos und mit Plus gibt (docs/MONETARISIERUNG.md, wie mobile/src/app/plus.tsx).
struct PlusScreen: View {
    @Environment(PlusModel.self) private var purchase
    @Environment(\.appLanguage) private var language
    @State private var managesSubscription = false
    /// Grenzen nach docs/MONETARISIERUNG.md (Betreiberentscheidung 08.12.2026).
    private struct Row: Identifiable {
        let feature: String
        let free: String
        let plus: String
        var id: String { feature }
    }

    private static let comparison: [Row] = [
        Row(feature: "Preisvergleich & \(Wording.basket)", free: "✓", plus: "✓"),
        Row(feature: "\(Wording.basket) als Kopie senden", free: "✓", plus: "✓"),
        Row(feature: "Personen pro Gruppe", free: "2", plus: "bis 6"),
        Row(feature: "Gruppen (Familie, WG)", free: "1", plus: "bis 3"),
        Row(feature: "Live geteilte \(Wording.baskets)", free: "1", plus: "unbegrenzt"),
        Row(feature: "Preisalarme", free: "3", plus: "unbegrenzt"),
        Row(feature: "Preisverlauf", free: "8 Wochen", plus: "12 Monate"),
        Row(feature: "Aufteilen auf Märkte", free: "2", plus: "3"),
        Row(feature: "Werbefrei", free: "–", plus: "✓"),
    ]

    private static func spoken(_ value: String) -> String {
        switch value {
        case "✓": "ja"
        case "–": "nein"
        default: value
        }
    }

    // MARK: Testphase

    private static let openPhaseText = "Solange Korblo getestet wird, ist Plus für jedes angemeldete Konto freigeschaltet. Du brauchst kein Abo, und es fallen keine Kosten an."

    @ScaledMetric(relativeTo: .footnote) private var freeWidth: CGFloat = 76
    @ScaledMetric(relativeTo: .footnote) private var plusWidth: CGFloat = 84

    var body: some View {
        ProfilePage {
            hero
            if purchase.showsOpenPhase {
                ProfileNote(Self.openPhaseText, title: "Testphase: Plus ist gerade für alle frei", systemImage: "gift", tone: .green)
                    .accessibilityIdentifier("plus.openPhase")
                if let until = purchase.status?.until {
                    Text("Testphase bis \(PriceFormatting.date(until)).")
                        .korbloText(.body)
                }
            } else if let status = purchase.status, status.active {
                Text("Plus ist für dein Konto aktiv.").korbloText(.body)
                if status.source == "freigabe", let until = status.until {
                    let date = PriceFormatting.date(until.addingTimeInterval(-1))
                    Text("Kostenlos bis \(date). Der Zugang endet automatisch.")
                        .korbloText(.body)
                }
            }
            if purchase.storeConfigured { storeActions }
            benefits
            comparisonTable
            if !purchase.storeConfigured {
                Text("Plus kann man in der App noch nicht kaufen. Sobald es losgeht, steht es hier.")
                    .korbloText(12, relativeTo: .caption)
                    .foregroundStyle(AppColors.inkSecondary)
                    .multilineTextAlignment(.center)
                    .frame(maxWidth: .infinity)
            }
        }
        .navigationTitle("Korblo Plus")
        .navigationBarTitleDisplayMode(.inline)
        .accessibilityIdentifier("plus.screen")
        .manageSubscriptionsSheet(isPresented: $managesSubscription)
        .task(id: purchase.activeAccount) { await purchase.refreshAccount(loadOffers: true) }
    }

    // MARK: Kopf

    private var hero: some View {
        VStack(spacing: Metrics.Space.two) {
            IconBadge(systemImage: "sparkles", size: 72)
            if !purchase.storeConfigured { KorbloPill("Bald verfügbar", tone: .action) }
            Text("Korblo Plus")
                .korbloDisplay(30, bold: true, relativeTo: .largeTitle)
                .foregroundStyle(AppColors.ink)
                .accessibilityAddTraits(.isHeader)
            Text("Mehr sparen, ohne Werbung – ein Abo für deine ganze Familie oder WG.")
                .korbloText(15, relativeTo: .subheadline)
                .foregroundStyle(AppColors.inkSecondary)
        }
        .multilineTextAlignment(.center)
        .frame(maxWidth: .infinity)
    }

    @ViewBuilder
    private var storeActions: some View {
        VStack(alignment: .leading, spacing: Metrics.Space.three) {
            if purchase.isSandboxPreview {
                ProfileNote("Der App Store simuliert den Kauf ohne Abbuchung.", title: "Kaufprobe in TestFlight",
                            systemImage: "checkmark.shield", tone: .green)
            }
            if purchase.activeAccount == nil {
                NavigationLink { LoginScreen(account: purchase.account, purpose: .account) } label: {
                    Text("Für Korblo Plus anmelden")
                }
                .buttonStyle(.korbloPrimary)
            } else if purchase.canBuy {
                ForEach(purchase.offers) { offer in
                    Button { Task { await purchase.buy(offer) } } label: { offerLabel(offer) }
                        .buttonStyle(.korbloPrimary)
                        .accessibilityIdentifier("plus.buy.\(offer.id)")
                }
            }

            if purchase.isWorking { ProgressView("Plus wird geprüft …") }
            if let result = purchase.result { resultText(result).korbloText(.body) }
            if purchase.confirmation == .pending {
                Text("Die Bestätigung für dein Korblo-Konto steht noch aus.")
                    .korbloText(.body)
                Button("Bestätigung erneut prüfen") { Task { await purchase.retryConfirmation() } }
                    .buttonStyle(.korbloSecondary)
            } else if purchase.confirmation == .confirmed {
                Text("Dein Korblo-Konto hat ein bestätigtes Plus-Abo.")
                    .korbloText(.body)
            }
            if purchase.activeAccount != nil,
               purchase.result == .storeUnavailable || purchase.result == .salesPaused || purchase.result == .sandboxUnavailable {
                Button("Plus erneut laden") { Task { await purchase.refreshAccount(loadOffers: true) } }
                    .buttonStyle(.korbloSecondary)
            }
            if purchase.activeAccount != nil, purchase.confirmation != .pending,
               !purchase.isSandboxPreview || purchase.salesEnabled {
                Button("Käufe wiederherstellen") { Task { await purchase.restore() } }
                    .buttonStyle(.korbloSecondary)
                    .accessibilityIdentifier("plus.restore")
            }
            if !purchase.isSandboxPreview, !purchase.offers.isEmpty {
                Text("Das Abo verlängert sich automatisch. Du kannst es im App Store verwalten oder kündigen.")
                    .korbloText(.body)
            }
            if !purchase.isSandboxPreview, purchase.activeAccount != nil {
                Button("Im App Store verwalten") { managesSubscription = true }
                    .buttonStyle(.korbloSecondary)
                    .accessibilityIdentifier("plus.manage")
            }
            Link("Nutzungsbedingungen", destination: LegalLinks.subscriptionTerms)
            Link("Datenschutz", destination: LegalLinks.privacy)
        }
        .disabled(purchase.isWorking)
    }

    private func offerLabel(_ offer: PlusOffer) -> some View {
        let price = offer.term == .month
            ? language.text("plus.price.month", fallback: "%@ pro Monat", offer.price)
            : language.text("plus.price.year", fallback: "%@ pro Jahr", offer.price)
        return VStack(spacing: Metrics.Space.one) {
            Text(price)
            if offer.hasTrial {
                Group {
                    if purchase.isSandboxPreview {
                        Text("14 Tage Probe. Regulärer Tarif \(price).")
                    } else {
                        Text("14 Tage kostenlos. Danach werden automatisch \(price) berechnet.")
                    }
                }
                .korbloText(13, relativeTo: .footnote)
            }
        }
    }

    private func resultText(_ result: PlusModel.Result) -> Text {
        switch result {
        case .purchaseComplete:
            purchase.isSandboxPreview ? Text("Der App Store hat den Testkauf bestätigt.") : Text("Der App Store hat den Kauf bestätigt.")
        case .restoreComplete:
            purchase.isSandboxPreview ? Text("Der App Store hat den Testkauf gefunden.") : Text("Der App Store hat den Kauf gefunden.")
        case .nothingToRestore: Text("Der App Store hat kein aktives Plus-Abo gefunden.")
        case .salesPaused: Text("Neue Plus-Abos sind gerade pausiert.")
        case .storeUnavailable: Text("Der App Store ist gerade nicht verfügbar. Versuche es erneut.")
        case .storePending: Text("Die Bestätigung durch den App Store steht noch aus.")
        case .otherAccount: Text("Dieser Kauf gehört zu einem anderen Korblo-Konto. Melde dich dort an, um ihn wiederherzustellen.")
        case .sandboxUnavailable: Text("Apple konnte die Testumgebung nicht bestätigen. Prüfe deine App-Store-Anmeldung und lade Plus erneut.")
        }
    }

    // MARK: Vorteile

    /// Vier Kacheln wie in der Android-App; die Werte stehen genauso in der Tabelle darunter.
    private var benefits: some View {
        VStack(spacing: Metrics.Space.two) {
            HStack(alignment: .top, spacing: Metrics.Space.two) {
                benefit("Werbefrei", "Keine Anzeigen in der App", "nosign", AppColors.tintOrange)
                benefit("Unbegrenzte Alarme", "Statt 3 kostenlosen", "bell.fill", AppColors.tintRed)
            }
            .fixedSize(horizontal: false, vertical: true)
            HStack(alignment: .top, spacing: Metrics.Space.two) {
                benefit("Familie bis 6", "Statt 2 Personen pro Gruppe", "person.3.fill", AppColors.tintBlue)
                benefit("12 Monate Verlauf", "Statt 8 Wochen", "chart.xyaxis.line", AppColors.tintGreen)
            }
            .fixedSize(horizontal: false, vertical: true)
        }
    }

    private func benefit(_ title: String, _ text: String, _ systemImage: String, _ tint: Color) -> some View {
        VStack(alignment: .leading, spacing: Metrics.Space.two) {
            Image(systemName: systemImage)
                .font(.system(size: 20, weight: .medium))
                .foregroundStyle(tint)
                .accessibilityHidden(true)
            Text(LocalizedStringKey(title))
                .korbloText(15, .bold, relativeTo: .subheadline)
                .foregroundStyle(AppColors.ink)
            Text(LocalizedStringKey(text))
                .korbloText(12, relativeTo: .caption)
                .foregroundStyle(AppColors.inkSecondary)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .padding(Metrics.Inset.card)
        .background(tint.opacity(0.08), in: RoundedRectangle(cornerRadius: Metrics.Radius.large, style: .continuous))
        .accessibilityElement(children: .combine)
    }

    // MARK: Vergleich

    private var comparisonTable: some View {
        VStack(spacing: 0) {
            comparisonHeader
            ForEach(Self.comparison) { row in
                comparisonRow(row)
            }
        }
        .background(AppColors.card)
        .clipShape(RoundedRectangle(cornerRadius: Metrics.Radius.large, style: .continuous))
        .overlay {
            RoundedRectangle(cornerRadius: Metrics.Radius.large, style: .continuous)
                .strokeBorder(AppColors.border, lineWidth: 1)
                .allowsHitTesting(false)
        }
    }

    private var comparisonHeader: some View {
        HStack(alignment: .firstTextBaseline, spacing: Metrics.Space.two) {
            Text("FUNKTION")
                .foregroundStyle(AppColors.inkSecondary)
                .frame(maxWidth: .infinity, alignment: .leading)
            Text("KOSTENLOS")
                .foregroundStyle(AppColors.inkSecondary)
                .frame(width: freeWidth)
            Text("PLUS")
                .foregroundStyle(AppColors.accent)
                .frame(width: plusWidth)
        }
        .korbloText(12, .bold, relativeTo: .caption)
        .lineLimit(1)
        .minimumScaleFactor(0.7)
        .padding(Metrics.Inset.compact)
        .background(AppColors.tile)
        // Die Zeilen nennen „kostenlos“ und „mit Plus“ selbst.
        .accessibilityHidden(true)
    }

    private func comparisonRow(_ row: Row) -> some View {
        HStack(alignment: .firstTextBaseline, spacing: Metrics.Space.two) {
            Text(LocalizedStringKey(row.feature))
                .foregroundStyle(AppColors.ink)
                .multilineTextAlignment(.leading)
                .frame(maxWidth: .infinity, alignment: .leading)
            Text(LocalizedStringKey(row.free))
                .foregroundStyle(AppColors.inkSecondary)
                .multilineTextAlignment(.center)
                .frame(width: freeWidth)
            Text(LocalizedStringKey(row.plus))
                .fontWeight(.bold)
                .foregroundStyle(AppColors.ink)
                .multilineTextAlignment(.center)
                .frame(width: plusWidth)
        }
        .korbloText(13, relativeTo: .footnote)
        .padding(Metrics.Inset.compact)
        .overlay(alignment: .top) {
            Rectangle()
                .fill(AppColors.border)
                .frame(height: 1)
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("\(row.feature): kostenlos \(Self.spoken(row.free)), mit Plus \(Self.spoken(row.plus))")
    }
}
