import SwiftUI

// Gemeinsame Bausteine des Profils und seiner Unterseiten (Plus, Anmeldung, Datenquellen, Hilfe, Rechtliches,
// Mitteilungen). Gegenstücke zu `Page`, `Row` und den Hinweis-Karten in mobile/src/components/settings.tsx.

/// Scrollbare Seite: Seitenfarbe, Seitenrand 20, Abstand 24 zwischen den Gruppen.
struct ProfilePage<Content: View>: View {
    private let spacing: CGFloat
    private let content: Content

    init(spacing: CGFloat = Metrics.Space.five, @ViewBuilder content: () -> Content) {
        self.spacing = spacing
        self.content = content()
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: spacing) { content }
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(Metrics.page)
        }
        // Ein Knopf-Stil der aufrufenden Zeile (z. B. `.profileRow`) soll nicht auf die Knöpfe dieser Seite wirken.
        .buttonStyle(.automatic)
        .korbloScreen()
    }
}

/// Druckzustand einer Zeile in einer `KorbloGroup`: Kachelfarbe wie in der Android-App.
/// Aufruf: `NavigationLink { … } label: { KorbloRow(…) }.buttonStyle(.profileRow)`.
struct ProfileRowButtonStyle: ButtonStyle {
    @Environment(\.isEnabled) private var isEnabled

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .background(configuration.isPressed ? AppColors.tile : Color.clear)
            .opacity(isEnabled ? 1 : 0.5)
    }
}

extension ButtonStyle where Self == ProfileRowButtonStyle {
    static var profileRow: ProfileRowButtonStyle { ProfileRowButtonStyle() }
}

/// Trennlinie zwischen eigenen Zeilen einer `KorbloGroup`, eingerückt wie bei `KorbloRow`.
struct ProfileDivider: View {
    var leading: CGFloat = Metrics.Inset.card

    var body: some View {
        Rectangle()
            .fill(AppColors.border)
            .frame(height: 1)
            .padding(.leading, leading)
            .accessibilityHidden(true)
    }
}

/// Zeile, die eine Adresse im Browser oder im Mail-Programm öffnet (Pfeil nach außen statt nach rechts).
struct ProfileLinkRow: View {
    private let title: String
    private let subtitle: String?
    private let systemImage: String?
    private let tint: Color
    private let destination: URL?
    private let divider: Bool

    init(_ title: String, subtitle: String? = nil, systemImage: String? = nil, tint: Color = AppColors.accent,
         destination: URL?, divider: Bool = true) {
        self.title = title
        self.subtitle = subtitle
        self.systemImage = systemImage
        self.tint = tint
        self.destination = destination
        self.divider = divider
    }

    /// Adresse als Text; eine unlesbare Adresse zeigt die Zeile nicht.
    init(_ title: String, subtitle: String? = nil, systemImage: String? = nil, tint: Color = AppColors.accent,
         address: String, divider: Bool = true) {
        self.init(title, subtitle: subtitle, systemImage: systemImage, tint: tint,
                  destination: URL(string: address), divider: divider)
    }

    var body: some View {
        if let destination {
            Link(destination: destination) {
                KorbloRow(title, subtitle: subtitle, systemImage: systemImage, tint: tint, divider: divider) {
                    Image(systemName: "arrow.up.right")
                        .font(.system(size: 13, weight: .semibold))
                        .foregroundStyle(AppColors.chevron)
                        .accessibilityHidden(true)
                }
            }
            .buttonStyle(.profileRow)
        }
    }
}

/// Absatz in einer `KorbloGroup` (Hinweise und Pflichttexte).
struct ProfileParagraph: View {
    private let text: String
    private let secondary: Bool
    private let divider: Bool

    init(_ text: String, secondary: Bool = false, divider: Bool = true) {
        self.text = text
        self.secondary = secondary
        self.divider = divider
    }

    var body: some View {
        Text(text)
            .korbloText(secondary ? 13 : 14, relativeTo: .subheadline)
            .lineSpacing(2)
            .foregroundStyle(secondary ? AppColors.inkSecondary : AppColors.ink)
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.horizontal, Metrics.Inset.card)
            .padding(.vertical, Metrics.Inset.compact)
            .overlay(alignment: .bottom) {
                if divider { ProfileDivider() }
            }
    }
}

/// Hinweis-Karte: Minze für Zusagen („nicht käuflich“, „gerade frei“), sonst ruhige Kachelfarbe.
struct ProfileNote: View {
    enum Tone: Sendable { case green, plain }

    private let text: String
    private let title: String?
    private let systemImage: String?
    private let tone: Tone

    init(_ text: String, title: String? = nil, systemImage: String? = nil, tone: Tone = .plain) {
        self.text = text
        self.title = title
        self.systemImage = systemImage
        self.tone = tone
    }

    var body: some View {
        VStack(alignment: .leading, spacing: Metrics.Space.one) {
            if let title {
                HStack(alignment: .firstTextBaseline, spacing: Metrics.Space.two) {
                    if let systemImage {
                        Image(systemName: systemImage)
                            .font(.system(size: 15, weight: .semibold))
                            .accessibilityHidden(true)
                    }
                    Text(title)
                        .korbloText(15, .heavy, relativeTo: .subheadline)
                }
                .foregroundStyle(titleColor)
            }
            Text(text)
                .korbloText(13, relativeTo: .footnote)
                .lineSpacing(2)
                .foregroundStyle(textColor)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(Metrics.Inset.card)
        .background(background, in: RoundedRectangle(cornerRadius: Metrics.Radius.large, style: .continuous))
        .accessibilityElement(children: .combine)
    }

    private var background: Color { tone == .green ? AppColors.savingsSoft : AppColors.tile }
    private var titleColor: Color { tone == .green ? AppColors.savings : AppColors.ink }
    private var textColor: Color { tone == .green ? AppColors.savings : AppColors.inkSecondary }
}

extension View {
    /// Eingabefeld wie `inputStyle` der Android-App: Kartenfarbe, Rand, Radius 14, Schrift 17.
    func profileInput() -> some View {
        korbloText(17, relativeTo: .body)
            .foregroundStyle(AppColors.ink)
            .padding(.horizontal, Metrics.Inset.row)
            .padding(.vertical, Metrics.Inset.compact)
            .frame(minHeight: 48)
            .background(AppColors.card, in: RoundedRectangle(cornerRadius: Metrics.Radius.medium, style: .continuous))
            .overlay {
                RoundedRectangle(cornerRadius: Metrics.Radius.medium, style: .continuous)
                    .strokeBorder(AppColors.border, lineWidth: 1)
                    .allowsHitTesting(false)
            }
    }
}

/// Angaben zur App für Fußzeilen.
enum ProfileAppInfo {
    /// „1.0.1“ aus dem Bundle; leer, wenn die Angabe fehlt (Vorschau, Tests).
    static var version: String { bundleText("CFBundleShortVersionString") }

    /// Build-Nummer „1“: zählt über alle Versionen fortlaufend hoch (Betreiberentscheidung 13.12.2026).
    static var build: String { bundleText("CFBundleVersion") }

    /// „Korblo · Version 1.0.1 (1)“: Version und Build in derselben Schreibweise wie in TestFlight.
    static var versionLine: String { line(version: version, build: build) }

    static func line(version: String, build: String) -> String {
        guard !version.isEmpty else { return "Korblo" }
        return build.isEmpty ? "Korblo · Version \(version)" : "Korblo · Version \(version) (\(build))"
    }

    private static func bundleText(_ key: String) -> String {
        Bundle.main.object(forInfoDictionaryKey: key) as? String ?? ""
    }
}
