import Foundation

// Gruppen („Haushalte“) für gemeinsame Körbe, wie Android (mobile/src/lib/family.ts) und Web
// (web/src/GroupSharing.tsx). Schema: supabase/migrations/…_households_and_shared_lists.sql, …_personal_lists.sql,
// …_household_email_invites.sql und …_plus_limits.sql. Der persönliche Haushalt (kind 'privat') ist nie eine Gruppe.

/// Gruppe aus `public.households`.
public struct Household: Decodable, Equatable, Identifiable, Sendable {
    public let id: UUID
    public let name: String
    public let kind: String
    public let emoji: String

    public init(id: UUID, name: String, kind: String = "familie", emoji: String = "🏠") {
        self.id = id
        self.name = name
        self.kind = kind
        self.emoji = emoji
    }

    /// Persönlicher Haushalt („Meine Körbe“): eigene Körbe im Konto, nie einladbar.
    public var isPersonal: Bool { kind == "privat" }

    /// „Familie“, „WG“, „Freunde“ wie in der Android-App.
    public var kindLabel: String {
        switch kind {
        case "wg": "WG"
        case "freunde": "Freunde"
        case "privat": "Meine Körbe"
        default: "Familie"
        }
    }
}

/// Mitglied aus `public.household_members`; RLS zeigt nur Mitglieder eigener Gruppen.
public struct HouseholdMember: Decodable, Equatable, Sendable {
    public let householdID: UUID
    public let userID: UUID
    public let displayName: String
    public let role: String

    public init(householdID: UUID, userID: UUID, displayName: String, role: String = "mitglied") {
        self.householdID = householdID
        self.userID = userID
        self.displayName = displayName
        self.role = role
    }

    public var isAdmin: Bool { role == "admin" }

    enum CodingKeys: String, CodingKey {
        case householdID = "household_id", userID = "user_id", displayName = "display_name", role
    }
}

/// Grenzen je Gruppe aus `public.my_household_limits()`: ohne Plus 2 Personen und 1 gemeinsamer Korb; nur der
/// älteste Korb (`liveListID`) bleibt änderbar.
public struct HouseholdLimit: Decodable, Equatable, Sendable {
    public let householdID: UUID
    public let reportedPlus: Bool?
    public var plus: Bool { reportedPlus ?? false }
    public let members: Int
    public let memberLimit: Int
    public let lists: Int
    public let listLimit: Int?
    public let liveListID: UUID?

    public init(householdID: UUID, plus: Bool, members: Int, memberLimit: Int, lists: Int, listLimit: Int?,
                liveListID: UUID?) {
        self.householdID = householdID
        self.reportedPlus = plus
        self.members = members
        self.memberLimit = memberLimit
        self.lists = lists
        self.listLimit = listLimit
        self.liveListID = liveListID
    }

    enum CodingKeys: String, CodingKey {
        case householdID = "household_id", plus, members, memberLimit = "member_limit", lists,
             listLimit = "list_limit", liveListID = "live_list_id"
    }

    public init(from decoder: Decoder) throws {
        let values = try decoder.container(keyedBy: CodingKeys.self)
        householdID = try values.decode(UUID.self, forKey: .householdID)
        reportedPlus = try values.decodeIfPresent(Bool.self, forKey: .plus)
        // bigint kommt als Zahl, zur Sicherheit auch als Text.
        func count(_ key: CodingKeys) throws -> Int? {
            try values.decodeIfPresent(FlexibleNumber.self, forKey: key).map { NSDecimalNumber(decimal: $0.value).intValue }
        }
        members = try count(.members) ?? 0
        memberLimit = try count(.memberLimit) ?? 2
        lists = try count(.lists) ?? 0
        listLimit = try count(.listLimit)
        liveListID = try values.decodeIfPresent(UUID.self, forKey: .liveListID)
    }
}

/// Vorschau einer Einladung (`preview_household_invite`), bevor man beitritt.
public struct InvitePreview: Equatable, Sendable {
    public let householdID: UUID
    public let name: String
    public let kind: String
    public let emoji: String
    public let memberCount: Int

    public init(householdID: UUID, name: String, kind: String, emoji: String, memberCount: Int) {
        self.householdID = householdID
        self.name = name
        self.kind = kind
        self.emoji = emoji
        self.memberCount = memberCount
    }
}

/// Gruppen des Kontos mit Mitgliedern und Grenzen (ohne den persönlichen Haushalt).
public struct GroupOverview: Equatable, Sendable {
    public var households: [Household]
    public var members: [HouseholdMember]
    public var limits: [UUID: HouseholdLimit]

    public init(households: [Household] = [], members: [HouseholdMember] = [], limits: [UUID: HouseholdLimit] = [:]) {
        self.households = households.filter { !$0.isPersonal }
        let groupIDs = Set(self.households.map(\.id))
        self.members = members.filter { groupIDs.contains($0.householdID) }
        self.limits = limits
    }

    public static let empty = GroupOverview()

    public func group(_ id: UUID) -> Household? { households.first { $0.id == id } }

    public func members(of householdID: UUID) -> [HouseholdMember] {
        members.filter { $0.householdID == householdID }
    }

    /// Andere Personen einer Gruppe in Beitrittsreihenfolge (ohne `me`).
    public func partners(in householdID: UUID, excluding me: UUID?) -> [HouseholdMember] {
        members(of: householdID).filter { $0.userID != me }
    }

    /// Anzeigename einer Person in dieser Gruppe.
    public func displayName(of userID: UUID, in householdID: UUID) -> String? {
        members.first { $0.householdID == householdID && $0.userID == userID }?.displayName
    }

    /// Gruppen ohne Plus mit ihrem einzigen änderbaren Korb (Gruppe → Live-Korb); andere Körbe dort sind nur lesbar.
    public var restrictedLiveLists: [UUID: UUID] {
        limits.reduce(into: [:]) { result, entry in
            if !entry.value.plus, let live = entry.value.liveListID { result[entry.key] = live }
        }
    }

    /// Ob die Gruppe voll ist (ohne Plus 2, mit Plus 6 Personen); ohne bekannte Grenze gilt 6.
    public func isFull(_ householdID: UUID) -> Bool {
        members(of: householdID).count >= (limits[householdID]?.memberLimit ?? 6)
    }
}

/// Fehler beim Gruppen-Abgleich, Texte wie in der Android-App (`familyErrorText`).
public enum GroupFailure: Error, Equatable, Sendable {
    case loginRequired, network, plusRequired, tooManyGroups, invalidCode, householdFull, server

    public var userMessage: String {
        switch self {
        case .loginRequired: "Bitte melde dich zuerst an."
        case .network: "Keine Verbindung. Versuch es gleich noch einmal."
        case .plusRequired: "Dafür brauchst du Korblo Plus. Kostenlos sind 1 Gruppe mit 2 Personen und 1 gemeinsamer Korb."
        case .tooManyGroups: "Mit Plus kannst du in bis zu 3 Gruppen sein."
        case .invalidCode: "Der Code ist ungültig oder abgelaufen."
        case .householdFull: "Diese Gruppe hat schon 6 Mitglieder."
        case .server: "Das hat nicht geklappt. Versuch es gleich noch einmal."
        }
    }

    /// Die App verlinkt dann auf die Plus-Seite.
    public var showsPlusLink: Bool { self == .plusRequired }

    /// PostgREST-Fehler (`message` aus `raise exception`, Code, HTTP-Status) → Fehler der App.
    public static func failure(message: String, code: String? = nil, status: Int) -> GroupFailure {
        let text = message.lowercased()
        if text.contains("plus_required") { return .plusRequired }
        if text.contains("too many groups") { return .tooManyGroups }
        if text.contains("invalid or expired code") || text.contains("cannot be joined") { return .invalidCode }
        if text.contains("household full") { return .householdFull }
        if text.contains("not authenticated") || text.contains("jwt") || status == 401 || status == 403
            || code == "42501" {
            return .loginRequired
        }
        return .server
    }
}

/// Einladungslink und -code. Die native App akzeptiert auch alte Links zur Web-App.
public enum GroupInvite {
    public static let baseURL = "https://korblo.de/einladung/"
    public static let parameter = "einladung"
    public static let codeLength = 8

    public static func link(code: String) -> URL? {
        let clean = self.code(from: code)
        guard isComplete(clean) else { return nil }
        return URL(string: "\(baseURL)?\(parameter)=\(clean)")
    }

    /// Text für das Teilen des Systems. Der Code gilt 7 Tage (`household_invites.expires_at`).
    public static func message(groupName: String, code: String) -> String {
        let clean = self.code(from: code)
        let link = self.link(code: clean)?.absoluteString ?? baseURL
        return "Komm in unsere Korblo-Gruppe „\(groupName)“! Dann haben wir dieselben Körbe.\n\(link)\n"
            + "Oder in der Korblo-App im Profil unter „Gemeinsam einkaufen“ den Code \(clean) eingeben (7 Tage gültig)."
    }

    /// Automatisch beitreten lässt sich nur über einen gültigen Korblo-Link mit genau einem Code.
    public static func universalLinkCode(_ url: URL) -> String? {
        guard url.absoluteString.lowercased().hasPrefix("https://korblo.de/"),
              let components = URLComponents(url: url, resolvingAgainstBaseURL: false),
              components.fragment == nil,
              ["/einladung/", "/app/"].contains(components.percentEncodedPath),
              let query = components.percentEncodedQuery, query.hasPrefix("\(parameter)=") else { return nil }
        let rawCode = query.dropFirst(parameter.count + 1)
        guard rawCode.utf8.count == codeLength,
              rawCode.utf8.allSatisfy({ (65...90).contains($0) || (97...122).contains($0) || (48...57).contains($0) })
        else { return nil }
        return rawCode.uppercased()
    }

    /// Code aus einer Eingabe: der Code selbst („abcd-2345“) oder ein eingefügter Einladungslink. Großbuchstaben,
    /// nur A–Z und 0–9, höchstens 8 Zeichen.
    public static func code(from input: String) -> String {
        var text = input.trimmingCharacters(in: .whitespacesAndNewlines)
        if text.contains("\(parameter)="), let components = URLComponents(string: text),
           let value = components.queryItems?.first(where: { $0.name == parameter })?.value {
            text = value
        }
        let allowed = text.uppercased().unicodeScalars.filter { scalar in
            ("A"..."Z").contains(scalar) || ("0"..."9").contains(scalar)
        }
        return String(String(allowed).prefix(codeLength))
    }

    public static func isComplete(_ code: String) -> Bool { code.count == codeLength }
}

/// Werte für die Gruppe, die beim ersten „Gemeinsam bearbeiten“ ohne Abfrage entsteht (docs/UX_V3_EINFACH.md).
public enum GroupDefaults {
    public static let householdName = "Mein Haushalt"
    public static let kind = "familie"
    public static let emoji = "🏠"

    /// Vorschlag für den eigenen Namen in der Gruppe: der Teil vor dem @, höchstens 30 Zeichen. Weitergeleitete
    /// Apple-Adressen („Meine E-Mail-Adresse verbergen“) ergeben keinen lesbaren Namen: dann „Ich“.
    public static func displayName(email: String?) -> String {
        guard let email, let at = email.firstIndex(of: "@"),
              !email[email.index(after: at)...].lowercased().hasSuffix("privaterelay.appleid.com") else { return "Ich" }
        let name = email[..<at].trimmingCharacters(in: .whitespacesAndNewlines)
        return name.isEmpty ? "Ich" : String(name.prefix(30))
    }
}

/// Gruppen-Aufrufe mit dem Token des angemeldeten Nutzers.
public protocol GroupServicing: Sendable {
    /// Gruppen, Mitglieder und Grenzen (ohne persönlichen Haushalt).
    func overview() async throws -> GroupOverview
    /// `create_household`: neue Gruppe, man selbst als Admin. Ohne Plus nur eine Gruppe.
    func createGroup(name: String, displayName: String) async throws -> UUID
    /// `create_household_invite`: Code für 7 Tage. Ohne Plus nur bis 2 Personen.
    func createInvite(householdID: UUID) async throws -> String
    /// `preview_household_invite`; nil bei unbekanntem oder abgelaufenem Code.
    func previewInvite(code: String) async throws -> InvitePreview?
    /// `join_household` → ID der Gruppe.
    func join(code: String, displayName: String) async throws -> UUID
    /// `leave_household`: Die letzte Person löscht die Gruppe mit ihren Körben.
    func leave(householdID: UUID) async throws
    /// Eigenen Namen in der Gruppe ändern (Spaltenrecht `display_name`).
    func rename(householdID: UUID, userID: UUID, displayName: String) async throws
}
