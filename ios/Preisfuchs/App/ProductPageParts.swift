import PreisfuchsData
import PreisfuchsDomain
import SwiftUI

// Bausteine der Produktseite und ihrer Blätter (Preisdetails, „Preis melden“, „Korrektur melden“).
// Gegenstücke zu den Karten und Zeilen in mobile/src/app/produkt/[id].tsx.

extension View {
    /// Karte der Produktseite: Kartenfarbe ohne Rand, Radius 22 (wie die Karten der Android-Produktseite).
    /// Der Innenabstand kommt vom Inhalt.
    func productPageCard(radius: CGFloat = Metrics.Radius.card) -> some View {
        self.frame(maxWidth: .infinity, alignment: .leading)
            .background(AppColors.card, in: RoundedRectangle(cornerRadius: radius, style: .continuous))
    }

    func productDisclosureContent() -> some View {
        self.frame(maxWidth: .infinity, alignment: .leading)
            .padding(.horizontal, Metrics.Inset.card)
            .padding(.bottom, Metrics.Inset.card)
    }

    /// Eingabefeld in Karten und Blättern: Seitenfarbe mit Rand, Radius 14, mindestens 44 pt hoch.
    /// `onTap` setzt den Fokus, damit auch der Rand um den Text das Feld öffnet.
    func productField(onTap: @escaping () -> Void = {}) -> some View {
        self.korbloText(.body)
            .foregroundStyle(AppColors.ink)
            .padding(.horizontal, Metrics.Inset.row)
            .padding(.vertical, 10)
            .frame(minHeight: Metrics.touch)
            .background(AppColors.paper, in: RoundedRectangle(cornerRadius: Metrics.Radius.medium, style: .continuous))
            .overlay {
                RoundedRectangle(cornerRadius: Metrics.Radius.medium, style: .continuous)
                    .strokeBorder(AppColors.border, lineWidth: 1)
                    .allowsHitTesting(false)
            }
            .contentShape(Rectangle())
            .onTapGesture(perform: onTap)
    }
}

/// Ein gut sichtbares Angebot am zugehörigen Preis. Ohne Normalpreis bleibt die Angabe bei „Angebot“.
struct OfferPriceBadge: View {
    let price: PriceObservation
    @Environment(\.appLanguage) private var language

    private static func discount(for price: PriceObservation) -> Int? {
        guard let value = OfferSort.discountPercent(price), value > 0 else { return nil }
        return value
    }

    static func accessibilityText(for price: PriceObservation, language: AppLanguage = .de) -> String? {
        if let percent = discount(for: price) {
            return language.text("%lld Prozent Rabatt", fallback: "%lld Prozent Rabatt", percent)
        }
        return price.isOfferPrice ? language.text("Angebot") : nil
    }

    var body: some View {
        if let label = Self.accessibilityText(for: price, language: language) {
            Text(Self.discount(for: price).map { "−\($0) %" } ?? language.text("Angebot"))
                .korbloText(13, .heavy, relativeTo: .footnote)
                .monospacedDigit()
                .foregroundStyle(.white)
                .fixedSize()
                .padding(.horizontal, 8)
                .padding(.vertical, 4)
                .background(AppColors.action, in: RoundedRectangle(cornerRadius: Metrics.Radius.small))
                .accessibilityLabel(label)
        }
    }
}

/// Angebotspreis, Streichpreis und Rabatt gehören optisch zusammen. Bei wenig Platz wechselt zuerst das
/// Rabattfeld die Zeile. Erst wenn auch die beiden Beträge nicht nebeneinander passen, werden sie gestapelt.
struct ProductPriceAmount: View {
    enum OfferStyle: Equatable { case tinted, badgeOnly, hidden }

    let price: PriceObservation
    let priceFont: Font
    var regularSize: CGFloat = 11
    var regularStyle: Font.TextStyle = .caption2
    var normalColor: Color = AppColors.accent
    var alignment: HorizontalAlignment = .leading
    var offerStyle: OfferStyle = .tinted
    var isDemo = false

    private var showsOffer: Bool { offerStyle != .hidden && OfferPriceBadge.accessibilityText(for: price) != nil }
    private var hasTint: Bool { offerStyle == .tinted }

    var body: some View {
        if showsOffer {
            VStack(alignment: alignment, spacing: Metrics.Space.one) {
                ViewThatFits(in: .horizontal) {
                    HStack(alignment: .firstTextBaseline, spacing: 6) {
                        inlinePrices
                        OfferPriceBadge(price: price)
                    }
                    VStack(alignment: alignment, spacing: Metrics.Space.one) {
                        inlinePrices
                        OfferPriceBadge(price: price)
                    }
                    VStack(alignment: alignment, spacing: Metrics.Space.one) {
                        priceTexts
                        OfferPriceBadge(price: price)
                    }
                }
                if isDemo { MetaTag("Demo") }
            }
            .padding(.horizontal, hasTint ? 6 : 0)
            .padding(.vertical, hasTint ? 4 : 0)
            .background(hasTint ? AppColors.offerTint : .clear, in: RoundedRectangle(cornerRadius: Metrics.Radius.small))
        } else {
            ViewThatFits(in: .horizontal) {
                HStack(alignment: .firstTextBaseline, spacing: 6) {
                    priceTexts
                    if isDemo { MetaTag("Demo") }
                }
                VStack(alignment: alignment, spacing: 0) {
                    priceTexts
                    if isDemo { MetaTag("Demo") }
                }
            }
        }
    }

    private var inlinePrices: some View {
        HStack(alignment: .firstTextBaseline, spacing: 6) { priceTexts }
    }

    @ViewBuilder private var priceTexts: some View {
        Text(PriceFormatting.euro(price.price))
            .font(priceFont)
            .foregroundStyle(showsOffer ? AppColors.accent : normalColor)
            .fixedSize(horizontal: true, vertical: false)
        if let regular = price.regularPrice, regular > price.price {
            Text(PriceFormatting.euro(regular))
                .strikethrough()
                .korbloText(regularSize, relativeTo: regularStyle)
                .foregroundStyle(AppColors.inkSecondary)
                .fixedSize(horizontal: true, vertical: false)
                .accessibilityLabel("statt \(PriceFormatting.euro(regular))")
        }
    }
}

/// Kopfzeile einer aufklappbaren Karte (Preisverlauf, Preisalarm): Symbol im Kreis, Titel, Unterzeile, Pfeil.
/// Der Knopf klappt auf und zu; den Inhalt zeigt die Karte darunter selbst.
struct ProductDisclosureHeader: View {
    let title: String
    var subtitle: String? = nil
    var subtitleColor: Color = AppColors.inkSecondary
    let systemImage: String
    /// Kennung des Knopfs für UI-Tests.
    let identifier: String
    @Binding var isExpanded: Bool

    var body: some View {
        Button {
            withAnimation(.snappy(duration: 0.2)) { isExpanded.toggle() }
        } label: {
            HStack(spacing: Metrics.Space.three) {
                Image(systemName: systemImage)
                    .font(.system(size: 17, weight: .semibold))
                    .foregroundStyle(AppColors.accent)
                    .frame(width: 40, height: 40)
                    .background(AppColors.soft, in: Circle())
                VStack(alignment: .leading, spacing: 2) {
                    Text(title)
                        .korbloText(.sectionTitle)
                        .foregroundStyle(AppColors.ink)
                    if let subtitle {
                        Text(subtitle)
                            .korbloText(.body)
                            .foregroundStyle(subtitleColor)
                    }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                Image(systemName: isExpanded ? "chevron.up" : "chevron.down")
                    .font(.system(size: 14, weight: .semibold))
                    .foregroundStyle(AppColors.inkSecondary)
            }
            .multilineTextAlignment(.leading)
            .padding(Metrics.Inset.card)
            .frame(minHeight: Metrics.touch)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(subtitle.map { "\(title), \($0)" } ?? title)
        .accessibilityValue(isExpanded ? Text("ausgeklappt") : Text("eingeklappt"))
        .accessibilityHint(isExpanded ? Text("Klappt den Abschnitt ein") : Text("Klappt den Abschnitt aus"))
        .accessibilityIdentifier(identifier)
    }
}

/// Trennlinie zwischen Zeilen einer Karte.
struct ProductRowDivider: View {
    var leading: CGFloat = Metrics.Inset.card

    var body: some View {
        Rectangle()
            .fill(AppColors.divider)
            .frame(height: 1)
            .padding(.leading, leading)
            .accessibilityHidden(true)
    }
}

/// Ruhige Zeile für Nebenaktionen der Produktseite („Preis melden“, „Fehler melden“): Symbol, Text, Pfeil.
/// Als Knopf-Stil, damit auch Knöpfe anderer Dateien (`PriceReportButton`, `ReceiptScanButton`) so aussehen.
struct ProductActionRowStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        HStack(spacing: Metrics.Space.three) {
            configuration.label
                .labelStyle(ProductActionLabelStyle())
                .frame(maxWidth: .infinity, alignment: .leading)
            Image(systemName: "chevron.right")
                .font(.system(size: 13, weight: .semibold))
                .foregroundStyle(AppColors.chevron)
                .accessibilityHidden(true)
        }
        .korbloText(.label)
        .foregroundStyle(AppColors.ink)
        .multilineTextAlignment(.leading)
        .padding(.horizontal, Metrics.Inset.card)
        .padding(.vertical, Metrics.Space.two)
        .frame(minHeight: 52)
        .background(configuration.isPressed ? AppColors.tile : Color.clear)
        .contentShape(Rectangle())
    }
}

/// Symbol in fester Breite vor dem Text, damit die Texte der Zeilen untereinander stehen.
private struct ProductActionLabelStyle: LabelStyle {
    func makeBody(configuration: Configuration) -> some View {
        HStack(spacing: Metrics.Space.three) {
            configuration.icon
                .font(.system(size: 17, weight: .medium))
                .foregroundStyle(AppColors.inkSecondary)
                .frame(width: 24)
            configuration.title
        }
    }
}

extension ButtonStyle where Self == ProductActionRowStyle {
    /// `PriceReportButton(model: model).buttonStyle(.productActionRow)`
    static var productActionRow: ProductActionRowStyle { ProductActionRowStyle() }
}

/// Abschnitt eines Blatts: kleine Überschrift in Versalien, darunter eine Karte mit Rand.
struct ProductSheetSection<Content: View>: View {
    private let title: String?
    private let content: Content

    init(_ title: String? = nil, @ViewBuilder content: () -> Content) {
        self.title = title
        self.content = content()
    }

    var body: some View {
        VStack(alignment: .leading, spacing: Metrics.Space.two) {
            if let title {
                Kicker(title).padding(.horizontal, Metrics.Space.one)
            }
            VStack(alignment: .leading, spacing: Metrics.Space.three) { content }
                .korbloText(15, relativeTo: .subheadline)
                .foregroundStyle(AppColors.ink)
                .frame(maxWidth: .infinity, alignment: .leading)
                .korbloCard()
        }
    }
}

/// Feste Leiste am unteren Rand (Produktseite und Blätter): Seitenfarbe mit Oberkante, Inhalt mit Seitenrand.
struct ProductBottomBar<Content: View>: View {
    private let content: Content

    init(@ViewBuilder content: () -> Content) {
        self.content = content()
    }

    var body: some View {
        VStack(spacing: Metrics.Space.two) { content }
            .padding(.horizontal, Metrics.page)
            .padding(.top, Metrics.Space.three)
            .padding(.bottom, Metrics.Space.two)
            .frame(maxWidth: .infinity)
            .background(AppColors.paper)
            .overlay(alignment: .top) {
                Rectangle()
                    .fill(AppColors.border)
                    .frame(height: 1)
                    .accessibilityHidden(true)
            }
    }
}

/// Mengenwahl der Produktseite für einen Artikel im Korb: „− 2 im Korb +“ über die ganze Breite an der Stelle des
/// Knopfs „In den Korb“ (docs/UX_V3_EINFACH.md, „Produktkarte und Produktseite“). Jeder Knopf ist 44 pt groß. Wie
/// `ListQuantityStepper` wird das Minus bei Menge 1 zum Papierkorb und nimmt den Artikel aus dem Korb; das Plus
/// erhöht bis `ListShareLink.maxQuantity`.
struct ProductQuantityControl: View {
    /// Name des Artikels für VoiceOver („Butter: Menge erhöhen“).
    let productName: String
    let quantity: Int
    /// Nur-lesen-Körbe: Knöpfe gesperrt, die Menge bleibt sichtbar.
    var enabled = true
    /// Nimmt den Artikel aus dem Korb (Minus bei Menge 1).
    let remove: () -> Void
    let setQuantity: (Int) -> Void
    @Environment(\.appLanguage) private var language

    var body: some View {
        HStack(spacing: Metrics.Space.two) {
            if quantity <= 1 {
                stepButton(systemImage: "trash", label: Wording.removeFromBasket, enabled: enabled, action: remove)
            } else {
                stepButton(systemImage: "minus", label: "Menge verringern", enabled: enabled) {
                    setQuantity(quantity - 1)
                }
            }
            Text("\(quantity) im Korb")
                .korbloDisplay(18, relativeTo: .headline)
                .foregroundStyle(AppColors.ink)
                .lineLimit(1)
                .minimumScaleFactor(0.7)
                .frame(maxWidth: .infinity)
                .accessibilityIdentifier("product.quantity.value")
            stepButton(systemImage: "plus", label: "Menge erhöhen", prominent: true,
                       enabled: enabled && quantity < ListShareLink.maxQuantity) {
                setQuantity(quantity + 1)
            }
        }
        .padding(3)
        .frame(maxWidth: .infinity)
        .background(AppColors.card, in: Capsule())
        .overlay {
            Capsule().strokeBorder(AppColors.border, lineWidth: 1).allowsHitTesting(false)
        }
        .sensoryFeedback(.selection, trigger: quantity)
    }

    /// Runder Knopf, 44 pt. Das Plus ist die Hauptaktion in Aktion-Rot, Minus und Papierkorb ruhig auf Creme.
    private func stepButton(systemImage: String, label: String, prominent: Bool = false, enabled: Bool,
                            action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Image(systemName: systemImage)
                .font(.system(size: 17, weight: .bold))
                .foregroundStyle(prominent ? Color.white : AppColors.ink)
                .frame(width: Metrics.touch, height: Metrics.touch)
                .background(prominent ? AppColors.action : AppColors.tile, in: Circle())
                .contentShape(Circle())
        }
        .buttonStyle(.plain)
        .disabled(!enabled)
        .opacity(enabled ? 1 : 0.45)
        .accessibilityLabel(Text(verbatim: "\(productName): \(language.text(label))"))
        .accessibilityIdentifier(systemImage == "plus" ? "product.quantity.plus" : "product.quantity.minus")
    }
}

/// Zeile „Titel links, Wert rechts“ in Karten der Blätter (Preisdetails, gespeicherte Meldung).
struct ProductFactRow: View {
    let title: String
    let value: String

    var body: some View {
        HStack(alignment: .firstTextBaseline, spacing: Metrics.Space.three) {
            Text(title)
                .korbloText(13, relativeTo: .footnote)
                .foregroundStyle(AppColors.inkSecondary)
            Spacer(minLength: Metrics.Space.two)
            Text(value)
                .korbloText(15, .semibold, relativeTo: .subheadline)
                .foregroundStyle(AppColors.ink)
                .multilineTextAlignment(.trailing)
        }
        .accessibilityElement(children: .combine)
    }
}
