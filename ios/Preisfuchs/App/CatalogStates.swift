import PreisfuchsDomain
import SwiftUI

struct CatalogLoadingView: View {
    var body: some View {
        VStack(spacing: 16) {
            ForEach(0..<3) { _ in
                HStack(spacing: 14) {
                    RoundedRectangle(cornerRadius: 12).frame(width: 72, height: 72)
                    VStack(alignment: .leading, spacing: 10) {
                        RoundedRectangle(cornerRadius: 4).frame(height: 16)
                        RoundedRectangle(cornerRadius: 4).frame(width: 120, height: 12)
                        RoundedRectangle(cornerRadius: 4).frame(height: 12)
                    }
                }
            }
        }
        .foregroundStyle(AppColors.inkSecondary.opacity(0.15))
        .padding()
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("Produktbeobachtungen werden geladen")
    }
}

struct CatalogEmptyView: View {
    let title: String
    let message: String
    var symbol = "basket"
    let actionTitle: String
    let action: () -> Void

    var body: some View {
        ContentUnavailableView {
            Label(title, systemImage: symbol)
        } description: {
            Text(message)
        } actions: {
            Button(action: action) {
                // Weiß ausdrücklich, damit eine geerbte Textfarbe die Schrift auf Tomate nicht ändert.
                Text(actionTitle).foregroundStyle(.white)
            }
            .buttonStyle(.borderedProminent)
            .tint(AppColors.action)
        }
    }
}

struct CatalogOfflineView: View {
    let lastLoadedAt: Date?
    let retry: () -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Label("Daten konnten nicht geladen werden", systemImage: "wifi.exclamationmark")
                .font(.headline)
            if let lastLoadedAt {
                Text("Letzte geladene Daten vom \(PriceFormatting.date(lastLoadedAt)). Das Beobachtungsdatum steht an jedem Preis.")
            } else {
                Text("Prüfe deine Verbindung und versuche es erneut.")
            }
            Button("Erneut versuchen", action: retry).buttonStyle(.bordered)
        }
        .font(.subheadline)
        .padding()
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(AppColors.soft, in: RoundedRectangle(cornerRadius: 14))
    }
}

/// Retained observations are still rendered by the surrounding screen.
struct CatalogFeedback: View {
    let model: PriceListModel

    var body: some View {
        if model.isLoading && model.products.isEmpty {
            CatalogLoadingView()
        } else if model.errorMessage != nil {
            CatalogOfflineView(lastLoadedAt: model.loadedAt) {
                Task { await model.reload() }
            }
        }
    }
}

struct DataNotice: View {
    let model: PriceListModel

    var body: some View {
        VStack(alignment: .leading, spacing: 3) {
            if model.origin == .demo {
                Label("Demo · Beispielbeobachtungen, keine Marktpreise", systemImage: "info.circle")
            } else if model.origin == .cached, let date = model.loadedAt {
                // Nie „live“: gespeicherte Beobachtungen mit dem Tag, an dem sie geladen wurden.
                Label(model.errorMessage != nil
                      ? "Offline · zuletzt geladen \(PriceFormatting.shortDate(date))"
                      : "Gespeicherte Daten · zuletzt geladen \(PriceFormatting.shortDate(date))",
                      systemImage: model.errorMessage != nil ? "wifi.slash" : "clock")
            } else {
                Text("Preise sind Beobachtungen und können abweichen.")
            }
            if model.isTruncated { Text("Die Quelle liefert derzeit nur einen Teil der Beobachtungen.") }
            if let notice = model.locationNotice {
                Label(notice, systemImage: "mappin.and.ellipse")
            }
        }
        .font(.caption)
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.horizontal)
        .padding(.vertical, 6)
        .foregroundStyle(AppColors.ink)
        // Kopfstreifen in der Leistenfarbe, wie Navigations- und Tab-Leiste.
        .background(AppColors.chrome)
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
