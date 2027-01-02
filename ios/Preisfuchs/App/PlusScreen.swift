import PreisfuchsDomain
import StoreKit
import SwiftUI

struct PlusScreen: View {
    @Environment(PlusModel.self) private var purchase
    @Environment(\.appLanguage) private var language
    @Environment(\.colorScheme) private var colorScheme
    @Environment(\.dismiss) private var dismiss
    @ScaledMetric(relativeTo: .caption2) private var savingsBadgeMidpoint: CGFloat = 10
    @State private var selectedTerm: PlusOffer.Term?
    @State private var comparesBenefits = false
    @State private var managesSubscription = false
    @State private var showsHeroAtTop = true

    private var heroTop: Color {
        colorScheme == .dark ? Color(red: 0.37, green: 0.23, blue: 0.20)
            : Color(red: 1, green: 190.0 / 255, blue: 81.0 / 255)
    }

    private var selectedOffer: PlusOffer? {
        guard purchase.canBuy else { return nil }
        return PlusOffer.selected(in: purchase.offers, preferring: selectedTerm)
    }

    private var showsAccessStatus: Bool {
        purchase.isWorking || purchase.result != nil || purchase.confirmation != .idle
            || purchase.status?.active == true
            || selectedOffer == nil && (purchase.activeAccount != nil || purchase.account.isAvailable)
    }

    var body: some View {
        GeometryReader { geometry in
            let inset: CGFloat = geometry.size.width < 380 ? 16 : 24
            ScrollView {
                VStack(spacing: 0) {
                    hero(in: geometry, inset: inset)
                    VStack(alignment: .leading, spacing: 24) {
                        introduction
                        if purchase.isSandboxPreview {
                            ProfileNote("Der App Store simuliert den Kauf ohne Abbuchung.", title: "Kaufprobe in TestFlight",
                                        systemImage: "checkmark.shield", tone: .green)
                        }
                        if let selectedOffer {
                            plans(selected: selectedOffer)
                        } else {
                            highlights
                            if showsAccessStatus { accessStatus }
                        }
                        comparison
                        if purchase.storeConfigured { storeFooter }
                    }
                    .frame(maxWidth: 520, alignment: .leading)
                    .padding(.horizontal, inset)
                    .padding(.bottom, 24)
                }
                .frame(maxWidth: .infinity)
                .frame(minHeight: geometry.size.height, alignment: .top)
                .background(AppColors.paper)
                .onGeometryChange(for: Bool.self) { content in
                    content.frame(in: .named("plus-scroll")).minY >= -1
                } action: { isAtTop in
                    showsHeroAtTop = isAtTop
                }
            }
            .coordinateSpace(.named("plus-scroll"))
            .background(showsHeroAtTop ? heroTop : AppColors.paper, ignoresSafeAreaEdges: .top)
        }
        .background(AppColors.paper.ignoresSafeArea())
        .navigationTitle("Korblo Plus")
        .toolbar(.hidden, for: .navigationBar)
        .toolbar(.hidden, for: .tabBar)
        .buttonStyle(.plain)
        .accessibilityIdentifier("plus.screen")
        .accessibilityAction(.escape) { dismiss() }
        .manageSubscriptionsSheet(isPresented: $managesSubscription)
        .task(id: purchase.activeAccount) { await purchase.refreshAccount(loadOffers: true) }
        .onChange(of: purchase.activeAccount) { selectedTerm = nil }
        .onChange(of: purchase.offers) {
            if !purchase.offers.contains(where: { $0.term == selectedTerm }) { selectedTerm = nil }
        }
    }

    private func hero(in geometry: GeometryProxy, inset: CGFloat) -> some View {
        let availableHeight = geometry.size.height + geometry.safeAreaInsets.top
        let ratio = availableHeight < 700 ? 0.33 : 0.36
        let height = max(124, min(availableHeight * ratio, 322) - geometry.safeAreaInsets.top)
        return Image("PlusBasket")
            .resizable()
            .scaledToFit()
            .accessibilityHidden(true)
            .frame(width: min(geometry.size.width * 0.60, height * 1.15, 290), height: height - 20)
            .padding(.top, 6)
            .frame(maxWidth: .infinity)
            .frame(height: height)
            .background {
                LinearGradient(stops: [
                    .init(color: heroTop, location: 0),
                    .init(color: colorScheme == .dark ? Color(red: 0.23, green: 0.16, blue: 0.20)
                          : Color(red: 1, green: 228.0 / 255, blue: 155.0 / 255), location: 0.47),
                    .init(color: AppColors.paper, location: 1),
                ], startPoint: .top, endPoint: .bottom)
            }
            .overlay(alignment: .topTrailing) {
                Button { dismiss() } label: {
                    Image(systemName: "xmark")
                        .font(.system(size: 15, weight: .semibold))
                        .foregroundStyle(AppColors.ink)
                        .frame(width: 44, height: 44)
                        .background(AppColors.card, in: Circle())
                }
                .accessibilityLabel("Schließen")
                .accessibilityIdentifier("plus.close")
                .padding(.horizontal, inset)
                .padding(.top, 4)
            }
    }

    private var introduction: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("Gemeinsam einkaufen mit Korblo Plus")
                .korbloDisplay(32, bold: true, relativeTo: .largeTitle)
                .foregroundStyle(AppColors.ink)
                .accessibilityAddTraits(.isHeader)
                .accessibilityIdentifier("plus.title")
            Text("Plant eure Einkäufe mit bis zu sechs Personen und setzt unbegrenzt Preisalarme.")
                .korbloText(.body)
                .foregroundStyle(AppColors.inkSecondary)
        }
        .fixedSize(horizontal: false, vertical: true)
    }

    private func plans(selected: PlusOffer) -> some View {
        let month = purchase.offers.first { $0.term == .month }
        let year = purchase.offers.first { $0.term == .year }
        return VStack(spacing: 16) {
            if let year { plan(year, selected: selected, savings: year.savingsPercentage(comparedTo: month)) }
            if let month { plan(month, selected: selected) }
            VStack(spacing: 4) {
                if purchase.isSandboxPreview {
                    if selected.hasTrial {
                        Text("14 Tage Probe. Regulärer Tarif \(priceLabel(selected)).")
                    } else {
                        Text(priceLabel(selected))
                    }
                } else {
                    if selected.hasTrial {
                        Text("14 Tage kostenlos, danach \(priceLabel(selected)).")
                    } else {
                        Text(priceLabel(selected))
                    }
                    Text("Verlängert sich automatisch. Im App Store kündbar.")
                }
            }
            .korbloText(13, relativeTo: .footnote)
            .foregroundStyle(AppColors.inkSecondary)
            .multilineTextAlignment(.center)
            .fixedSize(horizontal: false, vertical: true)
            .accessibilityIdentifier("plus.terms")
            if showsAccessStatus { accessStatus }
            VStack(spacing: 8) {
                Button {
                    let account = purchase.activeAccount
                    Task {
                        guard purchase.activeAccount == account else { return }
                        await purchase.buy(selected)
                    }
                } label: {
                    Text(selected.hasTrial ? LocalizedStringKey("14 Tage kostenlos testen") : "Plus abonnieren")
                        .foregroundStyle(AppColors.onInverse)
                        .frame(maxWidth: .infinity, minHeight: 52)
                        .padding(.horizontal, 16)
                        .padding(.vertical, 4)
                        .background(AppColors.inverse, in: Capsule())
                }
                .korbloText(.label)
                .accessibilityIdentifier("plus.buy.\(selected.id)")
                .disabled(purchase.isWorking)
                laterButton
            }
        }
    }

    private func plan(_ offer: PlusOffer, selected: PlusOffer, savings: Int? = nil) -> some View {
        let isSelected = selected.term == offer.term
        let shape = RoundedRectangle(cornerRadius: 16)
        return Button {
            selectedTerm = offer.term
        } label: {
            VStack(alignment: .leading, spacing: 0) {
                if let savings {
                    savingsBadge(savings)
                        .padding(.leading, 14)
                }
                ViewThatFits(in: .horizontal) {
                    HStack(spacing: 12) {
                        planName(offer)
                        Spacer(minLength: 0)
                        planPrice(offer)
                    }
                    VStack(alignment: .leading, spacing: 8) {
                        planName(offer)
                        planPrice(offer)
                    }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(.horizontal, 16)
                .padding(.top, savings == nil ? 13 : 6)
            }
            .padding(.bottom, 13)
            .background {
                shape.fill(AppColors.card)
                    .overlay { shape.strokeBorder(isSelected ? AppColors.ink : AppColors.border, lineWidth: isSelected ? 2 : 1) }
                    .padding(.top, savings == nil ? 0 : savingsBadgeMidpoint)
            }
            .contentShape(Rectangle())
        }
        .disabled(purchase.isWorking)
        .accessibilityElement(children: .combine)
        .accessibilityAddTraits(isSelected ? .isSelected : [])
        .accessibilityHint(savings.map { Text("\($0) % sparen") } ?? Text(""))
        .accessibilityIdentifier("plus.plan.\(offer.id)")
    }

    private func savingsBadge(_ savings: Int) -> some View {
        Text("\(savings) % sparen")
            .korbloText(11, .bold, relativeTo: .caption2)
            .foregroundStyle(AppColors.ink)
            .padding(.horizontal, 8)
            .padding(.vertical, 3)
            .background(AppColors.butter, in: Capsule())
            .accessibilityHidden(true)
    }

    private func planName(_ offer: PlusOffer) -> some View {
        VStack(alignment: .leading, spacing: 3) {
            Text(offer.term == .year ? LocalizedStringKey("Jährlich") : "Monatlich")
                .korbloText(.label)
            if let equivalent = offer.monthlyEquivalent(locale: language.locale) {
                let perMonth = language.text("plus.price.month.short", fallback: "%@/Monat", equivalent)
                Text("Entspricht \(perMonth)")
                    .korbloText(12, relativeTo: .caption)
                    .foregroundStyle(AppColors.inkSecondary)
            } else if offer.term == .month {
                Text("Jeden Monat")
                    .korbloText(12, relativeTo: .caption)
                    .foregroundStyle(AppColors.inkSecondary)
            }
            if offer.showsTrialLabel(in: purchase.offers) {
                Text("14 Tage gratis")
                    .korbloText(12, .semibold, relativeTo: .caption)
                    .foregroundStyle(AppColors.savings)
            }
        }
        .foregroundStyle(AppColors.ink)
    }

    private func planPrice(_ offer: PlusOffer) -> some View {
        Text(offer.term == .year
             ? language.text("plus.price.year.short", fallback: "%@/Jahr", offer.price)
             : language.text("plus.price.month.short", fallback: "%@/Monat", offer.price))
            .korbloDisplay(18, bold: true, relativeTo: .body)
            .foregroundStyle(AppColors.ink)
    }

    private func priceLabel(_ offer: PlusOffer) -> String {
        if offer.term == .year {
            language.text("plus.price.year", fallback: "%@ pro Jahr", offer.price)
        } else {
            language.text("plus.price.month", fallback: "%@ pro Monat", offer.price)
        }
    }

    private var laterButton: some View {
        Button { dismiss() } label: {
            Text("Vielleicht später")
                .frame(maxWidth: .infinity, minHeight: 44)
                .contentShape(Rectangle())
        }
        .korbloText(.label)
        .foregroundStyle(AppColors.inkSecondary)
        .accessibilityIdentifier("plus.later")
    }

    private var highlights: some View {
        VStack(alignment: .leading, spacing: 12) {
            Label("Bis zu drei Gruppen", systemImage: "person.3")
            Label("Unbegrenzt viele gemeinsam bearbeitete Körbe", systemImage: "basket")
            Label("Unbegrenzte Preisalarme", systemImage: "bell")
        }
        .korbloText(.label)
        .foregroundStyle(AppColors.ink)
        .accessibilityIdentifier("plus.highlights")
    }

    private var accessStatus: some View {
        VStack(alignment: .leading, spacing: 10) {
            if purchase.showsOpenPhase {
                ProfileNote("Solange Korblo getestet wird, ist Plus für jedes angemeldete Konto freigeschaltet. Du brauchst kein Abo, und es fallen keine Kosten an.",
                            title: "Testphase: Plus ist gerade für alle frei", systemImage: "gift", tone: .green)
                    .accessibilityIdentifier("plus.openPhase")
                if let until = purchase.status?.until {
                    Text("Testphase bis \(PriceFormatting.date(until)).")
                }
            } else if let status = purchase.status, status.active {
                if status.source == "freigabe", let until = status.until {
                    Text("Plus ist für dein Konto aktiv.")
                    let date = PriceFormatting.date(until.addingTimeInterval(-1))
                    Text("Kostenlos bis \(date). Der Zugang endet automatisch.")
                } else if status.source == "abo" {
                    Text("Dein Korblo-Konto hat ein bestätigtes Plus-Abo.")
                } else {
                    Text("Plus ist für dein Konto aktiv.")
                }
            }
            if purchase.isWorking { ProgressView("Plus wird geprüft …") }
            if let result = purchase.result { resultText(result) }
            if purchase.confirmation == .pending {
                Text("Die Bestätigung für dein Korblo-Konto steht noch aus.")
                Button("Bestätigung erneut prüfen") { Task { await purchase.retryConfirmation() } }
                    .buttonStyle(.korbloSecondary)
                    .accessibilityIdentifier("plus.retryConfirmation")
            } else if purchase.activeAccount != nil,
                      purchase.result == .storeUnavailable || purchase.result == .salesPaused || purchase.result == .sandboxUnavailable {
                Button("Plus erneut laden") { Task { await purchase.refreshAccount(loadOffers: true) } }
                    .buttonStyle(.korbloSecondary)
            } else if purchase.activeAccount == nil, purchase.account.isAvailable {
                NavigationLink {
                    LoginScreen(account: purchase.account, purpose: .account)
                        .toolbar(.visible, for: .navigationBar)
                } label: {
                    Text("Mit deinem Konto anmelden")
                }
                .buttonStyle(.korbloSecondary)
                .accessibilityIdentifier("plus.account")
            } else if purchase.activeAccount != nil, purchase.status?.active == false, selectedOffer == nil,
                      purchase.result == nil, !purchase.isWorking {
                Text("Plus ist für dein Konto aktuell nicht aktiv.")
            }
        }
        .korbloText(.body)
        .foregroundStyle(AppColors.inkSecondary)
        .disabled(purchase.isWorking)
    }

    private var storeFooter: some View {
        VStack(alignment: .leading, spacing: 0) {
            if purchase.activeAccount != nil, purchase.confirmation != .pending,
               !purchase.isSandboxPreview || purchase.salesEnabled {
                Button("Käufe wiederherstellen") { Task { await purchase.restore() } }
                    .accessibilityIdentifier("plus.restore")
            }
            if purchase.activeAccount != nil, !purchase.isSandboxPreview {
                Button("Im App Store verwalten") { managesSubscription = true }
                    .accessibilityIdentifier("plus.manage")
            }
            Link("Nutzungsbedingungen", destination: LegalLinks.subscriptionTerms)
            Link("Datenschutz", destination: LegalLinks.privacy)
        }
        .buttonStyle(PlusFooterButtonStyle())
        .korbloText(.label)
        .foregroundStyle(AppColors.inkSecondary)
        .disabled(purchase.isWorking)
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

    private var comparison: some View {
        DisclosureGroup(isExpanded: $comparesBenefits) {
            VStack(alignment: .leading, spacing: 0) {
                comparisonRow("Preisvergleich & Korb", free: "Enthalten", plus: "Enthalten")
                comparisonRow("Korb als Kopie senden", free: "Enthalten", plus: "Enthalten")
                comparisonRow("Personen pro Gruppe", free: "2", plus: "bis 6")
                comparisonRow("Gruppen (Familie, WG)", free: "1", plus: "bis 3")
                comparisonRow("Live geteilte Körbe", free: "1", plus: "unbegrenzt")
                comparisonRow("Preisalarme", free: "3", plus: "unbegrenzt")
            }
            .padding(.top, 8)
        } label: {
            Text("Alle Vorteile vergleichen")
                .korbloText(.label)
                .frame(minHeight: 44, alignment: .leading)
                .accessibilityIdentifier("plus.compare")
        }
        .foregroundStyle(AppColors.ink)
    }

    private func comparisonRow(_ feature: LocalizedStringKey, free: LocalizedStringKey, plus: LocalizedStringKey) -> some View {
        ViewThatFits(in: .horizontal) {
            HStack(alignment: .firstTextBaseline, spacing: 12) {
                Text(feature).fontWeight(.semibold)
                Spacer(minLength: 0)
                Text("Kostenlos: \(Text(free))")
                Text("Plus: \(Text(plus))")
            }
            VStack(alignment: .leading, spacing: 4) {
                Text(feature).fontWeight(.semibold)
                Text("Kostenlos: \(Text(free))")
                Text("Plus: \(Text(plus))")
            }
        }
        .korbloText(13, relativeTo: .footnote)
        .padding(.vertical, 8)
        .overlay(alignment: .top) { Divider() }
        .accessibilityElement(children: .combine)
    }
}

private struct PlusFooterButtonStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .frame(minHeight: 44, alignment: .leading)
            .contentShape(Rectangle())
            .opacity(configuration.isPressed ? 0.65 : 1)
    }
}
