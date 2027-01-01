import PreisfuchsData
import PreisfuchsDomain
import SwiftUI

/// Profil wie in der Android-App (mobile/src/app/(tabs)/profil.tsx): Kopfkarte mit Konto, Karte „Korblo Plus“,
/// danach Gruppen mit farbigen Symbolzeilen (docs/APP_ABGLEICH.md „Profil“). Jeder Eintrag steht nur einmal da.
struct ProfileScreen: View {
    let model: PriceListModel
    @Environment(\.appLanguage) private var language
    @AppStorage(LanguagePreference.storageKey) private var languagePreference = LanguagePreference.system
    @AppStorage(AppearancePreference.storageKey) private var appearance = AppearancePreference.system.rawValue
    @AppStorage(LocationPreference.postalCodeKey) private var postalCode = ""
    @AppStorage(LocationPreference.radiusKey) private var radiusKM = LocationPreference.defaultRadiusKM
    /// „Einrichtung erneut starten“ setzt den Wert zurück; `AppRoot` zeigt die Einführung dann sofort.
    @AppStorage(AppRoot.onboardingDoneKey) private var onboardingDone = false
    @State private var confirmsDeletion = false
    @State private var showsLocation = false
    @State private var showsReport = false
    @State private var showsReceipt = false
    @State private var showsBaskets = false
    @State private var showsTutorial = false

    var body: some View {
        VStack(spacing: 0) {
            // Der Titel bleibt oben stehen wie bei Angebote und Korb; die Gruppen rollen darunter.
            ScreenTitle(Wording.tabProfile)
                .accessibilityIdentifier("profile.title")
                .padding(.horizontal, Metrics.page)
                .padding(.vertical, Metrics.Space.two)
            ProfilePage {
                ProfileAccountCard(account: model.account)
                ProfilePlusCard()
                shoppingGroup
                appGroup
                helpGroup
                if model.account.user != nil { accountGroup }
                footer
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
        .korbloScreen()
        // Der Titel steht nur für VoiceOver und Zurück-Knöpfe bereit; sichtbar ist die Überschrift oben.
        .navigationTitle(LocalizedStringKey(Wording.tabProfile))
        .toolbar(.hidden, for: .navigationBar)
        .sheet(isPresented: $showsLocation) { LocationSheet() }
        .sheet(isPresented: $showsBaskets) { BasketManagementSheet(model: model) }
        .sheet(isPresented: $showsReport) {
            PriceReportSheet(account: model.account, service: model.reportService)
                .presentationDragIndicator(.visible)
        }
        .sheet(isPresented: $showsReceipt) {
            ReceiptScanScreen(account: model.account, service: model.receiptService,
                              articleSearch: model.receiptArticleSearch)
                .presentationDragIndicator(.visible)
        }
        .fullScreenCover(isPresented: $showsTutorial) {
            OnboardingTutorial(onClose: { _ in showsTutorial = false })
        }
        .alert("Konto endgültig löschen?", isPresented: $confirmsDeletion) {
            Button("Konto löschen", role: .destructive) { Task { await model.account.deleteAccount() } }
            Button("Abbrechen", role: .cancel) {}
        } message: {
            Text(LocalizedStringKey(Self.deletionWarning))
        }
    }

    /// Bestätigung vor dem Löschen (App Store 5.1.1(v)); die Korb-Wörter kommen aus `Wording`.
    private static let deletionWarning = "Dein Konto, deine E-Mail-Adresse und die \(Wording.baskets) in deinem Konto werden endgültig gelöscht. Du verlässt alle Familien und Gruppen; Gruppen ohne weitere Mitglieder und ihre \(Wording.baskets) werden gelöscht. Gesendete Preismeldungen und Korrekturen bleiben ohne Verbindung zu deinem Konto erhalten. \(Wording.basket) und \(Wording.basketSegmentFavorites) auf diesem Gerät bleiben bestehen."

    // MARK: Einkauf

    /// Gespeicherte Werte vom früheren Schieber (1–100 km) zählen als nächste Stufe.
    private var shownRadius: Int { Int(LocationPreference.nearestRadius(radiusKM)) }

    private var locationDetail: String {
        postalCode.isEmpty ? language.text("Ganz Deutschland") : "\(postalCode) · \(shownRadius) km"
    }

    private var storesDetail: String {
        guard let chosen = model.preferredChains else { return language.text("Alle") }
        return language.text("%lld von %lld", fallback: "%lld von %lld", chosen.count, Chains.standard.count)
    }

    private var unreadCount: Int { model.priceAlerts.unreadCount }

    /// „1 Gruppe“, „2 Gruppen“; ohne Konto oder ohne Gruppe nichts.
    private var groupsDetail: String? {
        let count = model.account.user == nil ? 0 : model.groups.households.count
        if count == 0 { return nil }
        return count == 1 ? language.text("1 Gruppe") : language.text("%lld Gruppen", fallback: "%lld Gruppen", count)
    }

    private var shoppingGroup: some View {
        KorbloGroup("Einkauf") {
            Button { showsBaskets = true } label: {
                KorbloRow(Wording.manageBaskets, systemImage: "basket", tint: AppColors.tintOrange, chevron: true)
            }
            .buttonStyle(.profileRow)
            .accessibilityIdentifier("profile.baskets")

            Button { showsLocation = true } label: {
                KorbloRow("Standort", systemImage: "mappin.and.ellipse", tint: AppColors.tintOrange,
                          detail: locationDetail, chevron: true)
            }
            .buttonStyle(.profileRow)
            .accessibilityLabel(postalCode.isEmpty
                ? Text("Standort, ganz Deutschland")
                : Text("Standort \(postalCode), Umkreis \(shownRadius) Kilometer"))
            .accessibilityHint("Standort und Umkreis ändern")
            .accessibilityIdentifier("location.open")

            // `.automatic`: Der Zeilen-Stil dieser Gruppe soll nicht auf die Knöpfe der Zielseite wirken.
            NavigationLink { StoresSettingsScreen(model: model).buttonStyle(.automatic) } label: {
                KorbloRow("Meine Märkte", systemImage: "storefront", tint: AppColors.tintGreen,
                          detail: storesDetail, chevron: true)
            }
            .buttonStyle(.profileRow)
            .accessibilityIdentifier("profile.stores")

            // Gruppen, Einladen und Einladungscode (docs/UX_V3_EINFACH.md, „Gemeinsam einkaufen sichtbar machen“).
            NavigationLink { GroupsScreen(model: model).buttonStyle(.automatic) } label: {
                KorbloRow(Wording.groups, systemImage: "person.2", tint: AppColors.tintViolet,
                          detail: groupsDetail, chevron: true)
            }
            .buttonStyle(.profileRow)
            .accessibilityIdentifier("profile.groups")

            NavigationLink { PriceAlertsScreen(model: model) } label: {
                KorbloRow("Mitteilungen", systemImage: "bell", tint: AppColors.tintRed,
                          badge: unreadCount > 0 ? "\(unreadCount)" : nil, chevron: true)
            }
            .buttonStyle(.profileRow)
            .accessibilityLabel(unreadCount > 0 ? Text("Mitteilungen, \(unreadCount) ungelesen") : Text("Mitteilungen"))
            .accessibilityIdentifier("profile.alerts")

            Button { showsReport = true } label: {
                KorbloRow("Preis melden", systemImage: "barcode.viewfinder", tint: AppColors.tintTeal, chevron: true)
            }
            .buttonStyle(.profileRow)
            .accessibilityIdentifier("report.open")

            Button { showsReceipt = true } label: {
                KorbloRow("Kassenbon scannen", systemImage: "doc.text.viewfinder", tint: AppColors.tintBlue,
                          chevron: true, divider: false)
            }
            .buttonStyle(.profileRow)
            .accessibilityIdentifier("receipt.open")
        }
    }

    // MARK: App

    private var appearanceSelection: Binding<AppearancePreference> {
        Binding(get: { AppearancePreference(rawValue: appearance) ?? .system },
                set: { appearance = $0.rawValue })
    }

    private var appGroup: some View {
        KorbloGroup("App") {
            appearanceRow
            if LanguagePreference.isPreviewEnabled {
                NavigationLink { LanguageScreen() } label: {
                    KorbloRow(language.text("profile.language", fallback: "Sprache"), systemImage: "globe",
                              tint: AppColors.tintBlue, detail: languagePreference.title(in: language), chevron: true)
                }
                .buttonStyle(.profileRow)
                .accessibilityIdentifier("profile.language")
            }
            NavigationLink { DataSourcesScreen(model: model) } label: {
                KorbloRow("Datenquellen", systemImage: "chart.bar.doc.horizontal", tint: AppColors.tintGreen,
                          detail: model.origin == .demo ? "Demo" : nil, chevron: true)
            }
            .buttonStyle(.profileRow)
            .accessibilityIdentifier("profile.sources")

            NavigationLink { LegalInformationScreen() } label: {
                KorbloRow("Rechtliches", systemImage: "doc.text", tint: AppColors.tintGray, chevron: true, divider: false)
            }
            .buttonStyle(.profileRow)
            .accessibilityIdentifier("profile.legal")
        }
    }

    /// Automatisch / Hell / Dunkel; gespeichert unter `AppearancePreference.storageKey`, `RootTabView` wendet es an.
    private var appearanceRow: some View {
        VStack(alignment: .leading, spacing: Metrics.Space.two) {
            HStack(spacing: Metrics.Space.three) {
                TintedIcon(systemImage: "circle.lefthalf.filled", tint: AppColors.tintViolet)
                Text("Darstellung")
                    .korbloText(.label)
                    .foregroundStyle(AppColors.ink)
                    .accessibilityHidden(true)
            }
            KorbloSegmented(label: "Darstellung", options: AppearancePreference.allCases,
                            selection: appearanceSelection) { $0.title }
                .accessibilityIdentifier("profile.appearance")
        }
        .padding(.horizontal, Metrics.Inset.card)
        .padding(.vertical, Metrics.Inset.compact)
        .overlay(alignment: .bottom) {
            ProfileDivider(leading: Metrics.Inset.card + 36 + Metrics.Space.three)
        }
    }

    // MARK: Hilfe

    private var helpGroup: some View {
        KorbloGroup("Hilfe") {
            Button { showsTutorial = true } label: {
                KorbloRow("Einführung ansehen", systemImage: "sparkles", tint: AppColors.tintRed, chevron: true)
            }
            .buttonStyle(.profileRow)
            .accessibilityIdentifier("profile.tutorial")

            NavigationLink { HelpScreen() } label: {
                KorbloRow("Hilfe & Feedback", systemImage: "questionmark.circle", tint: AppColors.tintTeal, chevron: true)
            }
            .buttonStyle(.profileRow)
            .accessibilityIdentifier("profile.help")

            ShareLink(item: language.text(Wording.recommendText)) {
                KorbloRow(Wording.recommend, systemImage: "square.and.arrow.up", tint: AppColors.tintGreen)
            }
            .buttonStyle(.profileRow)
            .accessibilityHint("Öffnet das Teilen mit einem kurzen Text und dem Link zu korblo.de")
            .accessibilityIdentifier("profile.recommend")

            Button { onboardingDone = false } label: {
                KorbloRow("Einrichtung erneut starten", systemImage: "arrow.counterclockwise", tint: AppColors.tintGray,
                          divider: false)
            }
            .buttonStyle(.profileRow)
            .accessibilityHint("Zeigt die Einrichtung vom ersten Start noch einmal")
            .accessibilityIdentifier("profile.restartOnboarding")
        }
    }

    // MARK: Konto

    private var accountGroup: some View {
        VStack(alignment: .leading, spacing: Metrics.Space.two) {
            KorbloGroup("Konto") {
                Button { Task { await model.account.signOut() } } label: {
                    KorbloRow("Abmelden", systemImage: "rectangle.portrait.and.arrow.right", tint: AppColors.tintGray)
                }
                .buttonStyle(.profileRow)
                .disabled(model.account.isWorking)
                .accessibilityIdentifier("profile.signOut")

                Button { confirmsDeletion = true } label: {
                    KorbloRow("Konto löschen", systemImage: "trash", tint: AppColors.danger, danger: true, divider: false)
                }
                .buttonStyle(.profileRow)
                .disabled(model.account.isWorking)
                .accessibilityIdentifier("profile.deleteAccount")
            }
            if model.account.isWorking {
                ProgressView()
                    .tint(AppColors.accent)
                    .frame(maxWidth: .infinity)
            }
            if let message = model.account.message {
                Text(LocalizedStringKey(message))
                    .korbloText(.body)
                    .foregroundStyle(AppColors.danger)
                    .padding(.horizontal, Metrics.Space.one)
                    .accessibilityIdentifier("profile.accountMessage")
            }
        }
    }

    // MARK: Fußzeile

    private var footer: some View {
        VStack(spacing: Metrics.Space.one) {
            if model.origin == .demo { Text("\(ProfileAppInfo.versionLine) · Demo-Daten") }
            else { Text(ProfileAppInfo.versionLine) }
        }
        .korbloText(12, relativeTo: .caption)
        .foregroundStyle(AppColors.inkSecondary)
        .multilineTextAlignment(.center)
        .frame(maxWidth: .infinity)
    }
}

/// Kopfkarte: Kreis mit Initiale oder Personen-Symbol, daneben der Stand des Kontos; ohne Konto der Weg zur Anmeldung.
private struct ProfileAccountCard: View {
    let account: AccountModel
    @Environment(\.dynamicTypeSize) private var dynamicTypeSize
    @Environment(\.appLanguage) private var language

    private var email: String? { account.user?.email }

    private var status: String {
        guard account.user != nil else { return language.text("Du nutzt Korblo ohne Konto.") }
        return language.text("Angemeldet als %@", fallback: "Angemeldet als %@", email ?? language.text("E-Mail-Konto"))
    }

    /// Erster Buchstabe der E-Mail-Adresse für den Kreis.
    private var initial: String? {
        guard let first = email?.trimmingCharacters(in: .whitespaces).first else { return nil }
        return String(first).uppercased()
    }

    var body: some View {
        let accountLayout = dynamicTypeSize.prefersStackedLayout
            ? AnyLayout(VStackLayout(alignment: .leading, spacing: Metrics.Space.two))
            : AnyLayout(HStackLayout(spacing: Metrics.Space.three))
        VStack(alignment: .leading, spacing: Metrics.Space.three) {
            accountLayout {
                HStack(spacing: Metrics.Space.three) {
                    ProfileAvatar(initial: initial)
                    VStack(alignment: .leading, spacing: 2) {
                        Text("Konto")
                            .korbloText(.sectionTitle)
                            .foregroundStyle(AppColors.ink)
                        Text(status)
                            .korbloText(.body)
                            .foregroundStyle(AppColors.inkSecondary)
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                }
                .accessibilityElement(children: .combine)
                .accessibilityIdentifier("profile.account")
                if account.user == nil {
                    NavigationLink { LoginScreen(account: account, purpose: .account) } label: {
                        Text("Anmelden")
                    }
                    .buttonStyle(.korbloSecondaryCompact)
                    .accessibilityIdentifier("profile.login")
                }
            }
            if account.user == nil, let notice = account.notice {
                Text(LocalizedStringKey(notice))
                    .korbloText(.body)
                    .foregroundStyle(AppColors.savings)
                    .accessibilityIdentifier("profile.notice")
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .korbloCard()
    }
}

/// Runder Kreis in hellem Butter mit Initiale oder Personen-Symbol (rein optisch).
private struct ProfileAvatar: View {
    let initial: String?
    var size: CGFloat = 52

    var body: some View {
        ZStack {
            Circle().fill(AppColors.soft)
            if let initial {
                Text(initial)
                    .font(.system(size: size * 0.44, weight: .bold, design: .rounded))
                    .foregroundStyle(AppColors.accent)
            } else {
                Image(systemName: "person.fill")
                    .font(.system(size: size * 0.42, weight: .medium))
                    .foregroundStyle(AppColors.accent)
            }
        }
        .frame(width: size, height: size)
        .accessibilityHidden(true)
    }
}

/// Karte „Korblo Plus“ auf der Aktionsfläche; führt zur Plus-Seite. Text und Marke kommen aus `PlusScreen`,
/// damit Karte und Seite dasselbe sagen.
private struct ProfilePlusCard: View {
    @Environment(PlusModel.self) private var purchase
    @Environment(\.appLanguage) private var language

    private var badge: String { purchase.showsOpenPhase ? language.text("Korblo Plus · Testphase") : "Korblo Plus" }

    private var title: String {
        if purchase.showsOpenPhase { return language.text("Plus ist gerade für alle frei") }
        if purchase.status?.active == true { return language.text("Plus ist für dein Konto aktiv.") }
        return language.text("Mehr sparen mit Plus")
    }

    private var subtitle: String {
        purchase.showsOpenPhase ? language.text("Für jedes angemeldete Konto, ohne Abo und ohne Kosten.")
            : language.text("Ohne Werbung, ein Abo für deine ganze Familie oder WG.")
    }

    var body: some View {
        NavigationLink { PlusScreen() } label: { card }
            .buttonStyle(.plain)
            .accessibilityLabel(Text(verbatim: "\(badge): \(title). \(subtitle)"))
            .accessibilityHint("Mehr über Plus erfahren")
            .accessibilityIdentifier("profile.plus")
    }

    private var card: some View {
        HStack(alignment: .center, spacing: Metrics.Space.three) {
            VStack(alignment: .leading, spacing: Metrics.Space.two) {
                Text(badge.uppercased(with: language.locale))
                    .tracking(0.4)
                    .korbloText(11, .bold, relativeTo: .caption2)
                    .foregroundStyle(Color.white)
                    .padding(.horizontal, Metrics.Inset.pillH)
                    .padding(.vertical, Metrics.Inset.pillV)
                    .background(Color.white.opacity(0.2), in: Capsule())
                Text(title)
                    .korbloText(.sectionTitle)
                    .foregroundStyle(Color.white)
                Text(subtitle)
                    .korbloText(.body)
                    .foregroundStyle(Color.white)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            Image(systemName: "chevron.right")
                .font(.system(size: 15, weight: .bold))
                .foregroundStyle(Color.white)
                .accessibilityHidden(true)
        }
        .multilineTextAlignment(.leading)
        .padding(Metrics.Inset.banner)
        .background(AppColors.action, in: RoundedRectangle(cornerRadius: Metrics.Radius.large, style: .continuous))
        .contentShape(RoundedRectangle(cornerRadius: Metrics.Radius.large, style: .continuous))
    }
}
