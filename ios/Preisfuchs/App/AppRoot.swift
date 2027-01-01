import PreisfuchsData
import SwiftUI

/// Wurzel der App: die Tabs, darüber beim ersten Start die Einführung und ganz oben beim App-Start die
/// Start-Animation (Reihenfolge wie mobile/src/app/_layout.tsx: Intro → Einführung → Tabs).
///
/// Die Tabs liegen von Anfang an darunter: So laden die Preise schon während Animation und Einführung, und
/// Standort und Darstellung aus der Einführung wirken sofort (`RootTabView` beobachtet beide).
struct AppRoot: View {
    let model: PriceListModel

    /// „Einführung fertig“ in den UserDefaults. Wer den Wert auf false setzt (z. B. „Einrichtung erneut
    /// starten“ im Profil über `@AppStorage(AppRoot.onboardingDoneKey)`), sieht die Einführung sofort wieder.
    static let onboardingDoneKey = "korblo.onboarding.done"

    @AppStorage(AppRoot.onboardingDoneKey) private var onboardingDone = false
    @State private var invitation: GroupInvitation?
    @State private var showsIntro = !LaunchFlags.skipIntro
    /// Sicherheitsnetz: Antwortet die Quelle sehr lange nicht, wartet die Start-Animation nicht endlos.
    @State private var introWaitedLong = false
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    /// Einmal beim App-Start (aus `PreisfuchsApp.init`): `--reset-onboarding` löscht den gespeicherten Stand.
    static func prepareLaunch(defaults: UserDefaults = .standard) {
        #if DEBUG
        if LaunchFlags.demoData, LaunchFlags.arguments.contains("--reset-language") {
            defaults.removeObject(forKey: LanguagePreference.storageKey)
        }
        #endif
        if LaunchFlags.resetShareHint { defaults.removeObject(forKey: ShareHintStore.dismissedKey) }
        guard LaunchFlags.resetOnboarding else { return }
        defaults.removeObject(forKey: onboardingDoneKey)
        defaults.removeObject(forKey: OnboardingTutorial.seenKey)
    }

    /// `--skip-onboarding` blendet die Einführung nur aus und ändert den gespeicherten Stand nicht.
    private var showsOnboarding: Bool { !onboardingDone && !LaunchFlags.skipOnboarding }

    /// Mit Einführung gibt es nichts abzuwarten; sonst blendet die Animation aus, sobald Preise da sind
    /// oder das Laden gescheitert ist.
    private var introReady: Bool {
        showsOnboarding || introWaitedLong || model.loadedAt != nil || model.errorMessage != nil
            || !model.products.isEmpty
    }

    var body: some View {
        ZStack {
            RootTabView(model: model)
                // Verdeckte Tabs sind für VoiceOver und UI-Tests nicht erreichbar.
                .accessibilityHidden(showsOnboarding || showsIntro)
            if showsOnboarding {
                OnboardingView(model: model) { finishOnboarding() }
                    .accessibilityHidden(showsIntro)
                    .transition(.opacity)
                    .zIndex(1)
            }
            if showsIntro {
                BrandIntro(ready: introReady, hold: LaunchFlags.holdIntro) { showsIntro = false }
                    .zIndex(2)
            }
        }
        .onOpenURL { openInvitation($0) }
        .onContinueUserActivity(NSUserActivityTypeBrowsingWeb) { activity in
            if let url = activity.webpageURL { openInvitation(url) }
        }
        .sheet(item: $invitation) { invitation in
            GroupInvitationSheet(model: model, invitation: invitation)
        }
        .task {
            try? await Task.sleep(for: .seconds(8))
            introWaitedLong = true
        }
    }

    private func openInvitation(_ url: URL) {
        guard let code = GroupInvite.universalLinkCode(url), invitation?.code != code else { return }
        invitation = GroupInvitation(code: code)
    }

    private func finishOnboarding() {
        withAnimation(reduceMotion ? nil : .easeOut(duration: 0.25)) { onboardingDone = true }
    }
}
