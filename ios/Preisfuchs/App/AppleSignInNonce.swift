import CryptoKit
import Foundation

/// Nonce für „Mit Apple anmelden“: Apple bekommt den SHA-256-Hash, Supabase den Rohwert und prüft,
/// dass beide zusammengehören. So lässt sich ein abgefangenes Token nicht noch einmal verwenden.
enum AppleSignInNonce {
    /// 32 zufällige Bytes als Hex-Text (der Zufallsgenerator des Systems ist kryptografisch sicher).
    static func random() -> String {
        var generator = SystemRandomNumberGenerator()
        return (0..<32).map { _ in String(format: "%02x", UInt8.random(in: .min ... .max, using: &generator)) }
            .joined()
    }

    /// SHA-256 als Hex-Text in Kleinbuchstaben, wie Apple und Supabase ihn vergleichen.
    static func sha256(_ value: String) -> String {
        SHA256.hash(data: Data(value.utf8)).map { String(format: "%02x", $0) }.joined()
    }
}
