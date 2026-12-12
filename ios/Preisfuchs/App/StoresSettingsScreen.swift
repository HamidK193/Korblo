import PreisfuchsDomain
import SwiftUI

/// „Meine Märkte“ als Seite im Profil (Vorlage mobile/src/app/einstellungen/maerkte.tsx). Aufruf über
/// `NavigationLink { StoresSettingsScreen(model: model) }`; die Auswahl selbst steckt in `StoresSelectionList`,
/// die auch die Einführung zeigt.
struct StoresSettingsScreen: View {
    let model: PriceListModel

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: Metrics.Space.five) {
                StoresSelectionList(model: model)
                locationSection
            }
            .padding(Metrics.Space.four)
            .padding(.bottom, Metrics.Space.four)
            .frame(maxWidth: 620)
            .frame(maxWidth: .infinity)
        }
        .korbloScreen()
        .navigationTitle("Meine Märkte")
        .navigationBarTitleDisplayMode(.inline)
    }

    /// Welche Märkte infrage kommen, hängt vom Standort ab; er lässt sich gleich hier ändern.
    private var locationSection: some View {
        VStack(alignment: .leading, spacing: Metrics.Space.two) {
            Kicker("Standort")
            Text(model.locationNotice ?? "Ohne Standort zählen Preise aus ganz Deutschland.")
                .korbloText(13, relativeTo: .footnote)
                .foregroundStyle(AppColors.inkSecondary)
            LocationButton()
        }
    }
}

/// Auswahl der Ketten für „Meine Märkte“: alle Standardketten mit Logo, Name und Haken. Voreinstellung ist
/// „Alle Märkte“. Jede Änderung wird sofort gespeichert (`PriceListModel.setPreferredChains`, nil = alle).
/// Mindestens ein Markt bleibt aktiv.
struct StoresSelectionList: View {
    let model: PriceListModel

    private var chains: [RetailerChain] { Chains.standard }
    private var allActive: Bool { model.preferredChains == nil }

    private var status: String {
        guard let chosen = model.preferredChains else { return "Alle \(chains.count) Märkte aktiv" }
        return "\(chosen.count) von \(chains.count) aktiv"
    }

    var body: some View {
        VStack(alignment: .leading, spacing: Metrics.Space.four) {
            VStack(alignment: .leading, spacing: Metrics.Space.two) {
                Text(status)
                    .korbloText(14, .bold, relativeTo: .subheadline)
                    .foregroundStyle(AppColors.savings)
                Text("Korblo zeigt und vergleicht nur Preise der gewählten Märkte. \(Wording.basket) und \(Wording.basketSegmentFavorites) behalten alle gespeicherten Preise.")
                    .korbloText(14, relativeTo: .subheadline)
                    .foregroundStyle(AppColors.inkSecondary)
            }
            KorbloGroup {
                allRow
            }
            KorbloGroup("Märkte", footer: "Mindestens ein Markt bleibt aktiv.") {
                ForEach(Array(chains.enumerated()), id: \.element.id) { index, chain in
                    chainRow(chain, divider: index < chains.count - 1)
                }
            }
        }
    }

    private var allRow: some View {
        Button {
            model.setPreferredChains(nil)
        } label: {
            StoresRow(title: "Alle Märkte", subtitle: "Preise aller Märkte zählen", checked: allActive, divider: false) {
                TintedIcon(systemImage: "checklist", tint: AppColors.tintGreen, size: 44)
            }
        }
        .buttonStyle(.plain)
        .accessibilityLabel("Alle Märkte")
        .accessibilityValue(allActive ? "aktiv" : "nicht aktiv")
        .accessibilityAddTraits(allActive ? .isSelected : [])
        .accessibilityIdentifier("stores.all")
    }

    private func chainRow(_ chain: RetailerChain, divider: Bool) -> some View {
        let active = isActive(chain)
        return Button {
            toggle(chain)
        } label: {
            StoresRow(title: chain.name, subtitle: subtitle(for: chain), checked: active, divider: divider) {
                StoreBadge(retailer: chain.id, size: 44)
            }
        }
        .buttonStyle(.plain)
        .accessibilityLabel("\(chain.name) im Preisvergleich")
        .accessibilityValue(active ? "aktiv" : "nicht aktiv")
        .accessibilityAddTraits(active ? .isSelected : [])
        .accessibilityIdentifier("stores.chain.\(chain.id)")
    }

    private func isActive(_ chain: RetailerChain) -> Bool {
        model.preferredChains?.contains(chain.id) ?? true
    }

    /// Mit Standort: Hinweis, wenn die Kette im Umkreis keine Filiale hat (ihre Preise zählen dann ohnehin nicht).
    private func subtitle(for chain: RetailerChain) -> String? {
        guard let nearby = model.nearbyChains, !nearby.contains(chain.id) else { return nil }
        return "Keine Filiale im Umkreis"
    }

    private func toggle(_ chain: RetailerChain) {
        var active = model.preferredChains ?? Set(chains.map(\.id))
        if active.contains(chain.id) {
            // Mindestens ein Markt bleibt aktiv.
            guard active.count > 1 else { return }
            active.remove(chain.id)
        } else {
            active.insert(chain.id)
        }
        // Alle gewählt speichert das Modell als „alle Märkte“ (nil).
        model.setPreferredChains(active)
    }
}

/// Zeile der Auswahl: Logo oder Symbol (44 pt), Name, optionale Unterzeile, Haken rechts.
private struct StoresRow<Leading: View>: View {
    private let title: String
    private let subtitle: String?
    private let checked: Bool
    private let divider: Bool
    private let leading: Leading

    init(title: String, subtitle: String?, checked: Bool, divider: Bool, @ViewBuilder leading: () -> Leading) {
        self.title = title
        self.subtitle = subtitle
        self.checked = checked
        self.divider = divider
        self.leading = leading()
    }

    var body: some View {
        HStack(spacing: Metrics.Space.three) {
            leading
            VStack(alignment: .leading, spacing: 2) {
                Text(title)
                    .korbloText(15, .bold, relativeTo: .subheadline)
                    .foregroundStyle(AppColors.ink)
                if let subtitle {
                    Text(subtitle)
                        .korbloText(12, relativeTo: .caption)
                        .foregroundStyle(AppColors.inkSecondary)
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            CheckCircle(checked: checked)
        }
        .multilineTextAlignment(.leading)
        .padding(Metrics.Inset.row)
        .frame(minHeight: 56)
        .contentShape(Rectangle())
        .overlay(alignment: .bottom) {
            if divider {
                Rectangle()
                    .fill(AppColors.border)
                    .frame(height: 1)
                    .padding(.leading, Metrics.Inset.row + 44 + Metrics.Space.three)
            }
        }
    }
}
