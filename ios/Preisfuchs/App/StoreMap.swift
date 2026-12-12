import MapKit
import Observation
import PreisfuchsData
import PreisfuchsDomain
import SwiftUI

/// Karte mit der Mitte des Standorts, dem Umkreis als Kreis und einer Markt-Kachel je Filiale, wie die Karte
/// der Android-App (mobile/src/components/store-map.tsx). Der Ausschnitt folgt Mitte und Umkreis sofort.
/// Ein Tipp auf eine Kachel zeigt Markt, Anschrift und Entfernung unter der Karte.
struct StoreMap: View {
    let center: GeoPoint
    let radiusKM: Double
    /// Filialen im Umkreis, die nächste zuerst.
    let branches: [StoreBranch]
    var height: CGFloat = 260

    /// Mehr Kacheln machen die Karte träge; gezeigt werden die nächsten Filialen.
    static let maxMarkers = 250

    @State private var position: MapCameraPosition
    @State private var selectedID: String?

    init(center: GeoPoint, radiusKM: Double, branches: [StoreBranch], height: CGFloat = 260) {
        self.center = center
        self.radiusKM = radiusKM
        self.branches = branches
        self.height = height
        _position = State(initialValue: .region(Self.region(center: center, radiusKM: radiusKM)))
    }

    private var shown: [StoreBranch] { Array(branches.prefix(Self.maxMarkers)) }
    private var selected: StoreBranch? { selectedID.flatMap { id in branches.first { $0.id == id } } }

    var body: some View {
        VStack(alignment: .leading, spacing: Metrics.Space.two) {
            map
            detail
            Text("Karte: Apple Karten · Filialen: © OpenStreetMap-Mitwirkende")
                .korbloText(11, relativeTo: .caption2)
                .foregroundStyle(AppColors.inkSecondary)
        }
    }

    private var map: some View {
        Map(position: $position, interactionModes: [.pan, .zoom]) {
            MapCircle(center: Self.coordinate(center), radius: radiusKM * 1_000)
                .foregroundStyle(AppColors.action.opacity(0.12))
                .stroke(AppColors.action, lineWidth: 2)
            Annotation("Mitte deines Standorts", coordinate: Self.coordinate(center)) {
                Circle()
                    .fill(AppColors.action)
                    .frame(width: 16, height: 16)
                    .overlay { Circle().strokeBorder(Color.white, lineWidth: 3) }
                    .accessibilityLabel("Mitte deines Standorts")
            }
            .annotationTitles(.hidden)
            ForEach(shown) { branch in
                Annotation(branch.chainName, coordinate: Self.coordinate(branch.point)) {
                    marker(branch)
                }
                .annotationTitles(.hidden)
            }
        }
        .mapStyle(.standard(pointsOfInterest: .excludingAll))
        .frame(height: height)
        .clipShape(RoundedRectangle(cornerRadius: Metrics.Radius.medium, style: .continuous))
        .overlay {
            RoundedRectangle(cornerRadius: Metrics.Radius.medium, style: .continuous)
                .strokeBorder(AppColors.border, lineWidth: 1)
                .allowsHitTesting(false)
        }
        .onChange(of: radiusKM) { moveCamera() }
        .onChange(of: center) {
            selectedID = nil
            moveCamera()
        }
        .accessibilityIdentifier("location.map")
    }

    /// Markt-Kachel auf weißem Grund; die gewählte Filiale ist größer und rot umrandet.
    private func marker(_ branch: StoreBranch) -> some View {
        let isSelected = branch.id == selectedID
        return Button {
            selectedID = isSelected ? nil : branch.id
        } label: {
            StoreBadge(retailer: branch.chainID, size: 26)
                .padding(2)
                .background(Color.white, in: RoundedRectangle(cornerRadius: 7, style: .continuous))
                .overlay {
                    RoundedRectangle(cornerRadius: 7, style: .continuous)
                        .strokeBorder(isSelected ? AppColors.action : AppColors.border, lineWidth: isSelected ? 2 : 1)
                }
                .scaleEffect(isSelected ? 1.3 : 1)
        }
        .buttonStyle(.plain)
        .accessibilityLabel(Self.spokenText(for: branch))
        .accessibilityAddTraits(isSelected ? .isSelected : [])
    }

    /// Gewählte Filiale mit Anschrift und Entfernung, sonst ein kurzer Hinweis.
    @ViewBuilder private var detail: some View {
        if let selected {
            HStack(spacing: Metrics.Space.three) {
                StoreBadge(retailer: selected.chainID, size: 32)
                VStack(alignment: .leading, spacing: 2) {
                    Text(selected.chainName)
                        .korbloText(14, .bold, relativeTo: .subheadline)
                        .foregroundStyle(AppColors.ink)
                    Text(Self.detailText(for: selected))
                        .korbloText(13, relativeTo: .footnote)
                        .foregroundStyle(AppColors.inkSecondary)
                }
                Spacer(minLength: 0)
            }
            .accessibilityElement(children: .combine)
            .accessibilityIdentifier("location.map.selected")
        } else if !branches.isEmpty {
            Text("Tippe auf einen Markt, um Anschrift und Entfernung zu sehen.")
                .korbloText(13, relativeTo: .footnote)
                .foregroundStyle(AppColors.inkSecondary)
        }
    }

    private func moveCamera() {
        withAnimation(.easeInOut(duration: 0.4)) {
            position = .region(Self.region(center: center, radiusKM: radiusKM))
        }
    }

    // MARK: Rechnen und Texte

    private static func coordinate(_ point: GeoPoint) -> CLLocationCoordinate2D {
        CLLocationCoordinate2D(latitude: point.latitude, longitude: point.longitude)
    }

    /// Ausschnitt, in den der Umkreis mit etwas Rand hineinpasst.
    static func region(center: GeoPoint, radiusKM: Double) -> MKCoordinateRegion {
        MKCoordinateRegion(center: coordinate(center), latitudinalMeters: radiusKM * 2_400,
                           longitudinalMeters: radiusKM * 2_400)
    }

    /// „1,2 km“; unter 100 m „unter 100 m“.
    static func distanceText(_ km: Double) -> String {
        guard km >= 0.1 else { return "unter 100 m" }
        let value = km.formatted(.number.precision(.fractionLength(1)).locale(Locale(identifier: "de_DE")))
        return "\(value) km"
    }

    static func detailText(for branch: StoreBranch) -> String {
        [branch.address, distanceText(branch.distanceKM)].compactMap { $0 }.joined(separator: " · ")
    }

    static func spokenText(for branch: StoreBranch) -> String {
        [branch.chainName, branch.address, distanceText(branch.distanceKM)].compactMap { $0 }.joined(separator: ", ")
    }
}

/// Vorschau im Standort-Blatt: Mitte der Postleitzahl und die Filialen im Umkreis für die Karte. Filialen werden
/// nur neu geladen, wenn der Umkreis größer wird als der schon geladene; kleiner stellen geht sofort.
@MainActor
@Observable
final class LocationPreviewModel {
    enum Status: Equatable, Sendable {
        /// Keine gültige Postleitzahl.
        case idle
        case loading
        case ready
        /// Postleitzahl unbekannt.
        case notFound
        case failed
        /// Ohne Server (Entwicklerbuild ohne Zugangsdaten) gibt es keine Karte.
        case unavailable
    }

    private(set) var status: Status = .idle
    private(set) var center: GeoPoint?
    private(set) var branches: [StoreBranch] = []

    @ObservationIgnored private var postalCode = ""
    @ObservationIgnored private var rows: [NearbyStoreRow] = []
    @ObservationIgnored private var loadedRadiusKM: Double = 0

    /// Märkte (Ketten) mit Filiale im Umkreis, in der Reihenfolge der Ketten-Tabelle.
    var chainIDs: [String] {
        let present = Set(branches.map(\.chainID))
        return Chains.standard.map(\.id).filter(present.contains)
    }

    func update(postalCode: String, radiusKM: Double) async {
        guard LocationPreference.isValidPostalCode(postalCode) else {
            reset(to: .idle)
            return
        }
        guard let config = AppConfig(info: Bundle.main.infoDictionary ?? [:]) else {
            reset(to: .unavailable)
            return
        }
        let service = ArticleSearchService(config: config)
        do {
            if postalCode != self.postalCode || center == nil {
                reset(to: .loading)
                self.postalCode = postalCode
                var found = NearbyStores.center(of: try await service.stores(postalCode: postalCode))
                if found == nil { found = await PostalCodeGeocoder.center(of: postalCode) }
                try Task.checkCancellation()
                guard let found else {
                    status = .notFound
                    return
                }
                center = found
            }
            guard let center else { return }
            if radiusKM > loadedRadiusKM {
                status = .loading
                let loaded = try await service.stores(near: center, radiusKM: radiusKM)
                try Task.checkCancellation()
                rows = loaded
                loadedRadiusKM = radiusKM
            }
            branches = NearbyStores.branches(in: rows, center: center, radiusKM: radiusKM)
            status = .ready
        } catch {
            // Abgebrochen heißt: Die nächste Eingabe läuft schon und setzt den Stand selbst.
            if !Task.isCancelled { status = .failed }
        }
    }

    private func reset(to status: Status) {
        self.status = status
        postalCode = ""
        center = nil
        branches = []
        rows = []
        loadedRadiusKM = 0
    }
}

/// Karte mit Zusammenfassung im Standort-Blatt; ohne Postleitzahl oder bei Fehlern ein kurzer Hinweis.
struct LocationMapPreview: View {
    let model: LocationPreviewModel
    let radiusKM: Double

    var body: some View {
        if let center = model.center {
            VStack(alignment: .leading, spacing: Metrics.Space.three) {
                StoreMap(center: center, radiusKM: radiusKM, branches: model.branches)
                summary
            }
        } else if let text = placeholderText {
            HStack(spacing: Metrics.Space.two) {
                if model.status == .loading { ProgressView() }
                Text(text)
                    .korbloText(13, relativeTo: .footnote)
                    .foregroundStyle(AppColors.inkSecondary)
                    .multilineTextAlignment(.center)
            }
            .padding(Metrics.Inset.card)
            .frame(maxWidth: .infinity, minHeight: 120)
            .background(AppColors.tile, in: RoundedRectangle(cornerRadius: Metrics.Radius.medium, style: .continuous))
            .accessibilityElement(children: .combine)
            .accessibilityIdentifier("location.map.placeholder")
        }
    }

    private var placeholderText: String? {
        switch model.status {
        case .idle: "Gib deine Postleitzahl ein, dann zeigt die Karte die Märkte im Umkreis."
        case .loading: "Märkte werden gesucht …"
        case .notFound: "Diese Postleitzahl wurde nicht gefunden. Prüfe die Eingabe."
        case .failed: "Die Märkte konnten gerade nicht geladen werden. Prüfe deine Internetverbindung."
        case .ready, .unavailable: nil
        }
    }

    @ViewBuilder private var summary: some View {
        let count = model.branches.count
        let chains = model.chainIDs
        if model.status == .loading {
            HStack(spacing: Metrics.Space.two) {
                ProgressView()
                Text("Märkte werden gesucht …")
                    .korbloText(13, relativeTo: .footnote)
                    .foregroundStyle(AppColors.inkSecondary)
            }
        } else if model.status == .failed {
            Text("Die Märkte konnten gerade nicht geladen werden. Prüfe deine Internetverbindung.")
                .korbloText(13, relativeTo: .footnote)
                .foregroundStyle(AppColors.warning)
        } else if count == 0 {
            Text("In diesem Umkreis gibt es keine Filiale der unterstützten Ketten. Wähle einen größeren Umkreis.")
                .korbloText(13, relativeTo: .footnote)
                .foregroundStyle(AppColors.warning)
        } else {
            VStack(alignment: .leading, spacing: Metrics.Space.two) {
                Text(Self.summaryText(branches: count, chains: chains.count, radiusKM: radiusKM))
                    .korbloText(14, .bold, relativeTo: .subheadline)
                    .foregroundStyle(AppColors.ink)
                    .accessibilityIdentifier("location.map.summary")
                HStack(spacing: 6) {
                    ForEach(chains, id: \.self) { id in StoreBadge(retailer: id, size: 28) }
                }
                .accessibilityElement(children: .ignore)
                .accessibilityLabel("Märkte im Umkreis: " + chains.map { Chains.chain(id: $0)?.name ?? $0 }
                    .joined(separator: ", "))
                if count > StoreMap.maxMarkers {
                    Text("Die Karte zeigt die \(StoreMap.maxMarkers) nächsten Filialen.")
                        .korbloText(12, relativeTo: .caption)
                        .foregroundStyle(AppColors.inkSecondary)
                }
            }
        }
    }

    /// „14 Filialen von 6 Märkten im Umkreis von 5 km“.
    static func summaryText(branches: Int, chains: Int, radiusKM: Double) -> String {
        let branchText = branches == 1 ? "1 Filiale" : "\(branches) Filialen"
        let chainText = chains == 1 ? "1 Markt" : "\(chains) Märkten"
        return "\(branchText) von \(chainText) im Umkreis von \(Int(radiusKM)) km"
    }
}
