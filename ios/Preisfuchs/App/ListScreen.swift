import PreisfuchsData
import PreisfuchsDomain
import SwiftUI

/// Tab „Korb“ (docs/APP_ABGLEICH.md „Korb“): Überschrift in Fredoka, Umschalter „Einkauf · Favoriten“,
/// darunter die gewählte Ansicht. Wie in der Android-App steht der Kopf auf der Seitenfarbe; die
/// System-Navigationsleiste bleibt ausgeblendet. Der Einkaufsplan steht nur hier, nicht auf der Startseite.
struct ListScreen: View {
    let model: PriceListModel
    @State private var selection = Selection.shopping

    private enum Selection: Hashable, CaseIterable {
        case shopping, favorites

        var title: String {
            switch self {
            case .shopping: Wording.basketSegmentShopping
            case .favorites: Wording.basketSegmentFavorites
            }
        }
    }

    var body: some View {
        VStack(spacing: 0) {
            header
            if selection == .shopping {
                ShoppingScreen(model: model)
            } else {
                FavoritesScreen(model: model)
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
        .korbloScreen()
        // Der Titel steht nur für VoiceOver und Zurück-Knöpfe bereit; sichtbar ist die Überschrift im Kopf.
        .navigationTitle(Wording.basket)
        .toolbar(.hidden, for: .navigationBar)
    }

    /// Überschrift und Umschalter bleiben oben stehen; der Inhalt darunter rollt.
    private var header: some View {
        VStack(alignment: .leading, spacing: Metrics.Space.three) {
            Text(Wording.basket)
                .font(.display(28, relativeTo: .largeTitle))
                .foregroundStyle(AppColors.ink)
                .accessibilityAddTraits(.isHeader)
                .accessibilityIdentifier("basket.title")
            // UI-Tests finden die beiden Knöpfe über ihren Text („Einkauf“, „Favoriten“) und prüfen `isSelected`.
            KorbloSegmented(label: "Ansicht", options: Selection.allCases, selection: $selection) { $0.title }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.horizontal, Metrics.page)
        .padding(.top, Metrics.Space.two)
        .padding(.bottom, Metrics.Space.two)
    }
}

/// Hinweise oben im Inhalt des Korbs (Einkauf und Favoriten) als kleine Karten: Datenstand (`DataNotice`),
/// Speicherfehler (`model.selectionError`) und bei Bedarf eine weitere Meldung, z. B. vom Einkaufsfortschritt.
/// Ohne Hinweis ist `isEmpty` wahr; dann lässt der Aufrufer die Zeile weg, damit keine Lücke entsteht.
struct ListScreenNotices: View {
    let model: PriceListModel
    var extraMessage: String? = nil

    var isEmpty: Bool {
        model.selectionError == nil && extraMessage == nil && !hasDataNotice
    }

    private var hasDataNotice: Bool {
        !DataNotice.lines(origin: model.origin, loadedAt: model.loadedAt, hasError: model.errorMessage != nil,
                          isTruncated: model.isTruncated, locationNotice: model.locationNotice).isEmpty
    }

    var body: some View {
        VStack(alignment: .leading, spacing: Metrics.Space.two) {
            DataNotice(model: model)
            if let error = model.selectionError {
                ListScreenWarningCard(text: error)
            }
            if let extraMessage {
                ListScreenWarningCard(text: extraMessage)
            }
        }
    }
}

/// Kleine Warnkarte, z. B. wenn der Korb nicht gespeichert werden konnte.
struct ListScreenWarningCard: View {
    let text: String

    var body: some View {
        HStack(alignment: .firstTextBaseline, spacing: Metrics.Space.two) {
            Image(systemName: "exclamationmark.triangle")
                .font(.system(size: 14))
                .foregroundStyle(AppColors.warning)
                .accessibilityHidden(true)
            Text(text)
                .korbloText(12, .semibold, relativeTo: .caption)
                .foregroundStyle(AppColors.ink)
        }
        .padding(Metrics.Inset.row)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(AppColors.warningSoft, in: RoundedRectangle(cornerRadius: Metrics.Radius.medium, style: .continuous))
        .overlay {
            RoundedRectangle(cornerRadius: Metrics.Radius.medium, style: .continuous)
                .strokeBorder(AppColors.warningBorder, lineWidth: 1)
                .allowsHitTesting(false)
        }
        .accessibilityElement(children: .combine)
    }
}

extension View {
    /// Zeile einer Korb-`List` ohne System-Optik: kein Trenner, kein Zeilenhintergrund, Seitenrand 20 pt.
    /// Die Karten zeichnen sich selbst; die `List` bleibt nur wegen des Wischens zum Entfernen.
    func listScreenRow(top: CGFloat = 6, bottom: CGFloat = 6) -> some View {
        listRowInsets(EdgeInsets(top: top, leading: Metrics.page, bottom: bottom, trailing: Metrics.page))
            .listRowSeparator(.hidden)
            .listRowBackground(Color.clear)
    }

    /// Korb-`List` ohne System-Hintergrund und ohne Mindesthöhe der Zeilen.
    func listScreenList() -> some View {
        listStyle(.plain)
            .scrollContentBackground(.hidden)
            .environment(\.defaultMinListRowHeight, 1)
    }
}
