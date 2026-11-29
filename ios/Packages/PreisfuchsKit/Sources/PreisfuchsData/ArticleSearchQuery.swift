import Foundation

/// Synonym groups can be supplied by a bundled client catalog. The iOS app does
/// not currently bundle data/synonyms; no second dictionary is hardcoded here.
public struct ArticleSearchQuery: Sendable {
    private let synonymGroups: [[String]]

    public init(synonymGroups: [[String]] = []) {
        self.synonymGroups = synonymGroups
    }

    public func build(_ input: String) -> String? {
        let query = input.trimmingCharacters(in: .whitespacesAndNewlines)
        // Match the RPC contract: do not silently truncate the user's query.
        guard (2...80).contains(query.unicodeScalars.count) else { return nil }
        let normalized = Self.normalized(query)
        let synonyms = synonymGroups.filter { group in
            group.contains { Self.normalized($0) == normalized }
        }.flatMap { $0 }
        guard !synonyms.isEmpty else { return query }
        let first = Self.term(query)
        guard first.unicodeScalars.count <= 80 else { return query }
        var result = first
        var seen: Set<String> = [normalized]
        for synonym in synonyms {
            let clean = synonym.trimmingCharacters(in: .whitespacesAndNewlines)
            guard !clean.isEmpty, seen.insert(Self.normalized(clean)).inserted else { continue }
            let candidate = result + " OR " + Self.term(clean)
            if candidate.unicodeScalars.count <= 80 { result = candidate }
        }
        return result
    }

    private static func term(_ value: String) -> String {
        // Websearch phrases have no backslash escaping; strip embedded quotes.
        let clean = value.replacingOccurrences(of: "\"", with: " ")
            .split(whereSeparator: { $0.isWhitespace }).joined(separator: " ")
        return clean.contains(" ") ? "\"\(clean)\"" : clean
    }

    private static func normalized(_ value: String) -> String {
        value.folding(options: [.caseInsensitive, .diacriticInsensitive], locale: Locale(identifier: "de_DE"))
            .split(whereSeparator: { $0.isWhitespace }).joined(separator: " ").lowercased()
    }
}
