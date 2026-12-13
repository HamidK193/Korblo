import MapKit
import Observation
import PreisfuchsData
import PreisfuchsDomain
import SwiftUI

/// Karte mit der Mitte des Standorts, dem Umkreis als Kreis und einer Markt-Kachel je Filiale, wie die Karte
/// der Android-App (mobile/src/components/store-map.tsx). Der Ausschnitt folgt Mitte und Umkreis sofort.
/// Ein Tipp auf eine Kachel zeigt Markt, Anschrift und Entfernung unter der Karte. Filialen, deren Kacheln sich
/// überdecken würden, stehen als eine Kachel mit Zähler („+3“); ein Tipp darauf vergrößert die Karte.
struct StoreMap: View {
    let center: GeoPoint
    let radiusKM: Double
    /// Filialen im Umkreis, die nächste zuerst.
    let branches: [StoreBranch]
    var height: CGFloat = 260

    /// Platz je Kachel in Punkten (Kachel 30 plus Abstand); was näher beieinander liegt, fällt zusammen.
    static let tileSpace: Double = 36
    /// Kleinster Ausschnitt beim Vergrößern einer Gruppe, in Breitengraden (etwa 330 m).
    static let closestSpan: Double = 0.003
    /// Halbmesser des Mittelpunkts auf dem Bildschirm, in Punkten.
    static let centerDotPoints: Double = 6
    /// Farbe des Zählers: dunkles Pflaumenblau wie die gewählte Umkreis-Marke, in hell und dunkel gleich.
    private static let countColor = Color(red: 45.0 / 255, green: 27.0 / 255, blue: 61.0 / 255)

    @State private var position: MapCameraPosition
    /// Sichtbarer Ausschnitt; aus ihm folgt, welche Filialen zu einer Kachel zusammenfallen.
    @State private var visible: MKCoordinateRegion
    @State private var selectedID: String?

    init(center: GeoPoint, radiusKM: Double, branches: [StoreBranch], height: CGFloat = 260) {
        self.center = center
        self.radiusKM = radiusKM
        self.branches = branches
        self.height = height
        let region = Self.region(center: center, radiusKM: radiusKM)
        _position = State(initialValue: .region(region))
        _visible = State(initialValue: region)
    }

    /// Kacheln der Karte: einzelne Filialen und Gruppen mit Zähler.
    private var tiles: [StoreBranchGroup] {
        Self.groups(branches, in: visible, mapHeight: height, selectedID: selectedID)
    }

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
            // Mittelpunkt als Fläche in der Karte statt als Kachel: Er liegt so unter den Markt-Kacheln und
            // verdeckt keine.
            MapCircle(center: Self.coordinate(center),
                      radius: Self.centerDotMeters(in: visible, mapHeight: height))
                .foregroundStyle(AppColors.action)
                .stroke(Color.white, lineWidth: 2)
            ForEach(tiles) { group in
                Annotation(group.anchor.chainName, coordinate: Self.coordinate(group.anchor.point)) {
                    if group.others == 0 {
                        marker(group.anchor)
                    } else {
                        cluster(group)
                    }
                }
                .annotationTitles(.hidden)
            }
        }
        .onMapCameraChange(frequency: .onEnd) { context in visible = context.region }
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
            tile(branch.chainID, isSelected: isSelected)
                .scaleEffect(isSelected ? 1.3 : 1)
        }
        .buttonStyle(.plain)
        .accessibilityLabel(Self.spokenText(for: branch))
        .accessibilityAddTraits(isSelected ? .isSelected : [])
    }

    /// Mehrere Filialen an einer Stelle: die nächste als Kachel, die Zahl der weiteren als Marke an der Ecke.
    private func cluster(_ group: StoreBranchGroup) -> some View {
        Button {
            open(group)
        } label: {
            tile(group.anchor.chainID, isSelected: false)
                .overlay(alignment: .topTrailing) {
                    Text("+\(group.others)")
                        .font(.system(size: 10, weight: .bold))
                        .foregroundStyle(Color.white)
                        .padding(.horizontal, 4)
                        .padding(.vertical, 1)
                        .background(Self.countColor, in: Capsule())
                        .overlay { Capsule().strokeBorder(Color.white, lineWidth: 1) }
                        .fixedSize()
                        .offset(x: 9, y: -7)
                }
        }
        .buttonStyle(.plain)
        .accessibilityLabel(Self.spokenText(for: group))
        .accessibilityHint("Vergrößert die Karte")
    }

    private func tile(_ chainID: String, isSelected: Bool) -> some View {
        StoreBadge(retailer: chainID, size: 26)
            .padding(2)
            .background(Color.white, in: RoundedRectangle(cornerRadius: 7, style: .continuous))
            .overlay {
                RoundedRectangle(cornerRadius: 7, style: .continuous)
                    .strokeBorder(isSelected ? AppColors.action : AppColors.border, lineWidth: isSelected ? 2 : 1)
            }
    }

    /// Vergrößert die Karte auf die Filialen der Gruppe. Liegen sie so dicht, dass auch der kleinste Ausschnitt
    /// sie nicht trennt, wird der Reihe nach eine von ihnen gewählt.
    private func open(_ group: StoreBranchGroup) {
        let target = Self.region(around: group.members.map(\.point))
        if Self.zoomsIn(target, from: visible) {
            withAnimation(.easeInOut(duration: 0.4)) { position = .region(target) }
            return
        }
        let current = selected
        let next = group.members.first { member in
            guard let current else { return true }
            return (member.distanceKM, member.id) > (current.distanceKM, current.id)
        }
        selectedID = (next ?? group.anchor).id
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
            Text(tiles.contains(where: { $0.others > 0 })
                ? "Tippe auf einen Markt, um Anschrift und Entfernung zu sehen. Eine Zahl wie „+3“ steht für weitere Filialen an derselben Stelle; ein Tipp vergrößert die Karte."
                : "Tippe auf einen Markt, um Anschrift und Entfernung zu sehen.")
                .korbloText(13, relativeTo: .footnote)
                .foregroundStyle(AppColors.inkSecondary)
        }
    }

    private func moveCamera() {
        let region = Self.region(center: center, radiusKM: radiusKM)
        // Die Kacheln gelten sofort für den neuen Ausschnitt, nicht erst nach der Kamerafahrt.
        visible = region
        withAnimation(.easeInOut(duration: 0.4)) { position = .region(region) }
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

    /// Kacheln für den Ausschnitt `region` und eine Kartenhöhe in Punkten: Filialen, deren Kacheln sich überdecken
    /// würden, fallen zusammen. Die gewählte Filiale steht immer für sich und liegt obenauf. Filialen weit
    /// außerhalb des Ausschnitts bleiben weg, bis die Karte dorthin geschoben wird.
    static func groups(_ branches: [StoreBranch], in region: MKCoordinateRegion, mapHeight: Double,
                       selectedID: String?) -> [StoreBranchGroup] {
        let latitudeStep = region.span.latitudeDelta * tileSpace / max(mapHeight, 1)
        let longitudeStep = latitudeStep / max(0.2, cos(region.center.latitude * .pi / 180))
        let inView = branches.filter { branch in
            branch.id != selectedID
                && abs(branch.point.latitude - region.center.latitude) <= region.span.latitudeDelta
                && abs(branch.point.longitude - region.center.longitude) <= region.span.longitudeDelta
        }
        var result = NearbyStores.groups(inView, latitudeStep: latitudeStep, longitudeStep: longitudeStep)
        if let selected = branches.first(where: { $0.id == selectedID }) {
            result.append(StoreBranchGroup(anchor: selected, members: [selected]))
        }
        return result
    }

    /// Halbmesser des Mittelpunkts in Metern, sodass er im Ausschnitt `region` etwa `centerDotPoints` Punkte
    /// misst (die Karte rechnet Flächen in Metern).
    static func centerDotMeters(in region: MKCoordinateRegion, mapHeight: Double) -> Double {
        region.span.latitudeDelta * 111_320 * centerDotPoints / max(mapHeight, 1)
    }

    /// Ausschnitt um mehrere Orte mit Rand, nie kleiner als `closestSpan`.
    static func region(around points: [GeoPoint]) -> MKCoordinateRegion {
        let latitudes = points.map(\.latitude)
        let longitudes = points.map(\.longitude)
        let south = latitudes.min() ?? 0
        let north = latitudes.max() ?? 0
        let west = longitudes.min() ?? 0
        let east = longitudes.max() ?? 0
        let middle = CLLocationCoordinate2D(latitude: (south + north) / 2, longitude: (west + east) / 2)
        let stretch = 1 / max(0.2, cos(middle.latitude * .pi / 180))
        return MKCoordinateRegion(center: middle, span: MKCoordinateSpan(
            latitudeDelta: max((north - south) * 2, closestSpan),
            longitudeDelta: max((east - west) * 2, closestSpan * stretch)))
    }

    /// Ob der Ausschnitt `target` die Karte spürbar vergrößert (um mindestens ein Fünftel).
    static func zoomsIn(_ target: MKCoordinateRegion, from current: MKCoordinateRegion) -> Bool {
        let shape = max(current.span.longitudeDelta / max(current.span.latitudeDelta, 1e-9), 1e-9)
        let needed = max(target.span.latitudeDelta, target.span.longitudeDelta / shape)
        return needed < current.span.latitudeDelta * 0.8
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

    /// „4 Filialen: Rewe, Lidl“ für eine Kachel mit Zähler.
    static func spokenText(for group: StoreBranchGroup) -> String {
        var names: [String] = []
        for member in group.members where !names.contains(member.chainName) { names.append(member.chainName) }
        return "\(group.members.count) Filialen: " + names.joined(separator: ", ")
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
