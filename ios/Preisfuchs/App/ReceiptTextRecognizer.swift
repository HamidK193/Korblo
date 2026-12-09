import Foundation
import PreisfuchsData
import PreisfuchsDomain
import UIKit
import Vision

/// Bon-Foto nach der Texterkennung: verkleinertes JPEG als Beleg und erkannte Zeilen.
struct PreparedReceiptPhoto: Sendable {
    let jpeg: Data
    let lines: [String]
}

enum ReceiptPhotoError: Error {
    case unreadable
}

/// Texterkennung auf dem Gerät mit Apple Vision; der Text verlässt das iPhone erst bei „Bon prüfen“.
/// Läuft synchron und gehört darum in `Task.detached`.
enum ReceiptTextRecognizer {
    /// Lange Bons: mehrere Seiten des Dokumentscanners werden untereinander zu einem Bild.
    static let maxPages = 3
    private static let maxWidth: CGFloat = 2000
    private static let maxHeight: CGFloat = 6000

    static func prepare(pages: [Data]) throws -> PreparedReceiptPhoto {
        let images = pages.prefix(maxPages).compactMap { UIImage(data: $0) }
            .filter { $0.size.width > 0 && $0.size.height > 0 }
        guard !images.isEmpty else { throw ReceiptPhotoError.unreadable }
        let upright = stitch(images)
        guard let cgImage = upright.cgImage else { throw ReceiptPhotoError.unreadable }
        let lines = try recognizeLines(in: cgImage)
        guard let jpeg = jpeg(from: upright) else { throw ReceiptPhotoError.unreadable }
        return PreparedReceiptPhoto(jpeg: jpeg, lines: lines)
    }

    /// Zeichnet die Seiten aufrecht (EXIF-Drehung eingerechnet) und gleich breit untereinander.
    private static func stitch(_ images: [UIImage]) -> UIImage {
        let naturalWidth = min(maxWidth, images.map(\.size.width).max() ?? maxWidth)
        let naturalHeights = images.map { (naturalWidth * $0.size.height / $0.size.width).rounded() }
        let total = naturalHeights.reduce(0, +)
        let scale = total > maxHeight ? maxHeight / total : 1
        let width = (naturalWidth * scale).rounded()
        let heights = naturalHeights.map { ($0 * scale).rounded() }
        let format = UIGraphicsImageRendererFormat()
        format.scale = 1
        format.opaque = true
        let size = CGSize(width: max(1, width), height: max(1, heights.reduce(0, +)))
        return UIGraphicsImageRenderer(size: size, format: format).image { context in
            UIColor.white.setFill()
            context.fill(CGRect(origin: .zero, size: size))
            var y: CGFloat = 0
            for (image, height) in zip(images, heights) {
                image.draw(in: CGRect(x: 0, y: y, width: size.width, height: height))
                y += height
            }
        }
    }

    private static func recognizeLines(in image: CGImage) throws -> [String] {
        let request = VNRecognizeTextRequest()
        request.recognitionLevel = .accurate
        request.recognitionLanguages = ["de-DE"]
        // Keine Autokorrektur: sie „verbessert“ Preise und Bon-Kürzel.
        request.usesLanguageCorrection = false
        let handler = VNImageRequestHandler(cgImage: image, orientation: .up, options: [:])
        try handler.perform([request])
        let words = (request.results ?? []).compactMap { observation -> ReceiptOCRWord? in
            guard let text = observation.topCandidates(1).first?.string else { return nil }
            // Vision: normiert 0…1, Ursprung unten links → oben links.
            let box = observation.boundingBox
            return ReceiptOCRWord(text: text, x: Double(box.minX), y: Double(1 - box.maxY),
                                  width: Double(box.width), height: Double(box.height))
        }
        return ReceiptLineGrouper.group(words)
    }

    /// JPEG unter 3 MB; ohne Ortsdaten, weil neu gezeichnet.
    private static func jpeg(from image: UIImage) -> Data? {
        var current = image
        for _ in 0..<3 {
            for quality in [0.75, 0.6, 0.45] as [CGFloat] {
                if let data = current.jpegData(compressionQuality: quality), data.count <= ReceiptValidation.maxPhotoBytes {
                    return data
                }
            }
            let size = CGSize(width: (current.size.width * 0.75).rounded(), height: (current.size.height * 0.75).rounded())
            let format = UIGraphicsImageRendererFormat()
            format.scale = 1
            format.opaque = true
            let source = current
            current = UIGraphicsImageRenderer(size: size, format: format).image { _ in
                source.draw(in: CGRect(origin: .zero, size: size))
            }
        }
        return nil
    }
}
