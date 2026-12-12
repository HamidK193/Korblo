import SwiftUI
import UIKit

/// Start-Animation wie in der Android-App (mobile/src/components/brand-intro.tsx): „k“ und Ring stehen wie im
/// App-Symbol nebeneinander, der Ring rollt nach rechts, dazwischen springen „o r b l“ auf, darunter erscheint
/// der Claim und der Ring pulsiert einmal. Antippen überspringt. Bei „Bewegung reduzieren“ steht die Wortmarke
/// sofort und blendet nur kurz ein.
struct BrandIntro: View {
    /// Nichts mehr abzuwarten (Preise geladen oder Einführung steht bereit); vorher blendet die Animation
    /// nicht von selbst aus.
    let ready: Bool
    /// Nur für Bilder der Animation (`--hold-intro`): bleibt stehen, bis man sie antippt.
    var hold = false
    let onDone: () -> Void

    static let claim = "Voller Korb, kleiner Preis."
    private static let loadingHint = "Preise werden geladen …"

    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    /// Der Ring ist nach rechts gerollt, die Gruppe auf volle Größe gewachsen.
    @State private var rolled = false
    /// „o r b l“ sind aufgesprungen.
    @State private var lettersIn = false
    @State private var claimIn = false
    @State private var pulsing = false
    /// Nur bei „Bewegung reduzieren“: kurzes Einblenden der fertigen Wortmarke.
    @State private var appeared = false
    @State private var minElapsed = false
    @State private var skipped = false
    @State private var finishing = false
    @State private var faded = false
    @State private var hintIn = false
    @State private var hintDim = false

    /// Ausblenden, sobald die Mindestdauer um und nichts mehr abzuwarten ist, oder sofort nach Antippen.
    private var shouldFinish: Bool { skipped || (ready && minElapsed && !hold) }

    var body: some View {
        GeometryReader { proxy in
            VStack(spacing: 22) {
                BrandIntroWordmark(width: min(proxy.size.width * 0.64, 280), rolled: rolled || reduceMotion,
                                   lettersIn: lettersIn || reduceMotion, pulsing: pulsing)
                claimText
            }
            .opacity(reduceMotion && !appeared ? 0 : 1)
            .animation(.easeOut(duration: 0.25), value: appeared)
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .overlay(alignment: .bottom) { hintText.padding(.bottom, 64) }
        }
        .background(AppColors.paper)
        .ignoresSafeArea()
        .opacity(faded ? 0 : 1)
        .scaleEffect(faded && !reduceMotion ? 1.06 : 1)
        .animation(.easeIn(duration: BrandIntroTiming.fadeOutSeconds), value: faded)
        .contentShape(Rectangle())
        .onTapGesture { skipped = true }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("Korblo. \(Self.claim)")
        .accessibilityHint("Tippen überspringt die Start-Animation")
        .accessibilityAction(.default) { skipped = true }
        .accessibilityIdentifier("intro.view")
        .task { await play() }
        .task(id: ready) { await showHintWhenSlow() }
        .onChange(of: shouldFinish, initial: true) {
            if shouldFinish { finishing = true }
        }
        .task(id: finishing) { await fadeOut() }
    }

    private var claimText: some View {
        Text(Self.claim)
            .tracking(0.2)
            .korbloText(17, .semibold)
            .foregroundStyle(AppColors.inkSecondary)
            .multilineTextAlignment(.center)
            .padding(.horizontal, Metrics.page)
            .opacity(claimIn || reduceMotion ? 1 : 0)
            .offset(y: claimIn || reduceMotion ? 0 : 8)
            .animation(.easeOut(duration: 0.38), value: claimIn)
    }

    /// Dauert das erste Laden länger, erscheint ein Hinweis statt eines stehenden Bilds.
    private var hintText: some View {
        Text(Self.loadingHint)
            .korbloText(14, relativeTo: .subheadline)
            .foregroundStyle(AppColors.inkSecondary)
            .opacity(hintIn ? (hintDim ? 0.45 : 1) : 0)
            .animation(.easeInOut(duration: 0.7), value: hintIn)
            .animation(.easeInOut(duration: 0.7).repeatForever(autoreverses: true), value: hintDim)
    }

    /// Abfolge wie in der Vorlage: Rollen ab 260 ms, Buchstaben ab 340 ms, Claim und Puls nach 1000 ms,
    /// Mindestdauer 1800 ms. Die Verzögerungen stecken in den Animationen der einzelnen Teile.
    private func play() async {
        if reduceMotion {
            appeared = true
            guard await pause(BrandIntroTiming.reducedDuration) else { return }
            minElapsed = true
            return
        }
        rolled = true
        lettersIn = true
        guard await pause(BrandIntroTiming.claimAt) else { return }
        claimIn = true
        pulsing = true
        guard await pause(BrandIntroTiming.pulseUp) else { return }
        pulsing = false
        guard await pause(BrandIntroTiming.minDuration - BrandIntroTiming.claimAt - BrandIntroTiming.pulseUp) else { return }
        minElapsed = true
    }

    private func showHintWhenSlow() async {
        guard !ready, await pause(BrandIntroTiming.slowHint) else { return }
        hintIn = true
        UIAccessibility.post(notification: .announcement, argument: Self.loadingHint)
        guard !reduceMotion, await pause(700) else { return }
        hintDim = true
    }

    private func fadeOut() async {
        guard finishing else { return }
        faded = true
        // Auch wenn die Ansicht inzwischen verschwindet: Der Aufrufer soll das Ende immer erfahren.
        _ = await pause(BrandIntroTiming.fadeOut)
        onDone()
    }

    /// Wartet die Zeit in Millisekunden ab; false, wenn die Aufgabe inzwischen abgebrochen wurde.
    private func pause(_ milliseconds: Int) async -> Bool {
        try? await Task.sleep(for: .milliseconds(milliseconds))
        return !Task.isCancelled
    }
}

/// Zeiten der Start-Animation in Millisekunden bzw. Sekunden, dieselben Werte wie in brand-intro.tsx.
private enum BrandIntroTiming {
    static let minDuration = 1800
    static let reducedDuration = 700
    static let fadeOut = 380
    static let fadeOutSeconds = 0.38
    static let slowHint = 2600
    static let claimAt = 1000
    static let pulseUp = 140
    static let lettersDelay = 0.34
    static let lettersStagger = 0.095

    /// Ring rollt und Gruppe wächst: 760 ms nach 260 ms, ease-out cubic.
    static var roll: Animation { .timingCurve(0.215, 0.61, 0.355, 1, duration: 0.76).delay(0.26) }
    /// Feder der Buchstaben (React Native friction 5, tension 90 = Steifigkeit 411, Dämpfung 16).
    static var letterSpring: Animation { .interpolatingSpring(mass: 1, stiffness: 411, damping: 16, initialVelocity: 0) }
    /// Puls des Rings: 140 ms auf 1,16, dann federnd zurück (friction 4, tension 120 = 520 und 13).
    static var pulseRise: Animation { .easeOut(duration: 0.14) }
    static var pulseBack: Animation { .interpolatingSpring(mass: 1, stiffness: 520, damping: 13, initialVelocity: 0) }
}

/// Startlage wie im App-Symbol: Ring direkt rechts neben dem „k“, beides zusammen mittig (Werte im viewBox).
private enum BrandIntroGeometry {
    /// Äußerer Radius des Rings: Mitte des Strichs plus halbe Strichbreite.
    static var ringOuter: CGFloat { WordmarkPaths.ringRadius + WordmarkPaths.ringStroke / 2 }

    /// Mitte des Rings am Anfang.
    static var startRingX: CGFloat {
        let first = WordmarkPaths.letters.first
        return (first?.x ?? 0) + (first?.width ?? 0) + 1 + ringOuter
    }

    /// Verschiebung des Rings vom Anfang bis an seinen Platz am Wortende (negativ: Start weiter links).
    static var ringShift: CGFloat { startRingX - WordmarkPaths.ringCenter.x }

    /// Verschiebung der ganzen Gruppe, damit „k“ und Ring am Anfang mittig stehen.
    static var groupShift: CGFloat {
        let left = WordmarkPaths.letters.first?.x ?? 0
        return WordmarkPaths.viewBox.midX - (left + startRingX + ringOuter) / 2
    }
}

/// Die Wortmarke der Start-Animation: Alle Teile liegen im selben Rechteck übereinander und werden einzeln bewegt.
private struct BrandIntroWordmark: View {
    let width: CGFloat
    let rolled: Bool
    let lettersIn: Bool
    let pulsing: Bool

    private var scale: CGFloat { width / WordmarkPaths.viewBox.width }
    private var height: CGFloat { WordmarkPaths.viewBox.height * scale }

    var body: some View {
        ZStack {
            ForEach(Array(WordmarkPaths.letters.enumerated()), id: \.element.id) { index, letter in
                letterView(letter, index: index)
            }
            ring
        }
        .frame(width: width, height: height)
        .scaleEffect(rolled ? 1 : 0.72)
        .offset(x: rolled ? 0 : BrandIntroGeometry.groupShift * scale)
        // Gilt auch für das Rollen des Rings darin; die Buchstaben haben ihre eigene Feder.
        .animation(BrandIntroTiming.roll, value: rolled)
        .accessibilityHidden(true)
    }

    @ViewBuilder
    private func letterView(_ letter: WordmarkPaths.Letter, index: Int) -> some View {
        if index == 0 {
            // Das „k“ steht von Anfang an.
            WordmarkPaths.LetterShape(letter: letter).fill(AppColors.ink)
        } else {
            let delay = BrandIntroTiming.lettersDelay + BrandIntroTiming.lettersStagger * Double(index - 1)
            WordmarkPaths.LetterShape(letter: letter)
                .fill(AppColors.ink)
                .opacity(lettersIn ? 1 : 0)
                // Sichtbar schon kurz nach dem Absprung, wie in der Vorlage (voll bei 60 % des Wegs).
                .animation(.linear(duration: 0.07).delay(delay), value: lettersIn)
                .scaleEffect(lettersIn ? 1 : 0.5, anchor: WordmarkPaths.anchor(of: letter))
                .offset(y: lettersIn ? 0 : height * 0.35)
                .animation(BrandIntroTiming.letterSpring.delay(delay), value: lettersIn)
        }
    }

    private var ring: some View {
        WordmarkPaths.RingShape()
            .fill(AppColors.ring)
            .scaleEffect(pulsing ? 1.16 : 1, anchor: WordmarkPaths.ringAnchor)
            .animation(pulsing ? BrandIntroTiming.pulseRise : BrandIntroTiming.pulseBack, value: pulsing)
            .offset(x: rolled ? 0 : BrandIntroGeometry.ringShift * scale)
    }
}
