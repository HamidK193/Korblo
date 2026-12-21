import PreisfuchsDomain
import SwiftUI
import UIKit

/// Einführung beim ersten Start wie in der Android-App (mobile/src/components/onboarding.tsx): drei Folien zum
/// Nutzen, dann Standort und „Meine Märkte“ (beides freiwillig), zum Schluss das Angebot der kurzen
/// Einführung in Karten (`OnboardingTutorial`). „Überspringen“ auf den Folien beendet alles mit einem Tipp.
struct OnboardingView: View {
    let model: PriceListModel
    /// Einführung beendet (fertig oder übersprungen).
    let onDone: () -> Void

    @State private var step = OnboardingStep.slides
    @AppStorage(OnboardingTutorial.seenKey) private var tutorialSeen = false
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        content
            .frame(maxWidth: 620)
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .background(AppColors.paper.ignoresSafeArea())
            // Die Einführung liegt über den Tabs: Tipps daneben dürfen nicht nach unten durchgehen.
            .contentShape(Rectangle())
    }

    @ViewBuilder
    private var content: some View {
        switch step {
        case .slides:
            OnboardingSlides(onDone: { go(to: .location) }, onSkip: onDone) {
                model.selectedTab = .search
                onDone()
            }
        case .location:
            VStack(spacing: 0) {
                OnboardingProgress(step: 0, count: 2)
                OnboardingLocationStep(onNext: { go(to: .stores) })
            }
        case .stores:
            VStack(spacing: 0) {
                OnboardingProgress(step: 1, count: 2)
                OnboardingStoresStep(model: model, onNext: { finishSetup() })
            }
        case .offer:
            OnboardingTutorialOffer(onWatch: { go(to: .tutorial) }, onSkip: { finishTutorial() })
        case .tutorial:
            OnboardingTutorial { _ in finishTutorial() }
        }
    }

    private func go(to next: OnboardingStep) {
        withAnimation(reduceMotion ? nil : .easeInOut(duration: 0.2)) { step = next }
    }

    /// Nach Standort und Märkten: einmal die kurze Einführung anbieten. Wer sie schon kennt
    /// (Einrichtung erneut gestartet), ist fertig.
    private func finishSetup() {
        if tutorialSeen {
            onDone()
        } else {
            go(to: .offer)
        }
    }

    private func finishTutorial() {
        tutorialSeen = true
        onDone()
    }
}

private enum OnboardingStep {
    case slides, location, stores, offer, tutorial
}

// MARK: - Folien

private struct OnboardingSlide: Identifiable {
    let id: Int
    /// SF Symbol im Butter-Kreis; nil zeigt das Korblo-Zeichen.
    let systemImage: String?
    let title: String
    let text: String
}

private struct OnboardingSlides: View {
    let onDone: () -> Void
    let onSkip: () -> Void
    let onSearch: () -> Void

    @State private var page = 0
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    private static let slides = [
        OnboardingSlide(id: 0, systemImage: nil, title: "Angebote vergleichen, bevor du losgehst",
                        text: "Suche Lebensmittel, lege sie in deinen Korb und vergleiche die beobachteten Preise. Das geht ohne Konto."),
        OnboardingSlide(id: 1, systemImage: "cart.fill", title: "Einkauf clever aufteilen",
                        text: "Korblo rechnet aus, ob ein Markt reicht oder ob zwei Märkte zusammen günstiger sind."),
        // Tester-Feedback 19.12.2026: gemeinsames Einkaufen gleich beim ersten Start zeigen (docs/UX_V3_EINFACH.md).
        OnboardingSlide(id: 2, systemImage: "person.2.fill", title: "Gemeinsam einkaufen",
                        text: "Teile deinen Korb mit Partner, Familie oder WG. Neue Artikel und Haken seht ihr sofort."),
        OnboardingSlide(id: 3, systemImage: "checkmark.shield.fill", title: "Ehrliche Preise mit Datum",
                        text: "Jeder Preis zeigt, wann er beobachtet wurde. Preise sind Beobachtungen, im Markt kann der Preis abweichen."),
    ]

    private var isLast: Bool { page >= Self.slides.count - 1 }

    var body: some View {
        VStack(spacing: 0) {
            skipBar
            TabView(selection: $page) {
                ForEach(Self.slides) { slide in
                    OnboardingSlidePage(slide: slide).tag(slide.id)
                }
            }
            .tabViewStyle(.page(indexDisplayMode: .never))
            VStack(spacing: Metrics.Space.five) {
                OnboardingDots(count: Self.slides.count, page: page, noun: "Seite")
                Button(LocalizedStringKey(isLast ? "Los geht’s" : "Weiter")) { next() }
                    .buttonStyle(.korbloPrimary)
                    .accessibilityIdentifier("onboarding.next")
                Button(LocalizedStringKey(Wording.findProducts), action: onSearch)
                    .buttonStyle(.korbloSecondary)
                    .accessibilityIdentifier("onboarding.search")
            }
            .padding(Metrics.Space.five)
        }
    }

    private var skipBar: some View {
        HStack {
            Spacer()
            Button { onSkip() } label: {
                Text("Überspringen")
                    .korbloText(15, .semibold, relativeTo: .subheadline)
                    .foregroundStyle(AppColors.inkSecondary)
                    .padding(.horizontal, Metrics.Space.two)
                    .frame(minHeight: Metrics.touch)
                    .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityIdentifier("onboarding.skip")
        }
        .padding(.horizontal, Metrics.Space.five)
        .padding(.top, Metrics.Space.two)
    }

    private func next() {
        if isLast {
            onDone()
        } else {
            withAnimation(reduceMotion ? nil : .easeInOut(duration: 0.3)) { page += 1 }
        }
    }
}

private struct OnboardingSlidePage: View {
    let slide: OnboardingSlide

    var body: some View {
        OnboardingCentered {
            VStack(spacing: Metrics.Space.five) {
                if let systemImage = slide.systemImage {
                    IconBadge(systemImage: systemImage, size: 128)
                } else {
                    OnboardingBrandMark(size: 128)
                }
                Text(LocalizedStringKey(slide.title))
                    .korbloDisplay(28, relativeTo: .title)
                    .foregroundStyle(AppColors.ink)
                    .accessibilityAddTraits(.isHeader)
                Text(LocalizedStringKey(slide.text))
                    .korbloText(16)
                    .lineSpacing(3)
                    .foregroundStyle(AppColors.inkSecondary)
                if slide.id == 0 { OnboardingThemeChoice() }
            }
            .multilineTextAlignment(.center)
            .padding(.horizontal, Metrics.Space.six)
            .padding(.vertical, Metrics.Space.three)
        }
    }
}

/// Gleich auf der ersten Folie: Hell, Dunkel oder wie das Gerät. Später unter Profil → Darstellung.
private struct OnboardingThemeChoice: View {
    @AppStorage(AppearancePreference.storageKey) private var appearance = AppearancePreference.system.rawValue

    private var selection: Binding<AppearancePreference> {
        Binding(get: { AppearancePreference(rawValue: appearance) ?? .system },
                set: { appearance = $0.rawValue })
    }

    var body: some View {
        VStack(spacing: Metrics.Space.two) {
            Text("Darstellung")
                .korbloText(13, .bold, relativeTo: .footnote)
                .foregroundStyle(AppColors.inkSecondary)
            KorbloSegmented(label: "Darstellung", options: AppearancePreference.allCases, selection: selection) { $0.title }
            Text("Später änderbar unter Profil → Darstellung.")
                .korbloText(12, relativeTo: .caption)
                .foregroundStyle(AppColors.inkSecondary)
        }
        .frame(maxWidth: .infinity)
    }
}

// MARK: - Standort und Märkte

/// Schritt Standort: Postleitzahl und Umkreis, gleiche Felder und gleiche Prüfung wie das Standort-Blatt.
private struct OnboardingLocationStep: View {
    let onNext: () -> Void

    @AppStorage(LocationPreference.postalCodeKey) private var savedPostalCode = ""
    @AppStorage(LocationPreference.radiusKey) private var savedRadiusKM = LocationPreference.defaultRadiusKM
    @State private var postalCode = ""
    @State private var radiusKM = LocationPreference.defaultRadiusKM

    private var preference: LocationPreference? { LocationPreference(postalCode: postalCode, radiusKM: radiusKM) }

    /// Der Standort ist freiwillig: Mit leerem Feld geht es ohne Standort weiter. Nur eine angefangene,
    /// ungültige Postleitzahl sperrt den Knopf (gleiche Regel wie „Speichern“ im Standort-Blatt).
    private var canContinue: Bool { postalCode.isEmpty || preference != nil }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: Metrics.Space.four) {
                OnboardingStepHeader(systemImage: "mappin.circle", title: "Wo kaufst du ein?",
                                     text: "Gib deine Postleitzahl ein oder nutze deinen ungefähren Standort. Korblo zeigt dir die Supermärkte im Umkreis.")
                    .padding(.top, Metrics.Space.four)
                UseMyLocationButton(postalCode: $postalCode)
                LocationPostalCodeField(postalCode: $postalCode)
                Kicker("Umkreis")
                LocationRadiusChips(radiusKM: $radiusKM)
                Button(LocalizedStringKey(postalCode.isEmpty ? "Weiter ohne Standort" : "Märkte suchen")) { saveAndContinue() }
                    .buttonStyle(.korbloPrimary)
                    .disabled(!canContinue)
                    .accessibilityIdentifier("onboarding.next")
                if !postalCode.isEmpty {
                    // Angefangene Eingabe verwerfen und ohne Standort weiter.
                    Button("Standort später einrichten") { onNext() }
                        .buttonStyle(.korbloSecondary)
                        .accessibilityIdentifier("onboarding.later")
                }
                privacyNote
            }
            .padding(Metrics.Space.five)
        }
        .scrollDismissesKeyboard(.interactively)
        .onAppear {
            postalCode = savedPostalCode
            radiusKM = LocationPreference.nearestRadius(savedRadiusKM)
        }
    }

    private var privacyNote: some View {
        HStack(alignment: .top, spacing: Metrics.Space.two) {
            Image(systemName: "lock.fill")
                .font(.system(size: 13))
                .foregroundStyle(AppColors.inkSecondary)
                .accessibilityHidden(true)
            Text(LocalizedStringKey(LocationTexts.privacy))
                .korbloText(12, relativeTo: .caption)
                .foregroundStyle(AppColors.inkSecondary)
        }
    }

    /// Speichert wie das Standort-Blatt; `RootTabView` lädt daraufhin die Märkte im Umkreis. Ein leeres Feld
    /// heißt „ohne Standort“: Eine früher gespeicherte Postleitzahl (Einrichtung erneut gestartet) entfällt.
    private func saveAndContinue() {
        guard canContinue else { return }
        if let preference {
            savedPostalCode = preference.postalCode
            savedRadiusKM = preference.radiusKM
        } else {
            savedPostalCode = ""
        }
        onNext()
    }
}

/// Schritt „Deine Märkte“: dieselbe Auswahl wie Profil → Meine Märkte.
private struct OnboardingStoresStep: View {
    let model: PriceListModel
    let onNext: () -> Void
    @Environment(\.appLanguage) private var language

    private var nextLabel: String {
        guard let chosen = model.preferredChains else { return language.text("Weiter (alle Märkte)") }
        return language.text("Weiter (%lld ausgewählt)", fallback: "Weiter (%lld ausgewählt)", chosen.count)
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: Metrics.Space.five) {
                OnboardingStepHeader(systemImage: "storefront.fill", title: "Deine Märkte (optional)",
                                     text: "Wähle, wo du einkaufst – nur diese Märkte vergleichen wir.")
                if let notice = model.locationNotice {
                    Text(notice)
                        .korbloText(13, .semibold, relativeTo: .footnote)
                        .foregroundStyle(AppColors.inkSecondary)
                        .multilineTextAlignment(.center)
                        .frame(maxWidth: .infinity)
                }
                StoresSelectionList(model: model)
            }
            .padding(Metrics.Space.five)
        }
        // Die Knöpfe bleiben unten stehen; die Liste der Märkte rollt darüber.
        .safeAreaInset(edge: .bottom, spacing: 0) {
            VStack(spacing: Metrics.Space.two) {
                Button(nextLabel) { onNext() }
                    .buttonStyle(.korbloPrimary)
                    .accessibilityIdentifier("onboarding.next")
                Button("Märkte später auswählen") {
                    // Später wählen heißt: vorerst zählen alle Märkte.
                    model.setPreferredChains(nil)
                    onNext()
                }
                .buttonStyle(.korbloSecondary)
                .accessibilityIdentifier("onboarding.later")
            }
            .padding(.horizontal, Metrics.Space.five)
            .padding(.vertical, Metrics.Space.three)
            .background(AppColors.paper)
        }
    }
}

private struct OnboardingStepHeader: View {
    let systemImage: String
    let title: String
    let text: String

    var body: some View {
        VStack(spacing: Metrics.Space.three) {
            IconBadge(systemImage: systemImage, size: 72)
            Text(LocalizedStringKey(title))
                .korbloDisplay(26, relativeTo: .title2)
                .foregroundStyle(AppColors.ink)
                .accessibilityAddTraits(.isHeader)
            Text(LocalizedStringKey(text))
                .korbloText(15, relativeTo: .subheadline)
                .lineSpacing(3)
                .foregroundStyle(AppColors.inkSecondary)
        }
        .multilineTextAlignment(.center)
        .frame(maxWidth: .infinity)
    }
}

/// Fortschritt der Einrichtung als schmale Balken (Standort, Märkte).
private struct OnboardingProgress: View {
    let step: Int
    let count: Int

    var body: some View {
        HStack(spacing: Metrics.Space.one) {
            ForEach(0..<count, id: \.self) { index in
                Capsule()
                    .fill(index <= step ? AppColors.accent : AppColors.border)
                    .frame(height: 4)
            }
        }
        .padding(.horizontal, Metrics.Space.five)
        .padding(.top, Metrics.Space.three)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("Schritt \(step + 1) von \(count)")
    }
}

// MARK: - Angebot der kurzen Einführung

/// Letzter Schritt: Einführung ansehen oder direkt loslegen (nie erzwungen).
private struct OnboardingTutorialOffer: View {
    let onWatch: () -> Void
    let onSkip: () -> Void

    var body: some View {
        VStack(spacing: 0) {
            OnboardingCentered {
                VStack(alignment: .leading, spacing: Metrics.Space.five) {
                    OnboardingBrandMark(size: 96)
                        .frame(maxWidth: .infinity, minHeight: 180)
                        .background(AppColors.pastelLavender,
                                    in: RoundedRectangle(cornerRadius: Metrics.Radius.hero, style: .continuous))
                    VStack(alignment: .leading, spacing: Metrics.Space.three) {
                        Text("Kurze Einführung?")
                            .korbloDisplay(28, relativeTo: .title)
                            .foregroundStyle(AppColors.ink)
                            .accessibilityAddTraits(.isHeader)
                        Text("In \(OnboardingTutorialTopic.allCases.count) Karten zeigen wir dir, was nicht von selbst klar ist: Korb, Märkte, Einkaufsmodus, Teilen und Preise.")
                            .korbloText(16)
                            .lineSpacing(4)
                            .foregroundStyle(AppColors.ink)
                        Text("Du findest sie später im Profil unter Hilfe.")
                            .korbloText(13, relativeTo: .footnote)
                            .foregroundStyle(AppColors.inkSecondary)
                    }
                }
                .padding(.horizontal, Metrics.page)
                .padding(.vertical, Metrics.Space.three)
            }
            VStack(spacing: 10) {
                Button("Kurze Einführung ansehen") { onWatch() }
                    .buttonStyle(.korbloPrimary)
                    .accessibilityIdentifier("onboarding.next")
                Button("Direkt loslegen") { onSkip() }
                    .buttonStyle(.korbloSecondary)
                    .accessibilityIdentifier("onboarding.done")
            }
            .padding(.horizontal, Metrics.page)
            .padding(.bottom, Metrics.Space.four)
        }
    }
}

// MARK: - Kurze Einführung in Karten

/// Kurze Einführung wie mobile/src/components/tutorial.tsx: wischbare Karten mit Punkten, „Zurück“, „Weiter“
/// und „Überspringen“. Nur was nicht selbsterklärend ist und was es auf dem iPhone gibt. Die Bilder sind
/// kleine Nachbauten aus echten Bausteinen der App mit Beispielnamen statt echter Märkte und Preise.
///
/// Füllt den ganzen Bildschirm; später aus dem Profil z. B. über `.fullScreenCover` zeigen.
/// `onClose(true)` nach der letzten Karte, `onClose(false)` beim Überspringen.
struct OnboardingTutorial: View {
    let onClose: (Bool) -> Void

    /// „Kurze Einführung gesehen oder abgelehnt“ in den UserDefaults: Die Einrichtung bietet sie dann nicht noch einmal an.
    static let seenKey = "korblo.tutorial.seen"

    @State private var page = 0
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.appLanguage) private var language

    private var topics: [OnboardingTutorialTopic] { OnboardingTutorialTopic.allCases }
    private var isLast: Bool { page >= topics.count - 1 }

    var body: some View {
        VStack(spacing: 0) {
            header
            TabView(selection: $page) {
                ForEach(topics) { topic in
                    OnboardingTutorialPage(topic: topic).tag(topic.rawValue)
                }
            }
            .tabViewStyle(.page(indexDisplayMode: .never))
            footer
        }
        .frame(maxWidth: 620)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(AppColors.paper.ignoresSafeArea())
        .onChange(of: page) { announcePage() }
    }

    private var header: some View {
        HStack {
            Kicker("Kurze Einführung")
            Spacer()
            Button { onClose(false) } label: {
                Text("Überspringen")
                    .korbloText(15, .bold, relativeTo: .subheadline)
                    .foregroundStyle(AppColors.inkSecondary)
                    .padding(.leading, Metrics.Space.three)
                    .frame(minHeight: Metrics.touch)
                    .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityHint("Schließt die Einführung.")
            .accessibilityIdentifier("onboarding.skip")
        }
        .padding(.horizontal, Metrics.page)
    }

    private var footer: some View {
        VStack(spacing: Metrics.Space.four) {
            OnboardingDots(count: topics.count, page: page, noun: "Karte")
            HStack(spacing: 10) {
                if page > 0 {
                    Button("Zurück") { show(page - 1) }
                        .buttonStyle(.korbloSecondary)
                        .accessibilityIdentifier("onboarding.back")
                }
                Button(LocalizedStringKey(isLast ? "Los geht’s" : "Weiter")) { advance() }
                    .buttonStyle(.korbloPrimary)
                    .accessibilityIdentifier("onboarding.next")
            }
        }
        .padding(.horizontal, Metrics.page)
        .padding(.top, Metrics.Space.two)
        .padding(.bottom, Metrics.Space.three)
    }

    private func advance() {
        if isLast {
            onClose(true)
        } else {
            show(page + 1)
        }
    }

    private func show(_ index: Int) {
        withAnimation(reduceMotion ? nil : .easeInOut(duration: 0.3)) { page = index }
    }

    private func announcePage() {
        guard topics.indices.contains(page) else { return }
        let phrase = language.text("Karte %lld von %lld: %@", fallback: "Karte %lld von %lld: %@",
                                   page + 1, topics.count, language.text(topics[page].title))
        UIAccessibility.post(notification: .announcement, argument: phrase)
    }
}

/// Karten der kurzen Einführung. Die Karte „Gemeinsam einkaufen“ heißt auf Android bisher „Teilen und Konto“
/// (docs/UX_V3_EINFACH.md, „Gemeinsam einkaufen sichtbar machen“, Punkt 5).
private enum OnboardingTutorialTopic: Int, CaseIterable, Identifiable {
    case basket, comparison, stores, shoppingMode, sharing, prices, helpers

    var id: Int { rawValue }

    /// Pastellfläche hinter dem Beispielbild.
    var tint: Color {
        switch self {
        case .basket, .shoppingMode: AppColors.pastelButter
        case .comparison, .prices: AppColors.pastelMint
        case .stores, .helpers: AppColors.pastelPeach
        case .sharing: AppColors.pastelLavender
        }
    }

    var title: String {
        switch self {
        case .basket: "Dein \(Wording.basket)"
        case .comparison: "Ein Markt oder zwei"
        case .stores: "Deine Märkte, dein Umkreis"
        case .shoppingMode: "Im Laden: \(Wording.shoppingMode)"
        case .sharing: "Gemeinsam einkaufen"
        case .prices: "Preise richtig lesen"
        case .helpers: "Noch ein paar Helfer"
        }
    }

    var text: LocalizedStringKey {
        switch self {
        case .basket:
            "Artikel kommen über die Suche, den Scanner oder das „+“ an Produkten in den Korb. Tippst du einen Artikel an, änderst du die Menge oder nimmst ihn wieder heraus."
        case .comparison:
            "Der Korb zeigt oben, wo dein Einkauf insgesamt am wenigsten kostet. Vorn steht der Markt, der die meisten Artikel abdeckt und dabei am günstigsten ist. Der Vergleich aller Märkte zeigt auch, ob zwei Märkte zusammen günstiger sind und was du wo kaufst. Fehlende Preise zählen nicht mit."
        case .stores:
            "Verglichen werden nur deine aktiven Märkte. Welche infrage kommen, hängt von Postleitzahl und Umkreis ab: Profil → Standort und Profil → Meine Märkte. Preise, die nur mit einer Händler-App gelten, sind markiert."
        case .shoppingMode:
            "Du startest ihn oben im Korb mit „Einkaufsmodus“ für deinen günstigsten Markt. Im Laden hakst du ab, was im Wagen liegt. Der Bildschirm bleibt dabei an."
        case .sharing:
            "Mit „Teilen“ oben im Korb kauft die Familie mit: Neue Artikel und Haken seht ihr sofort. Mit Konto ist dein Korb auch auf korblo.de."
        case .prices:
            "Preise sind Beobachtungen, keine Live-Preise. Das Datum unten rechts zeigt, wann der Preis beobachtet wurde. Ist es älter als \(PricingRules.staleAfterDays) Tage, ist es farbig markiert. Basics zeigen je Kette das günstigste vergleichbare Produkt aller Marken, auf die gleiche Menge umgerechnet."
        case .helpers:
            "Preisalarm: Wunschpreis auf der Produktseite setzen, Korblo zeigt dir einen Hinweis, sobald ein beobachteter Preis darunter liegt. Scanner: Barcode scannen, das Produkt öffnet sich. Preis melden: Preis aus dem Markt schicken (mit Anmeldung)."
        }
    }
}

private struct OnboardingTutorialPage: View {
    let topic: OnboardingTutorialTopic

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: Metrics.Space.five) {
                // Beispielbild: nur Deko, der Text erklärt alles.
                OnboardingTutorialVisual(topic: topic)
                    .padding(18)
                    .frame(maxWidth: .infinity, minHeight: 220)
                    .background(topic.tint, in: RoundedRectangle(cornerRadius: Metrics.Radius.hero, style: .continuous))
                    .allowsHitTesting(false)
                    .accessibilityHidden(true)
                VStack(alignment: .leading, spacing: Metrics.Space.three) {
                    Text(LocalizedStringKey(topic.title))
                        .korbloDisplay(27, relativeTo: .title)
                        .foregroundStyle(AppColors.ink)
                        .accessibilityAddTraits(.isHeader)
                    Text(topic.text)
                        .korbloText(16)
                        .lineSpacing(4)
                        .foregroundStyle(AppColors.ink)
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.horizontal, Metrics.page)
            .padding(.top, Metrics.Space.three)
            .padding(.bottom, Metrics.Space.five)
        }
    }
}

/// Beispielwerte der Nachbauten: erfundene Preise und Daten, keine Beobachtungen.
private enum OnboardingExample {
    static func euro(_ cents: Int) -> String {
        PriceFormatting.euro(Decimal(cents) / 100)
    }

    /// Ein Datum vor `daysAgo` Tagen, damit das Beispiel „frisch“ und „alt“ immer stimmt.
    static func date(daysAgo: Int) -> Date {
        Calendar.current.date(byAdding: .day, value: -daysAgo, to: .now) ?? .now
    }
}

private struct OnboardingTutorialVisual: View {
    let topic: OnboardingTutorialTopic

    var body: some View {
        switch topic {
        case .basket: basket
        case .comparison: comparison
        case .stores: stores
        case .shoppingMode: shoppingMode
        case .sharing: sharing
        case .prices: prices
        case .helpers: helpers
        }
    }

    private var basket: some View {
        OnboardingMiniCard {
            OnboardingMiniRow("Milch · 1 l", meta: "2 × \(OnboardingExample.euro(109))") { stepper }
            OnboardingMiniRow("Butter · 250 g", meta: "1 × \(OnboardingExample.euro(179))", checked: true)
        }
    }

    private var stepper: some View {
        HStack(spacing: 10) {
            Image(systemName: "minus").font(.system(size: 12, weight: .semibold))
            Text("2").korbloText(14, .heavy, relativeTo: .subheadline)
            Image(systemName: "plus").font(.system(size: 12, weight: .semibold))
        }
        .foregroundStyle(AppColors.ink)
        .padding(.horizontal, 10)
        .padding(.vertical, 4)
        .background(AppColors.soft, in: Capsule())
    }

    private var comparison: some View {
        OnboardingMiniCard(padding: 6, spacing: 2) {
            rankRow(place: 1, name: "Markt A", cents: 1240)
            rankRow(place: 2, name: "Markt B", cents: 1315)
        }
    }

    private func rankRow(place: Int, name: String, cents: Int) -> some View {
        let first = place == 1
        return HStack(spacing: 10) {
            Text("\(place)")
                .korbloText(12, .heavy, relativeTo: .caption)
                .foregroundStyle(first ? AppColors.butter : AppColors.ink)
                .frame(width: 24, height: 24)
                .background(first ? AppColors.inverse : AppColors.soft, in: Circle())
            Text(name)
                .korbloText(14, .heavy, relativeTo: .subheadline)
                .foregroundStyle(AppColors.ink)
                .frame(maxWidth: .infinity, alignment: .leading)
            Text(OnboardingExample.euro(cents))
                .korbloDisplay(first ? 19 : 17)
                .foregroundStyle(AppColors.ink)
        }
        .padding(8)
        .background(first ? AppColors.butter : Color.clear,
                    in: RoundedRectangle(cornerRadius: Metrics.Radius.medium, style: .continuous))
    }

    private var stores: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(spacing: 6) {
                Image(systemName: "mappin.and.ellipse").font(.system(size: 14, weight: .semibold))
                Text("Deine PLZ · 5 km").korbloText(14, .heavy, relativeTo: .subheadline)
            }
            .foregroundStyle(AppColors.ink)
            .padding(.horizontal, 14)
            .padding(.vertical, 9)
            .background(AppColors.butter, in: Capsule())
            OnboardingMiniCard {
                OnboardingMiniRow("Markt A", meta: "aktiv", checked: nil) { CheckCircle(checked: true) }
                OnboardingMiniRow("Markt B", meta: "aktiv", checked: nil) { CheckCircle(checked: true) }
                OnboardingMiniRow("Markt C", checked: nil) { CheckCircle(checked: false) }
            }
        }
    }

    private var shoppingMode: some View {
        VStack(alignment: .leading, spacing: 10) {
            // Fortschritt: die Hälfte erledigt.
            HStack(spacing: 0) {
                Capsule().fill(AppColors.savingsFill)
                Color.clear
            }
            .frame(height: 8)
            .background(AppColors.card, in: Capsule())
            OnboardingMiniCard {
                OnboardingMiniRow("Bananen · 1 kg", checked: true)
                OnboardingMiniRow("Nudeln · 500 g")
            }
            Text("1 von 2 erledigt")
                .korbloText(12, .semibold, relativeTo: .caption)
                .foregroundStyle(AppColors.ink)
        }
    }

    private var sharing: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(spacing: 6) {
                Image(systemName: "person.2.fill").font(.system(size: 13, weight: .semibold))
                Text(LocalizedStringKey(Wording.share)).korbloText(13, .bold, relativeTo: .footnote)
            }
            .foregroundStyle(AppColors.onInverse)
            .padding(.horizontal, 12)
            .padding(.vertical, 7)
            .background(AppColors.inverse, in: Capsule())
            OnboardingMiniCard {
                OnboardingMiniRow("Brot · 500 g")
                OnboardingMiniRow("Äpfel · 1 kg", meta: "von Anna", checked: true)
            }
        }
    }

    private var prices: some View {
        HStack(alignment: .top, spacing: 10) {
            priceCard(name: "Milch · 1 l", cents: 109, daysAgo: 2)
            priceCard(name: "Butter · 250 g", cents: 179, daysAgo: 45)
        }
    }

    private func priceCard(name: String, cents: Int, daysAgo: Int) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(name)
                .korbloText(12, .bold, relativeTo: .caption)
                .foregroundStyle(AppColors.ink)
                .lineLimit(1)
            Text(OnboardingExample.euro(cents))
                .korbloDisplay(19)
                .foregroundStyle(AppColors.accent)
            HStack(spacing: 4) {
                Text("Markt A")
                    .korbloText(11, relativeTo: .caption2)
                    .foregroundStyle(AppColors.inkSecondary)
                    .frame(maxWidth: .infinity, alignment: .leading)
                ObservedDate(date: OnboardingExample.date(daysAgo: daysAgo))
            }
        }
        .padding(10)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(AppColors.card, in: RoundedRectangle(cornerRadius: Metrics.Radius.row, style: .continuous))
    }

    private var helpers: some View {
        OnboardingMiniCard(padding: 14, spacing: 12) {
            helperRow("bell", "Preisalarm")
            helperRow("barcode.viewfinder", "Scanner")
            helperRow("camera", "Preis melden")
        }
    }

    private func helperRow(_ systemImage: String, _ label: String) -> some View {
        HStack(spacing: 10) {
            Image(systemName: systemImage)
                .font(.system(size: 16, weight: .medium))
                .foregroundStyle(AppColors.accent)
                .frame(width: 34, height: 34)
                .background(AppColors.soft, in: Circle())
            Text(LocalizedStringKey(label))
                .korbloText(14, .heavy, relativeTo: .subheadline)
                .foregroundStyle(AppColors.ink)
        }
    }
}

/// Kleine Karte der Nachbauten.
private struct OnboardingMiniCard<Content: View>: View {
    private let padding: CGFloat
    private let spacing: CGFloat
    private let content: Content

    init(padding: CGFloat = 10, spacing: CGFloat = 8, @ViewBuilder content: () -> Content) {
        self.padding = padding
        self.spacing = spacing
        self.content = content()
    }

    var body: some View {
        VStack(alignment: .leading, spacing: spacing) { content }
            .padding(padding)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(AppColors.card, in: RoundedRectangle(cornerRadius: Metrics.Radius.row, style: .continuous))
    }
}

/// Zeile der Nachbauten: Abhaken-Kreis (bei `checked` nil keiner), Titel, kleine Zeile, Inhalt rechts.
private struct OnboardingMiniRow<Trailing: View>: View {
    private let title: String
    private let meta: String?
    private let checked: Bool?
    private let trailing: Trailing

    init(_ title: String, meta: String? = nil, checked: Bool? = false, @ViewBuilder trailing: () -> Trailing) {
        self.title = title
        self.meta = meta
        self.checked = checked
        self.trailing = trailing()
    }

    private var isDone: Bool { checked == true }

    var body: some View {
        HStack(spacing: 10) {
            if let checked { CheckCircle(checked: checked) }
            VStack(alignment: .leading, spacing: 0) {
                Text(LocalizedStringKey(title))
                    .strikethrough(isDone)
                    .korbloText(14, .heavy, relativeTo: .subheadline)
                    .foregroundStyle(isDone ? AppColors.inkSecondary : AppColors.ink)
                if let meta {
                    Text(meta)
                        .korbloText(11, relativeTo: .caption2)
                        .foregroundStyle(AppColors.inkSecondary)
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            trailing
        }
    }
}

private extension OnboardingMiniRow where Trailing == EmptyView {
    init(_ title: String, meta: String? = nil, checked: Bool? = false) {
        self.init(title, meta: meta, checked: checked) { EmptyView() }
    }
}

// MARK: - Bausteine

/// Punkte der Seiten: die aktuelle Seite als kurzer Balken in Tomate.
private struct OnboardingDots: View {
    let count: Int
    let page: Int
    /// „Seite“ oder „Karte“ für VoiceOver.
    let noun: String

    var body: some View {
        HStack(spacing: Metrics.Space.two) {
            ForEach(0..<count, id: \.self) { index in
                Capsule()
                    .fill(index == page ? AppColors.accent : AppColors.border)
                    .frame(width: index == page ? 22 : 8, height: 8)
            }
        }
        .animation(.easeInOut(duration: 0.2), value: page)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(noun == "Seite" ? Text("Seite \(page + 1) von \(count)") : Text("\(page + 1) von \(count) Karten"))
    }
}

/// Inhalt mittig; passt er bei großer Schrift oder kleinem Bildschirm nicht, lässt er sich scrollen.
/// Nicht für Inhalte mit Eingabefeldern (zwei Fassungen desselben Inhalts).
private struct OnboardingCentered<Content: View>: View {
    private let content: Content

    init(@ViewBuilder content: () -> Content) {
        self.content = content()
    }

    var body: some View {
        ViewThatFits(in: .vertical) {
            content.frame(maxHeight: .infinity)
            ScrollView { content }
        }
    }
}

/// Korblo-Zeichen wie das App-Symbol (docs/brand/korblo-icon.svg): „k“ und Ring auf Aubergine. Feste Farben in
/// Hell und Dunkel, wie das Bild `brand-mark.png` der Android-App; gezeichnet, weil die App keine Bilder mitliefert.
private struct OnboardingBrandMark: View {
    let size: CGFloat

    var body: some View {
        let unit = size / CGFloat(WordmarkPaths.markGrid)
        ZStack {
            RoundedRectangle(cornerRadius: WordmarkPaths.markCornerRadius * unit, style: .continuous)
                .fill(WordmarkPaths.markColor(WordmarkPaths.markBackgroundHex))
            LineIconShape(icon: LineIcon(paths: [WordmarkPaths.markLetter], grid: WordmarkPaths.markGrid))
                .fill(WordmarkPaths.markColor(WordmarkPaths.markLetterHex))
            Circle()
                .stroke(WordmarkPaths.markColor(WordmarkPaths.markRingHex), lineWidth: WordmarkPaths.markRingStroke * unit)
                .frame(width: WordmarkPaths.markRingRadius * 2 * unit, height: WordmarkPaths.markRingRadius * 2 * unit)
                .position(x: WordmarkPaths.markRingCenter.x * unit, y: WordmarkPaths.markRingCenter.y * unit)
        }
        .frame(width: size, height: size)
        .accessibilityHidden(true)
    }
}
