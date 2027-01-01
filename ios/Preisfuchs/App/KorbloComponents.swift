import PreisfuchsDomain
import SwiftUI
import UIKit

// Gemeinsame Bausteine des Konzepts „Markt“, Gegenstücke zu mobile/src/components/ui.tsx und
// settings.tsx der Android-App. Jeder Screen nutzt diese Bausteine statt eigener Varianten.

// MARK: - Überschriften

/// Abschnittsüberschrift in Fredoka 21, optional mit kleiner Zeile darunter und unterstrichener Aktion rechts.
struct SectionHeader: View {
    let title: String
    var meta: String? = nil
    var action: String? = nil
    /// Was die Aktion für VoiceOver heißt, z. B. „Alle Angebote zeigen“ statt nur „Alle“.
    var actionLabel: String? = nil
    var onAction: (() -> Void)? = nil
    @Environment(\.dynamicTypeSize) private var dynamicTypeSize

    var body: some View {
        let stacked = dynamicTypeSize.prefersStackedLayout
        let layout = stacked
            ? AnyLayout(VStackLayout(alignment: .leading, spacing: Metrics.Space.one))
            : AnyLayout(HStackLayout(alignment: .center, spacing: Metrics.Space.two))
        layout {
            VStack(alignment: .leading, spacing: 0) {
                Text(LocalizedStringKey(title))
                    .korbloText(.sectionTitle)
                    .foregroundStyle(AppColors.ink)
                    .accessibilityAddTraits(.isHeader)
                if let meta {
                    Text(meta)
                        .korbloText(.body)
                        .foregroundStyle(AppColors.inkSecondary)
                }
            }
            if !stacked { Spacer(minLength: Metrics.Space.two) }
            if let action, let onAction {
                Button(action: onAction) {
                    Text(LocalizedStringKey(action))
                        .underline()
                        .korbloText(.label)
                        .foregroundStyle(AppColors.ink)
                        .frame(minWidth: Metrics.touch, minHeight: Metrics.touch, alignment: stacked ? .leading : .trailing)
                        .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityLabel(Text(LocalizedStringKey(actionLabel ?? action)))
            }
        }
    }
}

/// Seitentitel eines Tabs in Fredoka (28 pt) oben im Inhalt, wie die Überschriften der Android-App.
/// Die System-Navigationsleiste ist auf diesen Seiten ausgeblendet (`.toolbar(.hidden, for: .navigationBar)`).
struct ScreenTitle: View {
    private let title: String

    init(_ title: String) { self.title = title }

    var body: some View {
        Text(LocalizedStringKey(title))
            .korbloText(.pageTitle)
            .foregroundStyle(AppColors.ink)
            .frame(maxWidth: .infinity, alignment: .leading)
            .accessibilityAddTraits(.isHeader)
    }
}

/// Kleine Zwischenüberschrift in Versalien, z. B. „PREISE BEI …“.
struct Kicker: View {
    private let text: String

    init(_ text: String) { self.text = text }

    @Environment(\.appLanguage) private var language

    var body: some View {
        Text(language.text(text).uppercased(with: language.locale))
            .tracking(1)
            .korbloText(12, .heavy, relativeTo: .caption)
            .foregroundStyle(AppColors.inkSecondary)
            .accessibilityAddTraits(.isHeader)
    }
}

// MARK: - Pillen und Marken

/// Kleine Pille mit Text: Minze für Ersparnis, Tomate für Aktionen, Grau neutral, Rot für Warnung,
/// Butter für Rabatt („-20 %“).
struct KorbloPill: View {
    enum Tone: Sendable { case green, action, gray, red, butter }

    private let label: String
    private let tone: Tone

    init(_ label: String, tone: Tone = .gray) {
        self.label = label
        self.tone = tone
    }

    var body: some View {
        Text(label)
            .korbloText(11, .bold, relativeTo: .caption2)
            .foregroundStyle(foreground)
            .lineLimit(1)
            .padding(.horizontal, Metrics.Inset.pillH)
            .padding(.vertical, Metrics.Inset.pillV)
            .background(background, in: Capsule())
    }

    private var background: Color {
        switch tone {
        case .green: AppColors.savingsSoft
        case .action: AppColors.action
        case .gray: AppColors.tile
        case .red: AppColors.dangerSoft
        case .butter: AppColors.butter
        }
    }

    private var foreground: Color {
        switch tone {
        case .green: AppColors.savings
        case .action: Color.white
        case .gray: AppColors.inkSecondary
        case .red: AppColors.danger
        case .butter: AppColors.accent
        }
    }
}

/// Kleine graue Markierung, z. B. „Demo“.
struct MetaTag: View {
    private let label: String

    init(_ label: String) { self.label = label }

    var body: some View {
        Text(label)
            .korbloText(10, .bold, relativeTo: .caption2)
            .foregroundStyle(AppColors.inkSecondary)
            .lineLimit(1)
            .fixedSize()
            .padding(.horizontal, 6)
            .padding(.vertical, 1)
            .background(AppColors.tile, in: Capsule())
    }
}

/// Runder Abhaken-Kreis der Liste (24 pt); die Tippfläche liefert der umgebende Knopf.
struct CheckCircle: View {
    let checked: Bool

    var body: some View {
        ZStack {
            if checked {
                Circle().fill(AppColors.savingsFill)
                Image(systemName: "checkmark")
                    .font(.system(size: 12, weight: .bold))
                    .foregroundStyle(Color.white)
            } else {
                Circle().strokeBorder(AppColors.checkRing, lineWidth: 2)
            }
        }
        .frame(width: 24, height: 24)
        .accessibilityHidden(true)
    }
}

/// Rundes Symbol auf hellem Butter, z. B. über leeren Zuständen (64 pt) oder in Hinweisen.
struct IconBadge: View {
    let systemImage: String
    var size: CGFloat = 64

    var body: some View {
        Image(systemName: systemImage)
            .font(.system(size: size * 0.42, weight: .medium))
            .foregroundStyle(AppColors.accent)
            .frame(width: size, height: size)
            .background(AppColors.soft, in: Circle())
            .accessibilityHidden(true)
    }
}

/// Symbol einer Einstellungszeile: in seiner Farbe auf 10 % derselben Farbe (36 pt, Radius 14).
struct TintedIcon: View {
    let systemImage: String
    var tint: Color = AppColors.accent
    var size: CGFloat = 36

    var body: some View {
        Image(systemName: systemImage)
            .font(.system(size: size * 0.48, weight: .medium))
            .foregroundStyle(tint)
            .frame(width: size, height: size)
            .background(tint.opacity(0.1), in: RoundedRectangle(cornerRadius: Metrics.Radius.medium, style: .continuous))
            .accessibilityHidden(true)
    }
}

// MARK: - Markt-Logo

/// Logo einer Kette im gleichen Quadrat (22 pt klein, 44 pt groß), damit breite Logos nicht
/// hervorstechen. Das Logo kommt nur aus der Datenbank (`ChainLogoCatalog`); ohne Logo oder ohne Netz
/// steht das Kürzel in Kettenfarbe (`ChainBadge`, wie in der Android-App), bei anderen Händlern der
/// Anfangsbuchstabe. Rein optisch: Den Namen nennt der Text daneben; allein stehend
/// `.accessibilityLabel(...)` setzen.
struct StoreBadge: View {
    /// Händlername einer Beobachtung (`PriceObservation.marketName`) oder Ketten-Kennung (`lidl`).
    let retailer: String
    var size: CGFloat = 22

    /// Kennung der Kette, zu der der Händler gehört.
    static func chainID(for retailer: String) -> String? {
        (Chains.chain(id: retailer) ?? Chains.chain(forRetailer: retailer))?.id
    }

    var body: some View {
        let chainID = Self.chainID(for: retailer)
        let badge = chainID.flatMap(ChainBadge.badge(forChain:))
        let shape = RoundedRectangle(cornerRadius: size / 5, style: .continuous)
        Group {
            if let chainID, let logo = ChainLogoCatalog.shared.image(forChain: chainID) {
                logo.resizable().scaledToFit()
            } else if let badge {
                // Feste Schriftgröße, weil die Kachel fest ist; ab 44 pt der längere Name.
                Text(size >= 40 ? badge.label : badge.short)
                    .font(.system(size: size >= 40 ? 11 : max(9, size * 0.41), weight: .heavy))
                    .lineLimit(1)
                    .minimumScaleFactor(0.6)
                    .foregroundStyle(Self.color(badge.foreground))
                    .padding(.horizontal, size >= 40 ? 3 : 1)
                    .frame(width: size, height: size)
                    .background(Self.color(badge.background))
                    // Weiße Kacheln (ALDI Nord, Kaufland) brauchen einen feinen Rand auf weißen Karten.
                    .overlay {
                        if badge.background == 0xFFFFFF { shape.strokeBorder(AppColors.border, lineWidth: 1) }
                    }
            } else {
                Text(String(retailer.trimmingCharacters(in: .whitespaces).prefix(1)).uppercased())
                    .font(.system(size: size * 0.5, weight: .heavy))
                    .foregroundStyle(AppColors.inkSecondary)
                    .frame(width: size, height: size)
                    .background(AppColors.tile)
            }
        }
        .frame(width: size, height: size)
        .clipShape(shape)
        .accessibilityHidden(true)
        .task { await ChainLogoCatalog.shared.load() }
    }

    private static func color(_ hex: UInt32) -> Color {
        Color(red: Double((hex >> 16) & 0xFF) / 255, green: Double((hex >> 8) & 0xFF) / 255,
              blue: Double(hex & 0xFF) / 255)
    }
}

// MARK: - Knöpfe

/// Runder Knopf mit Symbol auf Kartenfarbe (Zurück, Merken, Teilen), 44 pt.
struct RoundIconButton: View {
    let systemImage: String
    let label: String
    var tint: Color = AppColors.ink
    var background: Color = AppColors.card
    var selected: Bool? = nil
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            Image(systemName: systemImage)
                .font(.system(size: 18, weight: .semibold))
                .foregroundStyle(tint)
                .frame(width: Metrics.touch, height: Metrics.touch)
                .background(background, in: Circle())
                .contentShape(Circle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(label)
        .accessibilityAddTraits(selected == true ? .isSelected : [])
    }
}

/// Hauptaktion: Tomate mit weißer Schrift, Pille, volle Breite. Deaktiviert ruhig und lesbar.
struct KorbloPrimaryButtonStyle: ButtonStyle {
    var fullWidth = true
    @Environment(\.isEnabled) private var isEnabled

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .korbloText(15, .bold, relativeTo: .subheadline)
            .multilineTextAlignment(.center)
            .foregroundStyle(isEnabled ? Color.white : AppColors.inkSecondary)
            .padding(.horizontal, Metrics.Inset.buttonH)
            .padding(.vertical, Metrics.Inset.buttonV - 1)
            .frame(maxWidth: fullWidth ? .infinity : nil, minHeight: Metrics.touch)
            .background(isEnabled ? AppColors.action : AppColors.tile, in: Capsule())
            .overlay {
                if !isEnabled { Capsule().strokeBorder(AppColors.border, lineWidth: 1) }
            }
            .opacity(configuration.isPressed ? 0.8 : 1)
            .contentShape(Capsule())
    }
}

/// Nebenaktion: Karte mit Rand, Pille.
struct KorbloSecondaryButtonStyle: ButtonStyle {
    var fullWidth = true

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .korbloText(14, .bold, relativeTo: .subheadline)
            .multilineTextAlignment(.center)
            .foregroundStyle(AppColors.ink)
            .padding(.horizontal, Metrics.Inset.chipH)
            .padding(.vertical, Metrics.Inset.compact)
            .frame(maxWidth: fullWidth ? .infinity : nil, minHeight: Metrics.touch)
            .background(configuration.isPressed ? AppColors.tile : AppColors.card, in: Capsule())
            .overlay { Capsule().strokeBorder(AppColors.border, lineWidth: 1) }
            .contentShape(Capsule())
    }
}

extension ButtonStyle where Self == KorbloPrimaryButtonStyle {
    /// `Button("Weiter") { … }.buttonStyle(.korbloPrimary)`
    static var korbloPrimary: KorbloPrimaryButtonStyle { KorbloPrimaryButtonStyle() }
    /// Hauptaktion in der Breite ihres Textes.
    static var korbloPrimaryCompact: KorbloPrimaryButtonStyle { KorbloPrimaryButtonStyle(fullWidth: false) }
}

extension ButtonStyle where Self == KorbloSecondaryButtonStyle {
    static var korbloSecondary: KorbloSecondaryButtonStyle { KorbloSecondaryButtonStyle() }
    static var korbloSecondaryCompact: KorbloSecondaryButtonStyle { KorbloSecondaryButtonStyle(fullWidth: false) }
}

/// Auswahl-Chip: gewählt dunkel mit heller Schrift, sonst Karte mit Rand (Filter, Märkte, Vorschläge).
struct KorbloChip: View {
    let label: String
    var systemImage: String? = nil
    var count: Int? = nil
    var selected = false
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            HStack(spacing: 6) {
                if let systemImage {
                    Image(systemName: systemImage).font(.system(size: 12, weight: .semibold))
                }
                Text(label).korbloText(13, .bold, relativeTo: .footnote).lineLimit(1)
                if let count {
                    Text("\(count)")
                        .korbloText(12, relativeTo: .caption)
                        .foregroundStyle(selected ? AppColors.onInverse : AppColors.inkSecondary)
                }
            }
            .foregroundStyle(selected ? AppColors.onInverse : AppColors.ink)
            .padding(.horizontal, Metrics.Inset.chipH)
            .frame(minHeight: 40)
            .background(selected ? AppColors.inverse : AppColors.card, in: Capsule())
            .overlay { Capsule().strokeBorder(selected ? AppColors.inverse : AppColors.border, lineWidth: 1) }
            .frame(minHeight: Metrics.touch)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(selected ? .isSelected : [])
    }
}

/// Zwei oder mehr gleichwertige Ansichten: Butter-Schiene, gewählte Option auf Kartenfarbe. `compact` macht den
/// Umschalter kleiner und leiser (Korb nach UX v3): kleinere Schrift, nur so breit wie nötig, Tippfläche 44 pt.
struct KorbloSegmented<Value: Hashable>: View {
    /// Name der Auswahl für VoiceOver, z. B. „Ansicht“.
    let label: String
    let options: [Value]
    @Binding var selection: Value
    var compact = false
    let title: (Value) -> String

    var body: some View {
        HStack(spacing: 0) {
            ForEach(options, id: \.self) { option in
                let selected = option == selection
                Button {
                    withAnimation(.snappy(duration: 0.2)) { selection = option }
                } label: {
                    Text(LocalizedStringKey(title(option)))
                        .korbloText(compact ? 13 : 14, selected ? .heavy : .bold, relativeTo: .subheadline)
                        .lineLimit(1)
                        .minimumScaleFactor(0.75)
                        .foregroundStyle(selected ? AppColors.ink : AppColors.inkSecondary)
                        .padding(.horizontal, compact ? Metrics.Space.three : Metrics.Space.two)
                        .frame(maxWidth: compact ? nil : .infinity,
                               minHeight: compact ? Metrics.touch - 2 * Metrics.Inset.segment : Metrics.touch)
                        .background {
                            if selected {
                                Capsule().fill(AppColors.card).shadow(color: Color.black.opacity(0.12), radius: 1.5, y: 1)
                            }
                        }
                        .contentShape(Capsule())
                }
                .buttonStyle(.plain)
                .accessibilityAddTraits(selected ? .isSelected : [])
            }
        }
        .padding(Metrics.Inset.segment)
        .background(AppColors.soft, in: Capsule())
        .accessibilityElement(children: .contain)
        .accessibilityLabel(Text(LocalizedStringKey(label)))
    }
}

// MARK: - Karten und Zeilen

extension View {
    /// Karte auf dem Seitengrund (docs/UX_V3_EINFACH.md, Grundregel 3): Kartenfarbe, feiner Rand und ein leichter
    /// Schatten, damit sich Karte und Seite deutlich voneinander abheben. Für alle Karten auf Start, im Korb und in
    /// der Suche; Reihen zum Wischen schneiden den Schatten nicht ab (`scrollClipDisabled`).
    func korbloSurface(radius: CGFloat = Metrics.Radius.card, fill: Color = AppColors.card) -> some View {
        background {
            RoundedRectangle(cornerRadius: radius, style: .continuous)
                .fill(fill)
                .shadow(color: Color.black.opacity(0.07), radius: 5, x: 0, y: 2)
        }
        .overlay {
            RoundedRectangle(cornerRadius: radius, style: .continuous)
                .strokeBorder(AppColors.border, lineWidth: 1)
                .allowsHitTesting(false)
        }
    }

    /// Weiße Karte mit Rand (Radius 20, Innenabstand 16) wie `Card` in der Android-App.
    func korbloCard(padding: CGFloat = Metrics.Inset.card, radius: CGFloat = Metrics.Radius.large,
                    border: Bool = true) -> some View {
        self.padding(padding)
            .background(AppColors.card, in: RoundedRectangle(cornerRadius: radius, style: .continuous))
            .overlay {
                if border {
                    RoundedRectangle(cornerRadius: radius, style: .continuous)
                        .strokeBorder(AppColors.border, lineWidth: 1)
                        .allowsHitTesting(false)
                }
            }
    }
}

/// Gruppe wie in den iOS-Einstellungen: kleine Überschrift, Karte mit Rand, optionaler Fußtext.
/// Inhalt sind `KorbloRow`-Zeilen (die letzte mit `divider: false`).
struct KorbloGroup<Content: View>: View {
    private let title: String?
    private let footer: String?
    private let content: Content

    init(_ title: String? = nil, footer: String? = nil, @ViewBuilder content: () -> Content) {
        self.title = title
        self.footer = footer
        self.content = content()
    }

    @Environment(\.appLanguage) private var language

    var body: some View {
        VStack(alignment: .leading, spacing: Metrics.Space.two) {
            if let title {
                Text(language.text(title).uppercased(with: language.locale))
                    .tracking(0.4)
                    .korbloText(13, .bold, relativeTo: .footnote)
                    .foregroundStyle(AppColors.inkSecondary)
                    .padding(.horizontal, Metrics.Space.one)
                    .accessibilityAddTraits(.isHeader)
            }
            VStack(spacing: 0) { content }
                .background(AppColors.card)
                .clipShape(RoundedRectangle(cornerRadius: Metrics.Radius.large, style: .continuous))
                .overlay {
                    RoundedRectangle(cornerRadius: Metrics.Radius.large, style: .continuous)
                        .strokeBorder(AppColors.border, lineWidth: 1)
                        .allowsHitTesting(false)
                }
            if let footer {
                Text(LocalizedStringKey(footer))
                    .korbloText(.body)
                    .foregroundStyle(AppColors.inkSecondary)
                    .padding(.horizontal, Metrics.Space.one)
            }
        }
    }
}

/// Zeile einer `KorbloGroup`: Symbol in Farbe, Titel, Unterzeile, Wert rechts, Pfeil. Nur das Aussehen;
/// die Aktion kommt vom umgebenden `Button` oder `NavigationLink` (mit `.buttonStyle(.plain)`).
struct KorbloRow<Trailing: View>: View {
    private let title: String
    private let verbatimTitle: Bool
    private let subtitle: String?
    private let systemImage: String?
    private let tint: Color
    private let detail: String?
    private let badge: String?
    private let danger: Bool
    private let chevron: Bool
    private let divider: Bool
    private let trailing: Trailing
    @Environment(\.dynamicTypeSize) private var dynamicTypeSize

    init(_ title: String, verbatimTitle: Bool = false, subtitle: String? = nil, systemImage: String? = nil, tint: Color = AppColors.accent,
         detail: String? = nil, badge: String? = nil, danger: Bool = false, chevron: Bool = false,
         divider: Bool = true, @ViewBuilder trailing: () -> Trailing) {
        self.title = title
        self.verbatimTitle = verbatimTitle
        self.subtitle = subtitle
        self.systemImage = systemImage
        self.tint = tint
        self.detail = detail
        self.badge = badge
        self.danger = danger
        self.chevron = chevron
        self.divider = divider
        self.trailing = trailing()
    }

    var body: some View {
        HStack(spacing: Metrics.Space.three) {
            if let systemImage { TintedIcon(systemImage: systemImage, tint: tint) }
            VStack(alignment: .leading, spacing: 2) {
                (verbatimTitle ? Text(verbatim: title) : Text(LocalizedStringKey(title)))
                    .korbloText(.label)
                    .foregroundStyle(danger ? AppColors.danger : AppColors.ink)
                if let subtitle {
                    Text(LocalizedStringKey(subtitle))
                        .korbloText(.body)
                        .foregroundStyle(AppColors.inkSecondary)
                }
                if dynamicTypeSize.prefersStackedLayout, let detail {
                    Text(LocalizedStringKey(detail))
                        .korbloText(.body)
                        .foregroundStyle(AppColors.inkSecondary)
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            if !dynamicTypeSize.prefersStackedLayout, let detail {
                Text(LocalizedStringKey(detail))
                    .korbloText(.body)
                    .foregroundStyle(AppColors.inkSecondary)
                    .lineLimit(1)
            }
            if let badge {
                Text(badge)
                    .korbloText(11, .bold, relativeTo: .caption2)
                    .foregroundStyle(AppColors.accent)
                    .padding(.horizontal, Metrics.Inset.pillH)
                    .padding(.vertical, Metrics.Inset.pillV)
                    .background(AppColors.soft, in: Capsule())
            }
            trailing
            if chevron {
                Image(systemName: "chevron.right")
                    .font(.system(size: 13, weight: .semibold))
                    .foregroundStyle(AppColors.chevron)
                    .accessibilityHidden(true)
            }
        }
        .multilineTextAlignment(.leading)
        .padding(.horizontal, Metrics.Inset.card)
        .padding(.vertical, Metrics.Inset.compact)
        .frame(minHeight: 56)
        .contentShape(Rectangle())
        .overlay(alignment: .bottom) {
            if divider {
                Rectangle()
                    .fill(AppColors.border)
                    .frame(height: 1)
                    .padding(.leading, systemImage == nil ? Metrics.Inset.card : Metrics.Inset.card + 36 + Metrics.Space.three)
            }
        }
    }
}

extension KorbloRow where Trailing == EmptyView {
    init(_ title: String, verbatimTitle: Bool = false, subtitle: String? = nil, systemImage: String? = nil, tint: Color = AppColors.accent,
         detail: String? = nil, badge: String? = nil, danger: Bool = false, chevron: Bool = false,
         divider: Bool = true) {
        self.init(title, verbatimTitle: verbatimTitle, subtitle: subtitle, systemImage: systemImage, tint: tint, detail: detail, badge: badge,
                  danger: danger, chevron: chevron, divider: divider) { EmptyView() }
    }
}

/// Leerer Zustand: Symbol im Butter-Kreis, Titel, Text, darunter beliebige Knöpfe.
struct KorbloEmptyState<Actions: View>: View {
    private let title: String
    private let text: String?
    private let systemImage: String
    private let actions: Actions

    init(_ title: String, text: String? = nil, systemImage: String = "tray", @ViewBuilder actions: () -> Actions) {
        self.title = title
        self.text = text
        self.systemImage = systemImage
        self.actions = actions()
    }

    var body: some View {
        VStack(spacing: Metrics.Space.three) {
            IconBadge(systemImage: systemImage)
                .accessibilityHidden(true)
            Text(LocalizedStringKey(title))
                .korbloText(.sectionTitle)
                .foregroundStyle(AppColors.ink)
                .accessibilityAddTraits(.isHeader)
            if let text {
                Text(LocalizedStringKey(text))
                    .korbloText(.body)
                    .lineSpacing(3)
                    .foregroundStyle(AppColors.inkSecondary)
            }
            actions
        }
        .multilineTextAlignment(.center)
        .frame(maxWidth: .infinity)
        .padding(.vertical, Metrics.Inset.empty)
    }
}

extension KorbloEmptyState where Actions == EmptyView {
    init(_ title: String, text: String? = nil, systemImage: String = "tray") {
        self.init(title, text: text, systemImage: systemImage) { EmptyView() }
    }
}

#Preview("Bausteine") {
    ScrollView {
        VStack(alignment: .leading, spacing: 16) {
            SectionHeader(title: "Günstig in deiner Nähe", meta: "im Umkreis von 5 km", action: "Alle", onAction: {})
            Kicker("Preise bei")
            HStack {
                KorbloPill("-20 %", tone: .butter)
                KorbloPill("Gerade günstig", tone: .green)
                KorbloPill("Neu", tone: .action)
                MetaTag("Demo")
                CheckCircle(checked: true)
                CheckCircle(checked: false)
            }
            HStack {
                StoreBadge(retailer: "Lidl", size: 44)
                StoreBadge(retailer: "Globus", size: 44)
                RoundIconButton(systemImage: "heart", label: "Merken", action: {})
                KorbloChip(label: "Lidl", count: 12, selected: true, action: {})
                KorbloChip(label: "Rewe", action: {})
            }
            KorbloSegmented(label: "Ansicht", options: ["Einkauf", "Favoriten"], selection: .constant("Einkauf")) { $0 }
            Button("Weiter") {}.buttonStyle(.korbloPrimary)
            Button("Später") {}.buttonStyle(.korbloSecondary)
            KorbloGroup("Einstellungen", footer: "Preise sind Beobachtungen.") {
                KorbloRow("Standort", systemImage: "mappin.and.ellipse", tint: AppColors.tintBlue, detail: "70173", chevron: true)
                KorbloRow("Abmelden", danger: true, divider: false)
            }
            KorbloEmptyState(Wording.basketEmptyTitle, text: Wording.basketEmptyText, systemImage: "basket")
        }
        .padding(Metrics.page)
    }
    .background(AppColors.paper)
}
