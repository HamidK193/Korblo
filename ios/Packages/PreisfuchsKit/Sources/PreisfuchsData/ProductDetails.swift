import Foundation

/// Produktinfos aus Open Food Facts (ODbL 1.0) für Barcode-Artikel: Bezeichnung, Nutri-Score, Siegel, Nährwerte,
/// Zutaten, Allergene und Spuren (`off_products`, gefüllt von backend/jobs/off_details_agent.py). Gleiche
/// Übersetzungen wie web/src/productInfo.ts und mobile/src/lib/prices.ts. Angaben ohne Gewähr.
public struct ProductDetails: Equatable, Sendable {
    public struct NutritionRow: Equatable, Sendable, Identifiable {
        public let label: String
        public let value: String
        public let indented: Bool
        public var id: String { label }
    }

    public let gtin: String
    public let genericName: String?
    public let nutriScore: String?
    public let labels: [String]
    public let nutrition: [NutritionRow]
    public let ingredients: String?
    public let allergens: [String]
    public let traces: [String]

    public var isEmpty: Bool {
        genericName == nil && nutriScore == nil && labels.isEmpty && nutrition.isEmpty && ingredients == nil
            && allergens.isEmpty && traces.isEmpty
    }

    /// Zeile aus `off_products`; mit einem einfachen JSONDecoder() lesen (feste Schlüssel, Nährwert-Schlüssel
    /// wie „energy-kcal_100g“ dürfen nicht umgewandelt werden).
    public struct Row: Decodable, Sendable {
        public static let selectColumns =
            "gtin,nutriscore_grade,nutriments,labels_tags,allergens_tags,traces_tags,ingredients_text,generic_name"
        public let gtin: String
        public let nutriscoreGrade: String?
        public let nutriments: [String: Double]?
        public let labelsTags: [String]?
        public let allergensTags: [String]?
        public let tracesTags: [String]?
        public let ingredientsText: String?
        public let genericName: String?

        private enum CodingKeys: String, CodingKey {
            case gtin, nutriments
            case nutriscoreGrade = "nutriscore_grade"
            case labelsTags = "labels_tags"
            case allergensTags = "allergens_tags"
            case tracesTags = "traces_tags"
            case ingredientsText = "ingredients_text"
            case genericName = "generic_name"
        }

        public init(from decoder: any Decoder) throws {
            let container = try decoder.container(keyedBy: CodingKeys.self)
            gtin = try container.decode(String.self, forKey: .gtin)
            nutriscoreGrade = try container.decodeIfPresent(String.self, forKey: .nutriscoreGrade)
            nutriments = try? container.decodeIfPresent([String: Double].self, forKey: .nutriments)
            labelsTags = try container.decodeIfPresent([String].self, forKey: .labelsTags)
            allergensTags = try container.decodeIfPresent([String].self, forKey: .allergensTags)
            tracesTags = try container.decodeIfPresent([String].self, forKey: .tracesTags)
            ingredientsText = try container.decodeIfPresent(String.self, forKey: .ingredientsText)
            genericName = try container.decodeIfPresent(String.self, forKey: .genericName)
        }
    }

    static let labelNames: [String: String] = [
        "en:vegan": "Vegan", "en:vegetarian": "Vegetarisch", "en:organic": "Bio", "en:eu-organic": "Bio",
        "en:no-gmos": "Ohne Gentechnik", "en:no-lactose": "Laktosefrei", "en:gluten-free": "Glutenfrei",
        "en:fair-trade": "Fairtrade", "en:fairtrade-international": "Fairtrade",
    ]

    /// Die 14 Hauptallergene der EU (LMIV Anhang II) in den Bezeichnungen von Open Food Facts.
    static let allergenNames: [String: String] = [
        "en:gluten": "Gluten", "en:crustaceans": "Krebstiere", "en:eggs": "Eier", "en:fish": "Fisch",
        "en:peanuts": "Erdnüsse", "en:soybeans": "Soja", "en:milk": "Milch", "en:nuts": "Schalenfrüchte",
        "en:celery": "Sellerie", "en:mustard": "Senf", "en:sesame-seeds": "Sesam",
        "en:sulphur-dioxide-and-sulphites": "Schwefeldioxid und Sulfite", "en:lupin": "Lupinen",
        "en:molluscs": "Weichtiere",
    ]

    private static let nutrients: [(key: String, label: String, unit: String, indented: Bool)] = [
        ("energy-kcal_100g", "Energie", "kcal", false),
        ("fat_100g", "Fett", "g", false),
        ("saturated-fat_100g", "davon gesättigte Fettsäuren", "g", true),
        ("carbohydrates_100g", "Kohlenhydrate", "g", false),
        ("sugars_100g", "davon Zucker", "g", true),
        ("fiber_100g", "Ballaststoffe", "g", false),
        ("proteins_100g", "Eiweiß", "g", false),
        ("salt_100g", "Salz", "g", false),
    ]

    public init(row: Row) {
        gtin = row.gtin
        genericName = Self.text(row.genericName)
        let grade = row.nutriscoreGrade?.uppercased() ?? ""
        nutriScore = ["A", "B", "C", "D", "E"].contains(grade) ? grade : nil
        labels = Self.mapped(row.labelsTags, Self.labelNames)
        let values = row.nutriments ?? [:]
        nutrition = Self.nutrients.compactMap { nutrient in
            guard let value = values[nutrient.key], value.isFinite, value >= 0 else { return nil }
            return NutritionRow(label: nutrient.label, value: Self.format(value, unit: nutrient.unit,
                                                                          salt: nutrient.label == "Salz"),
                                indented: nutrient.indented)
        }
        ingredients = Self.text(row.ingredientsText)
        allergens = Self.mapped(row.allergensTags, Self.allergenNames)
        traces = Self.mapped(row.tracesTags, Self.allergenNames)
    }

    private static func text(_ value: String?) -> String? {
        guard let trimmed = value?.trimmingCharacters(in: .whitespacesAndNewlines), !trimmed.isEmpty else { return nil }
        return trimmed
    }

    private static func mapped(_ tags: [String]?, _ names: [String: String]) -> [String] {
        var seen = Set<String>()
        return (tags ?? []).compactMap { names[$0] }.filter { seen.insert($0).inserted }
    }

    /// „539 kcal“, „30,5 g“; Salz wie auf der Packung mit zwei Nachkommastellen („0,25 g“).
    static func format(_ value: Double, unit: String, salt: Bool) -> String {
        if unit == "kcal" { return "\(Int(value.rounded()))\u{00a0}kcal" }
        let formatter = NumberFormatter()
        formatter.locale = Locale(identifier: "de_DE")
        formatter.minimumFractionDigits = 0
        formatter.maximumFractionDigits = salt ? 2 : 1
        return "\(formatter.string(from: NSNumber(value: value)) ?? String(value))\u{00a0}\(unit)"
    }
}

public extension ArticleSearchService {
    private struct GTINRow: Decodable { let gtin: String? }

    /// Produktinfos zu einem Katalogartikel: erst dessen Barcode, dann die Zeile aus `off_products`.
    /// nil ohne Barcode oder ohne brauchbare Angaben.
    func productDetails(articleID: UUID) async throws -> ProductDetails? {
        let decoder = PriceDecoding.makeDecoder()
        let articleData = try await perform(try request(path: "rest/v1/public_catalog_articles", query: [
            URLQueryItem(name: "select", value: "gtin"),
            URLQueryItem(name: "article_id", value: "eq.\(articleID.uuidString.lowercased())"),
            URLQueryItem(name: "limit", value: "1"),
        ]))
        guard let gtin = try decoder.decode([GTINRow].self, from: articleData).first?.gtin,
              !gtin.isEmpty, gtin.allSatisfy(\.isNumber) else { return nil }
        try Task.checkCancellation()
        let detailData = try await perform(try request(path: "rest/v1/off_products", query: [
            URLQueryItem(name: "select", value: ProductDetails.Row.selectColumns),
            URLQueryItem(name: "gtin", value: "eq.\(gtin)"),
            URLQueryItem(name: "limit", value: "1"),
        ]))
        guard let row = try JSONDecoder().decode([ProductDetails.Row].self, from: detailData).first else { return nil }
        let details = ProductDetails(row: row)
        return details.isEmpty ? nil : details
    }
}
