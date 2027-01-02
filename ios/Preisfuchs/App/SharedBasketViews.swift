import PreisfuchsData
import PreisfuchsDomain
import SwiftUI
import UIKit

/// „Gemeinsam mit Anna und 2 weiteren“ mit kleinen Initialen-Kreisen (Korb-Kopf und Start-Karte „Dein Korb“).
struct SharedWithLine: View {
    let names: [String]
    var circle: CGFloat = 24
    @Environment(\.appLanguage) private var language

    var body: some View {
        if let text = language.sharedWith(names) {
            HStack(spacing: Metrics.Space.two) {
                HStack(spacing: -circle / 3) {
                    ForEach(Array(names.prefix(3).enumerated()), id: \.offset) { _, name in
                        Text(SharedBasketText.initials(name))
                            .font(.system(size: circle * 0.42, weight: .bold, design: .rounded))
                            .foregroundStyle(AppColors.accent)
                            .frame(width: circle, height: circle)
                            .background(AppColors.soft, in: Circle())
                            .overlay { Circle().strokeBorder(AppColors.card, lineWidth: 1.5) }
                    }
                }
                .accessibilityHidden(true)
                Text(text)
                    .korbloText(13, .semibold, relativeTo: .footnote)
                    .foregroundStyle(AppColors.ink)
                    .fixedSize(horizontal: false, vertical: true)
            }
            .accessibilityElement(children: .combine)
            .accessibilityLabel(text)
            .accessibilityIdentifier("basket.sharedWith")
        }
    }
}

/// Einmalige Karte „Zusammen einkaufen?“ unter der Ergebnis-Karte (Regel in `ShareHint`).
struct ShareHintCard: View {
    let invite: () -> Void
    let close: () -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: Metrics.Space.three) {
            HStack(alignment: .top, spacing: Metrics.Space.three) {
                TintedIcon(systemImage: "person.2.fill", tint: AppColors.tintViolet)
                VStack(alignment: .leading, spacing: 2) {
                    Text(LocalizedStringKey(Wording.shareHintTitle))
                        .korbloText(.label)
                        .foregroundStyle(AppColors.ink)
                    Text(LocalizedStringKey(Wording.shareHintText))
                        .korbloText(.body)
                        .foregroundStyle(AppColors.inkSecondary)
                        .fixedSize(horizontal: false, vertical: true)
                }
                .accessibilityElement(children: .combine)
            }
            HStack(spacing: Metrics.Space.two) {
                Button(LocalizedStringKey(Wording.shareHintInvite), action: invite)
                    .buttonStyle(.korbloSecondaryCompact)
                    .accessibilityIdentifier("list.shareHint.invite")
                Button(LocalizedStringKey(Wording.shareHintClose), action: close)
                    .buttonStyle(.plain)
                    .korbloText(14, .bold, relativeTo: .subheadline)
                    .foregroundStyle(AppColors.inkSecondary)
                    .frame(minWidth: Metrics.touch, minHeight: Metrics.touch)
                    .contentShape(Rectangle())
                    // Eigener Name für VoiceOver und UI-Tests: „Schließen“ heißen schon die Knöpfe der Blätter.
                    .accessibilityLabel("Hinweis schließen")
                    .accessibilityHint("Blendet diesen Hinweis dauerhaft aus")
                    .accessibilityIdentifier("list.shareHint.close")
            }
        }
        .padding(Metrics.Inset.card)
        .frame(maxWidth: .infinity, alignment: .leading)
        .korbloSurface(radius: Metrics.Radius.large)
        .accessibilityElement(children: .contain)
        .accessibilityIdentifier("list.shareHint")
    }
}

/// Speicherort der Hinweis-Karte: einmal geschlossen oder eine Einladung geteilt, bleibt sie aus.
enum ShareHintStore {
    static let dismissedKey = "korblo.shareHint.dismissed"

    static func dismiss(defaults: UserDefaults = .standard) { defaults.set(true, forKey: dismissedKey) }
}

/// Teilen des Systems für einen erst gerade erzeugten Einladungslink (ein `ShareLink` braucht ihn vorher).
@MainActor
enum SystemShare {
    static func present(_ text: String, completed: @escaping @Sendable () -> Void = {}) {
        let controller = UIActivityViewController(activityItems: [text], applicationActivities: nil)
        controller.completionWithItemsHandler = { _, done, _, _ in
            if done { completed() }
        }
        let windows = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.flatMap(\.windows)
        var top = (windows.first { $0.isKeyWindow } ?? windows.first)?.rootViewController
        while let presented = top?.presentedViewController, !presented.isBeingDismissed { top = presented }
        guard let top, let source = top.viewIfLoaded, source.window != nil else { return }
        if let popover = controller.popoverPresentationController {
            popover.sourceView = source
            popover.sourceRect = CGRect(x: source.bounds.midX, y: source.bounds.midY, width: 1, height: 1)
            popover.permittedArrowDirections = []
        }
        top.present(controller, animated: true)
    }
}

/// Einladung für eine Gruppe teilen. Eine geteilte Einladung blendet die Hinweis-Karte im Korb dauerhaft aus.
@MainActor
func shareInvite(code: String, group: Household, language: AppLanguage) {
    let clean = GroupInvite.code(from: code)
    let link = GroupInvite.link(code: clean)?.absoluteString ?? GroupInvite.baseURL
    let text = language.text("groups.invite.message",
                             fallback: "Komm in unsere Korblo-Gruppe „%@“! Dann haben wir dieselben Körbe.\n%@\nOder in der Korblo-App im Profil unter „Gemeinsam einkaufen“ den Code %@ eingeben (7 Tage gültig).",
                             group.name, link, clean)
    SystemShare.present(text) {
        ShareHintStore.dismiss()
    }
}
