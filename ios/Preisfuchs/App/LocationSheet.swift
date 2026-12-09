import PreisfuchsDomain
import SwiftUI

struct LocationButton: View {
    /// In der Start-Leiste nur die PLZ, damit sie neben der Wortmarke Platz hat.
    var compact = false
    @AppStorage(LocationPreference.postalCodeKey) private var postalCode = ""
    @AppStorage(LocationPreference.radiusKey) private var radiusKM = 10.0
    @State private var showsLocation = false

    private var title: String {
        if postalCode.isEmpty { return compact ? "Standort" : "Standort wählen" }
        return compact ? postalCode : "\(postalCode) · \(Int(radiusKM)) km"
    }

    var body: some View {
        Button { showsLocation = true } label: {
            Label(title, systemImage: "mappin.and.ellipse")
                // Leisten zeigen sonst nur das Symbol; die gewählte PLZ soll sichtbar sein.
                .labelStyle(.titleAndIcon)
                .font(.subheadline.weight(.semibold)).frame(minHeight: 44)
        }
        .accessibilityLabel(postalCode.isEmpty ? "Standort wählen" : "Standort \(postalCode), Umkreis \(Int(radiusKM)) Kilometer")
        .accessibilityIdentifier("location.open")
        .sheet(isPresented: $showsLocation) { LocationSheet() }
    }
}

struct LocationSheet: View {
    @AppStorage(LocationPreference.postalCodeKey) private var savedPostalCode = ""
    @AppStorage(LocationPreference.radiusKey) private var savedRadiusKM = 10.0
    @State private var postalCode = ""
    @State private var radiusKM = 10.0
    @Environment(\.dismiss) private var dismiss

    private var preference: LocationPreference? { LocationPreference(postalCode: postalCode, radiusKM: radiusKM) }

    var body: some View {
        NavigationStack {
            Form {
                Group {
                    KorbloSection("Postleitzahl") {
                        TextField("Genau 5 Ziffern", text: $postalCode)
                            .keyboardType(.numberPad)
                            .textContentType(.postalCode)
                            .accessibilityIdentifier("location.postalCode")
                        if !postalCode.isEmpty && !LocationPreference.isValidPostalCode(postalCode) {
                            Text("Bitte genau 5 Ziffern eingeben.").foregroundStyle(AppColors.accent)
                        }
                    }
                    KorbloSection("Suchradius: \(Int(radiusKM)) km") {
                        Slider(value: $radiusKM, in: 1...100, step: 1)
                            .accessibilityLabel("Suchradius in Kilometern")
                    }
                    Section {
                        Text("Mit Postleitzahl zeigt Korblo nur Preise von Supermarktketten, die eine Filiale in diesem Umkreis haben (Filialen aus OpenStreetMap). Preise gelten je Kette und können je Filiale abweichen. Ohne Postleitzahl (Feld leeren und speichern) siehst du Beobachtungen aus ganz Deutschland. Die Auswahl bleibt auf diesem Gerät.")
                            .font(.footnote).foregroundStyle(AppColors.inkSecondary)
                    }
                }
                .listRowBackground(AppColors.card)
            }
            .korbloScreen()
            .navigationTitle("Standort")
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Abbrechen") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Speichern") {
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
                    .disabled(preference == nil && !postalCode.isEmpty)
                    .accessibilityIdentifier("location.save")
                }
            }
        }
        .onAppear {
            postalCode = savedPostalCode
            radiusKM = savedRadiusKM
        }
        .presentationDetents([.medium, .large])
    }
}
