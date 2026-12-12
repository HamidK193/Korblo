import AVFoundation
import PreisfuchsData
import SwiftUI
import UIKit
import Vision
import VisionKit

/// Wofür ein Barcode gescannt wird: Das bestimmt die erlaubten Codes und den Ausweg ohne Kamera.
enum BarcodeScanPurpose: Sendable {
    /// Preis melden: nur GTIN-13, sonst von Hand eingeben.
    case priceReport
    /// Produkt suchen: GTIN-13 und die kurze GTIN-8 (viele Eigenmarken).
    case productSearch

    var symbologies: [VNBarcodeSymbology] {
        switch self {
        case .priceReport: return [.ean13]
        case .productSearch: return [.ean13, .ean8]
        }
    }

    /// Beschriftung des Auswegs, wenn nicht gescannt werden kann.
    var fallbackTitle: String {
        switch self {
        case .priceReport: return "Manuell eingeben"
        case .productSearch: return "Nach Namen suchen"
        }
    }

    func accepts(_ code: String) -> Bool {
        switch self {
        case .priceReport: return PriceReportValidation.isValidGTIN(code)
        case .productSearch: return PriceReportValidation.isValidGTIN(code) || Self.isValidGTIN8(code)
        }
    }

    /// GTIN-8: acht Ziffern mit gültiger Prüfziffer (Gewichte 3 und 1 im Wechsel, von links beginnend mit 3).
    static func isValidGTIN8(_ value: String) -> Bool {
        let digits = Array(value.utf8)
        guard digits.count == 8, digits.allSatisfy({ (48...57).contains($0) }),
              digits.contains(where: { $0 != 48 }) else { return false }
        let sum = digits.prefix(7).enumerated().reduce(0) { sum, item in
            sum + Int(item.element - 48) * (item.offset.isMultiple(of: 2) ? 3 : 1)
        }
        return (10 - sum % 10) % 10 == Int(digits[7] - 48)
    }
}

/// Warum gerade nicht gescannt wird.
private enum BarcodeScanProblem: Equatable {
    case unsupported, denied, cameraUnavailable, scannerFailed, invalidCode

    /// Nach einem ungültigen Code oder einem Abbruch des Scanners lohnt ein neuer Versuch.
    var canRetry: Bool { self == .scannerFailed || self == .invalidCode }

    var title: String {
        self == .invalidCode ? "Kein gültiger Barcode" : "Barcode-Scan nicht verfügbar"
    }

    func message(for purpose: BarcodeScanPurpose) -> String {
        switch (self, purpose) {
        case (.unsupported, .priceReport):
            return "Dieses Gerät unterstützt den Scanner nicht. Bitte gib den Barcode manuell ein."
        case (.unsupported, .productSearch):
            return "Dieses Gerät unterstützt den Scanner nicht. Suche den Artikel über seinen Namen."
        case (.denied, .priceReport):
            return "Kein Kamerazugriff. Du kannst ihn in den iOS-Einstellungen erlauben oder den Barcode manuell eingeben."
        case (.denied, .productSearch):
            return "Kein Kamerazugriff. Du kannst ihn in den iOS-Einstellungen erlauben oder den Artikel über seinen Namen suchen."
        case (.cameraUnavailable, .priceReport):
            return "Die Kamera ist gerade nicht verfügbar. Bitte gib den Barcode manuell ein."
        case (.cameraUnavailable, .productSearch):
            return "Die Kamera ist gerade nicht verfügbar. Suche den Artikel über seinen Namen."
        case (.scannerFailed, .priceReport):
            return "Der Scanner ist gerade nicht verfügbar. Bitte gib die 13 Ziffern manuell ein."
        case (.scannerFailed, .productSearch):
            return "Der Scanner ist gerade nicht verfügbar. Versuche es noch einmal oder suche den Artikel über seinen Namen."
        case (.invalidCode, .priceReport):
            return "Der Barcode ist keine gültige GTIN-13. Bitte gib die 13 Ziffern manuell ein."
        case (.invalidCode, .productSearch):
            return "Das ist kein Strichcode eines Artikels (EAN). Versuche es noch einmal oder suche den Artikel über seinen Namen."
        }
    }
}

/// Barcode für eine Preismeldung scannen (`PriceReportSheet`): schreibt die GTIN-13 ins Formular.
struct BarcodeScannerSheet: View {
    @Binding var gtin: String
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            BarcodeScannerPanel(purpose: .priceReport, onFallback: { dismiss() }, onCode: { value in
                gtin = value
                dismiss()
            })
            .korbloScreen()
            .navigationTitle("Barcode scannen")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Abbrechen") { dismiss() } }
            }
        }
    }
}

/// Kamera-Scanner mit seinen Zuständen: Kamera vorbereiten, scannen, Hinweis mit Ausweg. Ohne eigene
/// Navigationsleiste; Titel und „Abbrechen“ liefert das Blatt (`BarcodeScannerSheet`, `ProductScannerSheet`).
struct BarcodeScannerPanel: View {
    let purpose: BarcodeScanPurpose
    /// Ausweg ohne Kamera („Manuell eingeben“ bzw. „Nach Namen suchen“).
    let onFallback: () -> Void
    /// Ein gültiger Barcode, nur Ziffern.
    let onCode: (String) -> Void
    @Environment(\.openURL) private var openURL
    @State private var isReady = false
    @State private var problem: BarcodeScanProblem? = nil
    /// Zählt die Versuche; jeder neue Versuch bereitet die Kamera neu vor und baut den Scanner neu auf.
    @State private var attempt = 0

    var body: some View {
        Group {
            if let problem {
                problemView(problem)
            } else if isReady {
                BarcodeScannerView(symbologies: purpose.symbologies, onBarcode: { value in
                    if purpose.accepts(value) {
                        onCode(value)
                    } else {
                        isReady = false
                        problem = .invalidCode
                    }
                }, onFailure: {
                    isReady = false
                    problem = .scannerFailed
                })
                .id(attempt)
                .ignoresSafeArea(edges: .bottom)
                .accessibilityLabel("Kamerabild zum Scannen des Barcodes")
            } else {
                ProgressView("Kamera vorbereiten …")
                    .korbloText(14, relativeTo: .subheadline)
                    .foregroundStyle(AppColors.inkSecondary)
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .task(id: attempt) { await prepareCamera() }
    }

    private func problemView(_ problem: BarcodeScanProblem) -> some View {
        ScrollView {
            KorbloEmptyState(problem.title, text: problem.message(for: purpose), systemImage: "barcode.viewfinder") {
                VStack(spacing: Metrics.Space.two) {
                    if problem.canRetry {
                        Button("Erneut scannen") { retry() }
                            .buttonStyle(.korbloPrimaryCompact)
                            .accessibilityIdentifier("scanner.retry")
                    }
                    if problem == .denied {
                        Button("Einstellungen öffnen") { openSettings() }
                            .buttonStyle(.korbloPrimaryCompact)
                            .accessibilityIdentifier("scanner.settings")
                    }
                    Button(purpose.fallbackTitle) { onFallback() }
                        .buttonStyle(.korbloSecondaryCompact)
                        .accessibilityIdentifier("scanner.fallback")
                }
                .padding(.top, Metrics.Space.one)
            }
            .padding(Metrics.page)
        }
    }

    private func retry() {
        problem = nil
        isReady = false
        attempt += 1
    }

    private func openSettings() {
        guard let url = URL(string: UIApplication.openSettingsURLString) else { return }
        openURL(url)
    }

    @MainActor
    private func prepareCamera() async {
        guard DataScannerViewController.isSupported else {
            problem = .unsupported
            return
        }
        let allowed: Bool
        switch AVCaptureDevice.authorizationStatus(for: .video) {
        case .authorized: allowed = true
        case .notDetermined: allowed = await AVCaptureDevice.requestAccess(for: .video)
        default: allowed = false
        }
        guard !Task.isCancelled else { return }
        guard allowed else {
            problem = .denied
            return
        }
        guard DataScannerViewController.isAvailable else {
            problem = .cameraUnavailable
            return
        }
        isReady = true
    }
}

@MainActor
private struct BarcodeScannerView: UIViewControllerRepresentable {
    let symbologies: [VNBarcodeSymbology]
    let onBarcode: (String) -> Void
    let onFailure: () -> Void

    func makeCoordinator() -> Coordinator { Coordinator(onBarcode: onBarcode, onFailure: onFailure) }

    func makeUIViewController(context: Context) -> DataScannerViewController {
        let controller = DataScannerViewController(
            recognizedDataTypes: [.barcode(symbologies: symbologies)],
            qualityLevel: .balanced,
            recognizesMultipleItems: false,
            isHighFrameRateTrackingEnabled: false,
            isPinchToZoomEnabled: true,
            isGuidanceEnabled: true,
            isHighlightingEnabled: true
        )
        controller.delegate = context.coordinator
        return controller
    }

    func updateUIViewController(_ controller: DataScannerViewController, context: Context) {
        // Start after the representable has mounted, without publishing state during an update.
        context.coordinator.start(controller)
    }

    static func dismantleUIViewController(_ controller: DataScannerViewController, coordinator: Coordinator) {
        coordinator.startTask?.cancel()
        controller.stopScanning()
    }

    @MainActor
    final class Coordinator: NSObject, DataScannerViewControllerDelegate {
        let onBarcode: (String) -> Void
        let onFailure: () -> Void
        var startTask: Task<Void, Never>?
        private var didFinish = false

        init(onBarcode: @escaping (String) -> Void, onFailure: @escaping () -> Void) {
            self.onBarcode = onBarcode
            self.onFailure = onFailure
        }

        func start(_ controller: DataScannerViewController) {
            guard startTask == nil else { return }
            startTask = Task { @MainActor [weak self, weak controller] in
                await Task.yield()
                guard !Task.isCancelled, let self, let controller else { return }
                do { try controller.startScanning() }
                catch { self.onFailure() }
            }
        }

        func dataScanner(_ dataScanner: DataScannerViewController, didAdd addedItems: [RecognizedItem], allItems: [RecognizedItem]) {
            for item in addedItems { accept(item, scanner: dataScanner) }
        }

        func dataScanner(_ dataScanner: DataScannerViewController, didTapOn item: RecognizedItem) {
            accept(item, scanner: dataScanner)
        }

        func dataScanner(_ dataScanner: DataScannerViewController,
                         becameUnavailableWithError error: DataScannerViewController.ScanningUnavailable) {
            guard !didFinish else { return }
            didFinish = true
            dataScanner.stopScanning()
            onFailure()
        }

        private func accept(_ item: RecognizedItem, scanner: DataScannerViewController) {
            guard !didFinish, case .barcode(let barcode) = item, let value = barcode.payloadStringValue else { return }
            didFinish = true
            scanner.stopScanning()
            onBarcode(value)
        }
    }
}
