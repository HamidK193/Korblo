import PreisfuchsData
import PreisfuchsDomain
import SwiftUI

/// Platzhalter beim ersten Laden: drei Zeilen in gedämpfter Kartenfarbe.
struct CatalogLoadingView: View {
    var body: some View {
        VStack(spacing: Metrics.Space.three) {
            ForEach(0..<3, id: \.self) { _ in
                HStack(spacing: 14) {
                    RoundedRectangle(cornerRadius: Metrics.Radius.medium, style: .continuous).frame(width: 72, height: 72)
                    VStack(alignment: .leading, spacing: 10) {
                        Capsule().frame(height: 16)
                        Capsule().frame(width: 120, height: 12)
                        Capsule().frame(height: 12)
                    }
                }
                .foregroundStyle(AppColors.inkSecondary.opacity(0.15))
                .korbloCard(padding: Metrics.Inset.compact, radius: Metrics.Radius.row, border: false)
            }
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("Produktbeobachtungen werden geladen")
    }
}

/// Leerer Zustand einer Liste: Symbol im Butter-Kreis, Titel, Text und eine Hauptaktion.
struct CatalogEmptyView: View {
    let title: String
    var message: String? = nil
    var symbol = "basket"
    let actionTitle: String
    let action: () -> Void

    var body: some View {
        KorbloEmptyState(title, text: message, systemImage: symbol) {
            Button(LocalizedStringKey(actionTitle), action: action)
                .buttonStyle(.korbloPrimaryCompact)
                .padding(.top, Metrics.Space.one)
        }
        .padding(.horizontal, Metrics.page)
    }
}

/// Hinweis, wenn das Laden scheitert: zeigt, wie alt die angezeigten Preise sind.
struct CatalogOfflineView: View {
    let lastLoadedAt: Date?
    var title = "Preise konnten nicht geladen werden"
    let retry: () -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: Metrics.Space.two) {
            Label(LocalizedStringKey(title), systemImage: "wifi.exclamationmark")
                .korbloText(.label)
                .foregroundStyle(AppColors.ink)
            Group {
                if let lastLoadedAt {
                    Text("Zuletzt geladen am \(PriceFormatting.date(lastLoadedAt)).")
                } else {
                    Text("Prüfe deine Verbindung und versuche es erneut.")
                }
            }
            .korbloText(.body)
            .foregroundStyle(AppColors.ink)
            Button("Erneut versuchen", action: retry)
                .buttonStyle(.korbloSecondaryCompact)
        }
        .padding(Metrics.Inset.row)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(AppColors.warningSoft, in: RoundedRectangle(cornerRadius: Metrics.Radius.medium, style: .continuous))
        .overlay {
            RoundedRectangle(cornerRadius: Metrics.Radius.medium, style: .continuous)
                .strokeBorder(AppColors.warningBorder, lineWidth: 1)
                .allowsHitTesting(false)
        }
    }
}

/// Retained observations are still rendered by the surrounding screen.
struct CatalogFeedback: View {
    let model: PriceListModel

    var body: some View {
        if model.awaitsFirstPrices {
            CatalogLoadingView()
        } else if model.errorMessage != nil {
            CatalogOfflineView(lastLoadedAt: model.loadedAt) {
                Task { await model.reload() }
            }
        }
    }
}

/// Hinweis-Karte im Inhalt eines Screens: Demo-Daten, gespeicherte oder unvollständige Daten und
/// Standort-Hinweise. Mit frischen Live-Daten ohne Hinweis zeigt sie nichts und nimmt keinen Platz ein.
/// Nie „live“: gespeicherte Beobachtungen nennen den Tag, an dem sie geladen wurden.
struct DataNotice: View {
    let model: PriceListModel
    @Environment(\.appLanguage) private var language
    /// Ohne die reine Umkreis-Zeile (Start und Korb, UX v3: Hinweise nur mit Anlass); Probleme bleiben stehen.
    var hidesScope = false

    /// Ortshinweis, wie er auf dieser Seite gilt.
    static func locationNotice(_ model: PriceListModel, hidesScope: Bool) -> String? {
        hidesScope && model.locationNoticeIsScope ? nil : model.locationNotice
    }

    /// Eine Zeile des Hinweises.
    struct Line: Equatable, Identifiable, Sendable {
        let symbol: String
        let text: String
        var id: String { text }
    }

    /// Zeilen des Hinweises; leer bei frischen Live-Daten.
    static func lines(origin: DataOrigin, loadedAt: Date?, hasError: Bool, isTruncated: Bool,
                      locationNotice: String?, language: AppLanguage = .de) -> [Line] {
        var lines: [Line] = []
        if origin == .demo {
            lines.append(Line(symbol: "info.circle",
                              text: language.text("Demo-Daten mit Beispielpreisen.")))
        } else if origin == .cached, let loadedAt {
            let day = PriceFormatting.shortDate(loadedAt)
            let key = hasError ? "Offline · zuletzt geladen %@" : "Gespeicherte Daten · zuletzt geladen %@"
            lines.append(Line(symbol: hasError ? "wifi.slash" : "clock", text: language.text(key, fallback: key, day)))
        }
        if isTruncated {
            lines.append(Line(symbol: "exclamationmark.circle",
                              text: language.text("Einige Preisbeobachtungen fehlen.")))
        }
        if let locationNotice {
            lines.append(Line(symbol: "mappin.and.ellipse", text: language.text(locationNotice)))
        }
        return lines
    }

    var body: some View {
        let lines = Self.lines(origin: model.origin, loadedAt: model.loadedAt, hasError: model.errorMessage != nil,
                               isTruncated: model.isTruncated,
                               locationNotice: Self.locationNotice(model, hidesScope: hidesScope), language: language)
        if !lines.isEmpty {
            VStack(alignment: .leading, spacing: Metrics.Space.one) {
                ForEach(lines) { line in
                    HStack(alignment: .firstTextBaseline, spacing: Metrics.Space.two) {
                        Image(systemName: line.symbol)
                            .font(.system(size: 14))
                            .accessibilityHidden(true)
                        Text(line.text).korbloText(.body)
                    }
                }
            }
            .foregroundStyle(AppColors.inkSecondary)
            .padding(Metrics.Inset.row)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(AppColors.tile, in: RoundedRectangle(cornerRadius: Metrics.Radius.medium, style: .continuous))
            .accessibilityElement(children: .combine)
        }
    }
}

#Preview("Laden") { CatalogLoadingView() }
#Preview("Leer") {
    CatalogEmptyView(title: "Keine Treffer", message: "Versuche einen anderen Suchbegriff.", actionTitle: "Suche löschen", action: {})
}
#Preview("Offline mit letztem Datenstand") {
    CatalogOfflineView(lastLoadedAt: Date(timeIntervalSince1970: 1_795_824_000), retry: {})
        .padding()
}
