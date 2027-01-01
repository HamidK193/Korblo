import SwiftUI
import UIKit

/// Angebot zum Zurücknehmen nach einer Aktion ohne Rückfrage, z. B. „Korb leeren“ oder „Preisalarm löschen“
/// (Festlegung 13.12.2026 für alle Plattformen, docs/APP_ABGLEICH.md). `undo` holt den alten Stand zurück;
/// `expire` läuft, wenn die Leiste ohne „Rückgängig“ verschwindet (z. B. um erst dann auf dem Server zu löschen).
struct UndoOffer: Identifiable {
    /// Eigene ID, z. B. die des gelöschten Alarms, wenn das Modell den Zustand hält.
    var id = UUID()
    /// Sichtbarer Text, z. B. „Korb geleert“.
    let message: String
    /// Was „Rückgängig“ für VoiceOver tut, z. B. „Rückgängig: Artikel wieder in den Korb legen“.
    let undoLabel: String
    let undo: @MainActor () -> Void
    var expire: (@MainActor () -> Void)? = nil

    /// Etwa 5 Sekunden; mit VoiceOver doppelt so lange, damit man den Knopf noch erreicht.
    @MainActor static var duration: Duration {
        if let seconds = LaunchFlags.undoSeconds { return .seconds(seconds) }
        return UIAccessibility.isVoiceOverRunning ? .seconds(10) : .seconds(5)
    }
}

/// Dunkle Hinweisleiste unten mit „Rückgängig“; Farben wie in der Android-App (umgekehrt, Knopf in Butter).
struct UndoBar: View {
    let offer: UndoOffer
    let undo: () -> Void

    var body: some View {
        HStack(spacing: Metrics.Space.three) {
            Text(offer.message)
                .korbloText(14, .bold, relativeTo: .subheadline)
                .foregroundStyle(AppColors.onInverse)
                .frame(maxWidth: .infinity, alignment: .leading)
            Button(action: undo) {
                Text(LocalizedStringKey(Wording.undo))
                    .korbloText(14, .heavy, relativeTo: .subheadline)
                    .foregroundStyle(AppColors.butter)
                    .frame(minHeight: Metrics.touch)
                    .padding(.horizontal, Metrics.Space.two)
                    .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityLabel(offer.undoLabel)
            .accessibilityIdentifier("undo.button")
        }
        .padding(.leading, Metrics.Space.four)
        .padding(.trailing, Metrics.Space.two)
        .padding(.vertical, Metrics.Space.one)
        .background(AppColors.inverse, in: RoundedRectangle(cornerRadius: Metrics.Radius.medium, style: .continuous))
        .shadow(color: .black.opacity(0.18), radius: 10, y: 4)
        .accessibilityElement(children: .contain)
        .accessibilityIdentifier("undo.bar")
    }
}

/// „Rückgängig“ direkt an der Stelle, an der gelöscht wurde, z. B. „Preisalarm gelöscht“ auf der Produktseite.
/// Wann die Zeile verschwindet, bestimmt der Aufrufer (etwa `UndoOffer.duration`).
struct InlineUndoRow: View {
    let message: String
    let undoLabel: String
    let identifier: String
    let undo: () -> Void
    @Environment(\.appLanguage) private var language

    var body: some View {
        HStack(spacing: Metrics.Space.two) {
            Text(message)
                .korbloText(14, .bold, relativeTo: .subheadline)
                .foregroundStyle(AppColors.ink)
                .frame(maxWidth: .infinity, alignment: .leading)
            Button(action: undo) {
                Text(LocalizedStringKey(Wording.undo))
                    .korbloText(14, .heavy, relativeTo: .subheadline)
                    .foregroundStyle(AppColors.accent)
                    .frame(minHeight: Metrics.touch)
                    .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityLabel(undoLabel)
            .accessibilityIdentifier(identifier)
        }
        .padding(.horizontal, Metrics.Space.three)
        .background(AppColors.soft, in: RoundedRectangle(cornerRadius: Metrics.Radius.medium, style: .continuous))
        .accessibilityElement(children: .contain)
        .onAppear {
            UIAccessibility.post(notification: .announcement, argument: "\(message). \(language.text(Wording.undoHint))")
        }
    }
}

private struct UndoBarModifier: ViewModifier {
    @Binding var offer: UndoOffer?
    /// Zuletzt zurückgenommenes Angebot; dessen `expire` darf nicht mehr laufen.
    @State private var undoneID: UUID?
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    func body(content: Content) -> some View {
        content
            .overlay(alignment: .bottom) {
                if let current = offer {
                    UndoBar(offer: current) {
                        undoneID = current.id
                        offer = nil
                        current.undo()
                    }
                    .padding(.horizontal, Metrics.page)
                    .padding(.bottom, Metrics.Space.three)
                    .transition(reduceMotion ? .opacity : .move(edge: .bottom).combined(with: .opacity))
                }
            }
            .animation(.easeOut(duration: 0.2), value: offer?.id)
            .task(id: offer?.id) { await expireLater() }
    }

    private func expireLater() async {
        guard let current = offer else { return }
        UIAccessibility.post(notification: .announcement, argument: "\(current.message). \(Wording.undoHint)")
        try? await Task.sleep(for: UndoOffer.duration)
        guard undoneID != current.id else { return }
        // Zeit um, Ansicht weg (Task abgebrochen) oder ein neues Angebot ersetzt dieses: Die Aktion gilt jetzt.
        if offer?.id == current.id { offer = nil }
        current.expire?()
    }
}

extension View {
    /// Zeigt `offer` als „Rückgängig“-Leiste unten über dem Inhalt; nach etwa 5 Sekunden verschwindet sie.
    func undoBar(_ offer: Binding<UndoOffer?>) -> some View {
        modifier(UndoBarModifier(offer: offer))
    }
}
