import PreisfuchsDomain
import SwiftUI

/// Butter-Pille mit Stecknadel und „70173 · 5 km“ bzw. „Standort wählen“ wie im Kopf der Android-App
/// (mobile/src/components/home-sections.tsx); öffnet das Standort-Blatt.
struct LocationButton: View {
    /// In Kopfzeilen neben Wortmarke und Glocke: schmalere Innenabstände. Der Text bleibt einzeilig und
    /// schrumpft bei großer Schrift, statt umzubrechen.
    var compact = false
    @AppStorage(LocationPreference.postalCodeKey) private var postalCode = ""
    @AppStorage(LocationPreference.radiusKey) private var radiusKM = LocationPreference.defaultRadiusKM
    @State private var showsLocation = false

    /// Stecknadel als Linie wie in der Android-App (mobile/src/components/map-pin.tsx).
    private static let pin = LineIcon(paths: ["M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z"],
                                      circles: [LineIconCircle(x: 12, y: 10, radius: 2.5)])

    /// Gespeicherte Werte vom früheren Schieber (1–100 km) zählen als nächste Stufe.
    private var shownRadius: Int { Int(LocationPreference.nearestRadius(radiusKM)) }

    private var title: String {
        postalCode.isEmpty ? "Standort wählen" : "\(postalCode) · \(shownRadius) km"
    }

    var body: some View {
        Button { showsLocation = true } label: {
            HStack(spacing: 6) {
                LineIconShape(icon: Self.pin)
                    .stroke(AppColors.ink, style: StrokeStyle(lineWidth: 1.5, lineCap: .round, lineJoin: .round))
                    .frame(width: 18, height: 18)
                    .accessibilityHidden(true)
                Text(title)
                    .korbloText(14, .heavy, relativeTo: .subheadline)
                    .foregroundStyle(AppColors.ink)
                    .lineLimit(1)
                    .minimumScaleFactor(0.75)
            }
        }
        .buttonStyle(LocationPillButtonStyle(horizontalPadding: compact ? Metrics.Inset.compact : Metrics.Inset.chipH))
        .accessibilityLabel(postalCode.isEmpty ? "Standort wählen" : "Standort \(postalCode), Umkreis \(shownRadius) Kilometer")
        .accessibilityHint("Standort und Umkreis ändern")
        .accessibilityIdentifier("location.open")
        .sheet(isPresented: $showsLocation) { LocationSheet() }
    }
}

/// Pille in kräftigem Butter, gedrückt in hellem Butter; mindestens 44 pt hoch.
private struct LocationPillButtonStyle: ButtonStyle {
    let horizontalPadding: CGFloat

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .padding(.horizontal, horizontalPadding)
            .frame(minHeight: Metrics.touch)
            .background(configuration.isPressed ? AppColors.soft : AppColors.butter, in: Capsule())
            .contentShape(Capsule())
    }
}

/// Standort-Blatt wie „Standort & Radius“ der Android-App (mobile/src/app/einstellungen/standort.tsx):
/// Postleitzahl, Umkreis als Chips, darunter die Karte mit den Filialen im Umkreis (sie folgt dem Umkreis
/// sofort, schon vor dem Speichern), „Standort entfernen“ für Beobachtungen aus ganz Deutschland.
struct LocationSheet: View {
    @AppStorage(LocationPreference.postalCodeKey) private var savedPostalCode = ""
    @AppStorage(LocationPreference.radiusKey) private var savedRadiusKM = LocationPreference.defaultRadiusKM
    @State private var postalCode = ""
    @State private var radiusKM = LocationPreference.defaultRadiusKM
    @State private var preview = LocationPreviewModel()
    @Environment(\.dismiss) private var dismiss

    private var preference: LocationPreference? { LocationPreference(postalCode: postalCode, radiusKM: radiusKM) }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: Metrics.Space.five) {
                    Text("Korblo vergleicht die Preise der Supermärkte rund um deine Postleitzahl.")
                        .korbloText(14, relativeTo: .subheadline)
                        .foregroundStyle(AppColors.inkSecondary)
                    KorbloGroup("Postleitzahl") {
                        VStack(alignment: .leading, spacing: Metrics.Space.three) {
                            UseMyLocationButton(postalCode: $postalCode)
                            LocationPostalCodeField(postalCode: $postalCode)
                        }
                        .padding(Metrics.Inset.card)
                    }
                    // Gleiche Stufen wie im Web und in der Android-App: 2, 5, 10, 15 und 25 km.
                    KorbloGroup("Umkreis", footer: LocationTexts.scope) {
                        VStack(alignment: .leading, spacing: Metrics.Space.four) {
                            LocationRadiusChips(radiusKM: $radiusKM)
                            LocationMapPreview(model: preview, radiusKM: radiusKM)
                        }
                        .padding(Metrics.Inset.card)
                    }
                    if !savedPostalCode.isEmpty { removeSection }
                }
                .padding(Metrics.Space.four)
                .frame(maxWidth: 620)
                .frame(maxWidth: .infinity)
            }
            .scrollDismissesKeyboard(.interactively)
            .korbloScreen()
            .navigationTitle("Standort")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Abbrechen") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Speichern") { save() }
                        .disabled(preference == nil && !postalCode.isEmpty)
                        .accessibilityIdentifier("location.save")
                }
            }
        }
        .onAppear {
            postalCode = savedPostalCode
            radiusKM = LocationPreference.nearestRadius(savedRadiusKM)
        }
        // Karte: bei gültiger Postleitzahl laden; ein anderer Umkreis wirkt sofort.
        .task(id: "\(postalCode)|\(radiusKM)") {
            await preview.update(postalCode: postalCode, radiusKM: radiusKM)
        }
        .presentationDetents([.large])
    }

    private var removeSection: some View {
        VStack(alignment: .leading, spacing: Metrics.Space.two) {
            Button("Standort entfernen") {
                savedPostalCode = ""
                dismiss()
            }
            .buttonStyle(.korbloSecondary)
            .accessibilityIdentifier("location.clear")
            Text("Ohne Standort siehst du Beobachtungen aus ganz Deutschland.")
                .korbloText(12, relativeTo: .caption)
                .foregroundStyle(AppColors.inkSecondary)
                .padding(.horizontal, Metrics.Space.one)
        }
    }

    private func save() {
        // Leeres Feld entfernt die PLZ: wieder Beobachtungen aus ganz Deutschland.
        if postalCode.isEmpty {
            savedPostalCode = ""
        } else {
            guard let preference else { return }
            savedPostalCode = preference.postalCode
            savedRadiusKM = preference.radiusKM
        }
        dismiss()
    }
}

/// Erklärtexte zum Standort, gemeinsam für das Blatt und die Einführung.
enum LocationTexts {
    static let scope = "Mit Postleitzahl zeigt Korblo nur Preise von Supermarktketten, die eine Filiale in diesem Umkreis haben (Filialen aus OpenStreetMap). Preise gelten je Kette und können je Filiale abweichen. Ohne Postleitzahl siehst du Beobachtungen aus ganz Deutschland. Die Auswahl bleibt auf diesem Gerät."
    static let privacy = "Postleitzahl und Umkreis werden nur auf diesem Gerät gespeichert. Für die Suche nach Märkten gehen sie an den Korblo-Server; kennt er die Postleitzahl nicht, rechnet der Ortsdienst deines iPhones sie um. „Meinen Standort verwenden“ fragt deinen ungefähren Standort einmal ab; Apple rechnet ihn in die Postleitzahl um, Korblo bekommt nur die Postleitzahl. In deinem Konto wird nichts davon gespeichert."
    static let invalidPostalCode = "Bitte genau 5 Ziffern eingeben."
    /// Unter „Meinen Standort verwenden“. Apple nennt für den ungefähren Standort keine feste Zahl, deshalb
    /// „einige Kilometer“ statt „1–3 km“ wie auf der Website.
    static let approximate = "Nur ungefähr, auf einige Kilometer genau. Korblo bekommt nur die Postleitzahl."
    static let locationDenied = "Kein Problem: Gib einfach deine Postleitzahl ein. Die Freigabe kannst du später in den Einstellungen deines iPhones unter „Korblo“ erteilen."
    static let locationUnavailable = "Dein Standort ließ sich gerade nicht ermitteln. Gib bitte deine Postleitzahl ein."

    /// Hinweis unter dem Knopf nach einem Versuch; nil, wenn die Postleitzahl gefunden wurde.
    static func message(for result: ApproximateLocationResult) -> String? {
        switch result {
        case .postalCode: nil
        case .denied: locationDenied
        case .unavailable: locationUnavailable
        }
    }
}

/// Feld für die Postleitzahl mit Prüfung (genau 5 Ziffern, `LocationPreference.isValidPostalCode`).
/// Standort-Blatt und Einführung nutzen dasselbe Feld. Die Eingabe wird nicht gekürzt: Eine sechste Ziffer
/// bleibt stehen und gilt als ungültig, bis sie gelöscht ist.
struct LocationPostalCodeField: View {
    @Binding var postalCode: String

    private var showsError: Bool { !postalCode.isEmpty && !LocationPreference.isValidPostalCode(postalCode) }

    var body: some View {
        VStack(alignment: .leading, spacing: Metrics.Space.two) {
            TextField("Postleitzahl", text: $postalCode, prompt: Text("PLZ, z. B. 70173"))
                .keyboardType(.numberPad)
                .textContentType(.postalCode)
                .accessibilityIdentifier("location.postalCode")
                .korbloText(16)
                .foregroundStyle(AppColors.ink)
                .padding(.horizontal, Metrics.Inset.card)
                .frame(minHeight: 50)
                .background(AppColors.card, in: RoundedRectangle(cornerRadius: Metrics.Radius.medium, style: .continuous))
                .overlay {
                    RoundedRectangle(cornerRadius: Metrics.Radius.medium, style: .continuous)
                        .strokeBorder(showsError ? AppColors.danger : AppColors.border, lineWidth: 1)
                        .allowsHitTesting(false)
                }
            if showsError {
                Text(LocationTexts.invalidPostalCode)
                    .korbloText(13, relativeTo: .footnote)
                    .foregroundStyle(AppColors.danger)
            }
        }
    }
}

/// Umkreis als Chips mit den Stufen aus `LocationPreference.radiusOptions`. Passen nicht alle in eine Zeile
/// (schmales Gerät, große Schrift), stehen sie in zwei Zeilen.
struct LocationRadiusChips: View {
    @Binding var radiusKM: Double

    private var options: [Double] { LocationPreference.radiusOptions }

    var body: some View {
        ViewThatFits(in: .horizontal) {
            HStack(spacing: 6) { chips(options) }
            VStack(alignment: .leading, spacing: 6) {
                HStack(spacing: 6) { chips(Array(options.prefix(3))) }
                HStack(spacing: 6) { chips(Array(options.dropFirst(3))) }
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .accessibilityElement(children: .contain)
        .accessibilityLabel("Umkreis")
        .accessibilityIdentifier("location.radius")
    }

    private func chips(_ values: [Double]) -> some View {
        ForEach(values, id: \.self) { value in
            KorbloChip(label: "\(Int(value)) km", selected: value == radiusKM) { radiusKM = value }
                .accessibilityLabel("\(Int(value)) Kilometer")
                .accessibilityIdentifier("location.radius.\(Int(value))")
        }
    }
}
