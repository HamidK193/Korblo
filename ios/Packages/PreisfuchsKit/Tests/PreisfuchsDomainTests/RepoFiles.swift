import Foundation

/// Dateien aus dem Repo (z. B. `data/chains.json`), die Web, Android und iPhone gemeinsam prüfen.
/// Der Pfad ergibt sich aus dieser Datei: …/ios/Packages/PreisfuchsKit/Tests/PreisfuchsDomainTests/RepoFiles.swift.
enum RepoFiles {
    static func data(_ path: String) throws -> Data {
        var root = URL(fileURLWithPath: #filePath)
        for _ in 0..<6 { root.deleteLastPathComponent() }
        return try Data(contentsOf: root.appendingPathComponent(path))
    }
}
