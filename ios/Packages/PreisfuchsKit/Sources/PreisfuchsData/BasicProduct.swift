import Foundation
import PreisfuchsDomain

/// Basics als normale Produkte: Ein Produkttyp („Butter · 250 g“) wird ein Artikel mit Bild,
/// Kategorie und je Standard-Supermarktkette dem günstigsten passenden Angebot als Preis, damit er
/// aussieht wie jedes andere Produkt und auf die Liste kann (wie mobile/src/lib/basket-prices.ts
/// und web/src/basicProducts.ts). Die Produkt-ID ist der Typ (z. B. `butter_250`).
public enum BasicProduct {
    /// Kennzeichen im `imageURL` eines Basic-Produkts („korblo-basic:butter_250“). Die App zeigt dafür
    /// das KI-Bild des Typs aus der Datenbank (`basic_images`) oder die Schrift-Kachel. Anders als ein Dateipfad bleibt das
    /// Kennzeichen in gespeicherten Listen über App-Updates gültig.
    public static let imageScheme = "korblo-basic"

    public static func imageURL(for basicType: String) -> URL? {
        URL(string: "\(imageScheme):\(basicType)")
    }

    /// Typ aus einem Kennzeichen von `imageURL(for:)`, sonst nil (z. B. bei Open-Food-Facts-Bildern).
    public static func basicType(fromImageURL url: URL?) -> String? {
        let prefix = "\(imageScheme):"
        guard let value = url?.absoluteString, value.hasPrefix(prefix) else { return nil }
        let type = String(value.dropFirst(prefix.count))
        return type.isEmpty ? nil : type
    }

    /// Typ, wenn das Produkt ein Basic ist, sonst nil.
    public static func basicType(of product: GroceryProduct) -> String? {
        basicType(fromImageURL: product.imageURL)
    }

    public static func isBasic(_ product: GroceryProduct) -> Bool {
        basicType(of: product) != nil
    }

    /// „Nudeln Hartweizen · 500 g“ → „Nudeln Hartweizen“, „Bananen (je kg)“ → „Bananen“.
    public static func typeName(_ basicName: String) -> String {
        let fallback = basicName.trimmingCharacters(in: .whitespacesAndNewlines)
        var name = (basicName.components(separatedBy: " · ").first ?? basicName)
            .trimmingCharacters(in: .whitespacesAndNewlines)
        if name.hasSuffix(")"), let open = name.lastIndex(of: "(") {
            let inner = name[name.index(after: open)..<name.index(before: name.endIndex)]
            if !inner.contains(")") {
                name = String(name[..<open]).trimmingCharacters(in: .whitespacesAndNewlines)
            }
        }
        return name.isEmpty ? fallback : name
    }

    public static func isKnownType(_ id: String) -> Bool {
        categorySlugs[id] != nil
    }

    /// Korblo-Kategorie (Name wie in data/categories.json) eines Typs, unbekannte Typen unter „Sonstiges“.
    public static func category(for basicType: String) -> String {
        categorySlugs[basicType].flatMap { categoryNames[$0] } ?? "Sonstiges"
    }

    /// „Nur Basics“ in der Suche: Der Typname trifft alle Suchwörter (ohne Groß- und Kleinschreibung,
    /// Regel in `SearchWords`), und bei gewählter Kategorie (Name wie in data/categories.json) gehört der Typ dazu.
    public static func matches(basicType: String, basicName: String, term: String, category: String? = nil) -> Bool {
        if let category, BasicProduct.category(for: basicType) != category { return false }
        let terms = SearchWords.split(term.lowercased())
        return terms.isEmpty || SearchWords.matches(terms, in: SearchWords.split(basicName.lowercased()))
    }

    /// Standard-Supermarktkette zu einem Händlernamen („ALDI SÜD“ → `aldi`, „Netto (Stavenhagen)“ → `netto`),
    /// sonst nil. Aus der Ketten-Tabelle `data/chains.json` (`Chains`): andere Händler (Drogerien, Feinkost)
    /// und „Aldi“ ohne Zusatz bleiben außen vor.
    public static func chainID(for retailer: String) -> String? {
        Chains.standardID(for: retailer)
    }

    /// Je Standard-Supermarktkette das günstigste gültige Angebot nach Vergleichspreis. Die Kette kommt aus
    /// `chain_name` (`BasicOffer.chainLabel`, Rückfall Händlername); bei Netto bleibt je Händler (Netto
    /// Marken-Discount, Netto (Stavenhagen)) ein Angebot, damit der Umkreis je Händler filtern kann
    /// (`NearbyStores.scoped`). Danach zählt je Kette das günstigste (`comparisonPrices`), angezeigt mit dem
    /// Kettennamen (`marketName`, „Netto“): Netto nie doppelt (Zentrale, 14.12.2026; wie Android).
    /// Preise nur mit Händler-App zählen erst, wenn die Kette kein anderes Angebot hat; bei gleichem
    /// Vergleichspreis gewinnt die neuere Beobachtung. Angebote ohne Vergleichspreis fehlen.
    public static func cheapestPerChain(_ offers: [BasicOffer], now: Date = .now) -> [BasicOffer] {
        var best: [String: BasicOffer] = [:]
        for offer in offers where offer.comparablePrice != nil && offer.isActive(at: now) {
            guard let name = marketRetailer(of: offer) else { continue }
            let market = Chains.memberKey(for: name)
            if let current = best[market], !preferred(offer, over: current) { continue }
            best[market] = offer
        }
        return best.values.sorted(by: BasicOffer.precedes)
    }

    /// Händlername eines Angebots für Preis und Umkreis; nil ohne Standardkette. Die Kette aus `chain_name`,
    /// sonst aus dem Händlernamen; bei einer Kette mit mehreren Händlern (Netto) der Händler aus dem
    /// Händlernamen oder aus `retailer_id`, sonst bleibt der Kettenname („Netto“ zählt mit jeder Netto-Filiale).
    static func marketRetailer(of offer: BasicOffer) -> String? {
        guard let name = [offer.chainLabel, offer.retailerName].first(where: { chainID(for: $0) != nil }),
              let chain = Chains.chain(forRetailer: name) else { return nil }
        guard !chain.members.isEmpty else { return name }
        if Chains.chain(forRetailer: offer.retailerName) == chain, Chains.memberID(forRetailer: offer.retailerName) != nil {
            return offer.retailerName
        }
        let code = offer.retailerCode?.trimmingCharacters(in: .whitespacesAndNewlines)
        return chain.members.first { $0.retailerID == code }?.retailerName ?? name
    }

    /// Produkt zu einem Typ der Übersicht mit seinen aktuellen Angeboten.
    public static func product(summary: BasicSummary, offers: [BasicOffer], now: Date = .now) -> GroceryProduct {
        product(basicType: summary.basicType, basicName: summary.basicName,
                referenceAmount: summary.referenceAmount, referenceUnit: summary.referenceUnit,
                offers: offers, now: now)
    }

    public static func product(basicType: String, basicName: String, referenceAmount: Decimal,
                               referenceUnit: String, offers: [BasicOffer], now: Date = .now) -> GroceryProduct {
        let reference = BasicReference.amountText(amount: referenceAmount, unit: referenceUnit)
        let matching = offers.filter { $0.basicType == basicType }
        return GroceryProduct(
            id: basicType,
            name: typeName(basicName),
            category: category(for: basicType),
            packageSize: reference,
            symbolName: "basket",
            prices: cheapestPerChain(matching, now: now).compactMap { observation(for: $0, reference: reference) },
            imageURL: imageURL(for: basicType)
        )
    }

    /// Was eine Basics-Karte auf der Startseite zeigt. Mit geladenem Produkt kommen Preis, Marktzahl und
    /// Datum aus denselben Angeboten wie im Produkt-Blatt (nur Standardketten, Datum des gezeigten Preises,
    /// wie web/src/BasicsSection.tsx); ohne Produkt aus der Übersicht. nil: Karte entfällt.
    public static func cardFigures(summary: BasicSummary, product: GroceryProduct?, now: Date = .now) -> CardFigures? {
        guard let product else {
            guard let price = summary.minComparablePrice else { return nil }
            return CardFigures(price: price, marketCount: summary.retailerCount, observedAt: summary.newestObservedAt)
        }
        let prices = product.comparisonPrices(now: now)
        guard let best = prices.first else { return nil }
        return CardFigures(price: best.price, marketCount: prices.count, observedAt: best.observedAt,
                           isConverted: best.convertedTo != nil)
    }

    public struct CardFigures: Equatable, Sendable {
        public let price: Decimal
        public let marketCount: Int
        public let observedAt: Date?
        /// Der Preis gilt für eine andere Packung und ist auf die Bezugsmenge umgerechnet.
        public let isConverted: Bool

        public init(price: Decimal, marketCount: Int, observedAt: Date?, isConverted: Bool = false) {
            self.price = price
            self.marketCount = marketCount
            self.observedAt = observedAt
            self.isConverted = isConverted
        }
    }

    /// Text unter einem Basics-Preis: „umgerechnet auf 400 g“, wenn die Packung von der Bezugsmenge abweicht,
    /// sonst nur die Menge. Nie den umgerechneten Preis bloß neben die echte Packung stellen (Regel der Zentrale,
    /// 13.12.2026; wie `basicPriceNote` in web/src/basicProducts.ts).
    public static func priceNote(reference: String, converted: Bool) -> String {
        converted ? "umgerechnet auf \(reference)" : reference
    }

    /// Preis eines Angebots für die Referenzmenge des Typs. Gleiche Packung: Packpreis; sonst der
    /// Vergleichspreis, und der Artikel nennt seine eigene Packung und deren Preis („ja! Butter (500 g für 3,98 €)“).
    static func observation(for offer: BasicOffer, reference: String) -> PriceObservation? {
        guard let comparable = offer.comparablePrice, comparable > 0, offer.price > 0 else { return nil }
        let samePack = offer.packageLabel.map { compact($0) == compact(reference) } ?? false
        let converted = !samePack && comparable != offer.price
        let price = converted ? rounded(comparable) : offer.price
        let regular: Decimal? = offer.regularPrice.map { converted ? rounded($0 * comparable / offer.price) : $0 }
        // Normalpreis nur, wenn er über dem gezeigten Preis liegt.
        let shownRegular: Decimal? = regular.flatMap { value -> Decimal? in value > price ? value : nil }
        return PriceObservation(
            id: offer.observationId.uuidString,
            retailer: marketRetailer(of: offer) ?? offer.retailerName,
            storeLocation: nonEmpty(offer.locationLabel) ?? nonEmpty(offer.region) ?? "Deutschland",
            price: price,
            unitPrice: offer.unitPrice,
            unit: offer.unit,
            observedAt: offer.observedAt,
            source: "Basics",
            sourceDetail: "",
            confidence: 1,
            offerType: offer.offerType,
            requiresApp: offer.requiresApp,
            appName: nonEmpty(offer.appName),
            regularPrice: shownRegular,
            validUntil: offer.validUntil,
            productName: articleName(for: offer, converted: converted ? reference : nil),
            convertedTo: converted ? reference : nil
        )
    }

    /// Konkreter Artikel des Angebots, z. B. „Milbona Butter“. Ist der Preis auf die Bezugsmenge umgerechnet
    /// (`converted`, z. B. „400 g“), steht das mit der echten Packung und ihrem Preis dabei
    /// („Milbona Gouda (umgerechnet auf 400 g aus 250 g für 1,79 €)“), damit nie eine Packungsgröße neben dem
    /// Preis einer anderen Menge steht (Regel der Zentrale 13.12.2026, wie Android `basicObservations`).
    static func articleName(for offer: BasicOffer, converted reference: String?) -> String? {
        var name = nonEmpty(offer.productName)
        if let product = name, let brand = nonEmpty(offer.brandName),
           product.range(of: brand, options: .caseInsensitive) == nil {
            name = "\(brand) \(product)"
        }
        guard let reference else { return name }
        let paid = PriceFormatting.euro(offer.price)
        let note = "umgerechnet auf \(reference) aus " + (nonEmpty(offer.packageLabel).map { "\($0) für \(paid)" } ?? paid)
        return name.map { "\($0) (\(note))" } ?? note
    }

    private static func preferred(_ offer: BasicOffer, over current: BasicOffer) -> Bool {
        if offer.isAppOffer != current.isAppOffer { return !offer.isAppOffer }
        return BasicOffer.precedes(offer, current)
    }

    private static func compact(_ value: String) -> String {
        value.lowercased().filter { !$0.isWhitespace }
    }

    private static func rounded(_ value: Decimal) -> Decimal {
        var original = value
        var result = Decimal()
        NSDecimalRound(&result, &original, 2, .plain)
        return result
    }

    private static func nonEmpty(_ value: String?) -> String? {
        guard let trimmed = value?.trimmingCharacters(in: .whitespacesAndNewlines), !trimmed.isEmpty else { return nil }
        return trimmed
    }

    private static let categoryNames: [String: String] = [
        "obst-gemuese": "Obst & Gemüse",
        "brot-backwaren": "Brot & Backwaren",
        "molkerei-eier": "Milch, Molkerei & Eier",
        "kaese": "Käse",
        "fleisch-fisch": "Fleisch, Wurst & Fisch",
        "vegan": "Vegetarisch & vegan",
        "tiefkuehl": "Tiefkühl",
        "fertiges-feinkost": "Fertiges & Feinkost",
        "vorrat": "Kochen & Backen",
        "fruehstueck": "Frühstück",
        "suesses-snacks": "Süßes & Snacks",
        "getraenke": "Getränke",
        "drogerie-haushalt": "Drogerie & Haushalt",
        "baby": "Baby",
        "tier": "Tierfutter",
    ]

    /// Kategorie je Produkttyp, Kopie von mobile/src/data/basic-categories.ts.
    private static let categorySlugs: [String: String] = [
        "milk_35": "molkerei-eier",
        "milk_15": "molkerei-eier",
        "butter_250": "molkerei-eier",
        "margarine_500": "molkerei-eier",
        "eggs_10": "molkerei-eier",
        "yogurt_500": "molkerei-eier",
        "quark_500": "molkerei-eier",
        "cream_200": "molkerei-eier",
        "cheese_slices_400": "kaese",
        "cheese_block_400": "kaese",
        "mozzarella_125": "kaese",
        "cream_cheese_200": "kaese",
        "bananas_1kg": "obst-gemuese",
        "apples_1kg": "obst-gemuese",
        "oranges_1kg": "obst-gemuese",
        "strawberries_500": "obst-gemuese",
        "grapes_500": "obst-gemuese",
        "pears_1kg": "obst-gemuese",
        "lemons_500": "obst-gemuese",
        "tomatoes_500": "obst-gemuese",
        "cucumber_each": "obst-gemuese",
        "carrots_1kg": "obst-gemuese",
        "potatoes_25kg": "obst-gemuese",
        "onions_1kg": "obst-gemuese",
        "bell_peppers_500": "obst-gemuese",
        "salad_each": "obst-gemuese",
        "broccoli_500": "obst-gemuese",
        "pasta_500": "vorrat",
        "rice_1kg": "vorrat",
        "oats_500": "fruehstueck",
        "lentils_500": "vorrat",
        "canned_tomatoes_400": "vorrat",
        "tuna_195": "vorrat",
        "flour_1kg": "vorrat",
        "sugar_1kg": "vorrat",
        "oil_1l": "vorrat",
        "water_15l": "getraenke",
        "water_sparkling_15l": "getraenke",
        "orange_juice_1l": "getraenke",
        "apple_juice_1l": "getraenke",
        "nuts_200": "suesses-snacks",
        "frozen_pizza_each": "tiefkuehl",
        "fries_750": "tiefkuehl",
        "fish_sticks_450": "tiefkuehl",
        "toast_500": "brot-backwaren",
        "wholegrain_bread_500": "brot-backwaren",
        "muesli_500": "fruehstueck",
        "cornflakes_500": "fruehstueck",
        "jam_450": "fruehstueck",
        "honey_500": "fruehstueck",
        "ketchup_500": "vorrat",
        "mayonnaise_500": "vorrat",
        "mustard_250": "vorrat",
        "chicken_breast_400": "fleisch-fisch",
        "minced_meat_500": "fleisch-fisch",
        "salami_200": "fleisch-fisch",
        "ham_200": "fleisch-fisch",
        "sausages_400": "fleisch-fisch",
        "toilet_paper_10": "drogerie-haushalt",
        "detergent_20": "drogerie-haushalt",
        "dish_soap_500": "drogerie-haushalt",
        "dishwasher_tabs_40": "drogerie-haushalt",
        "kitchen_towels_4": "drogerie-haushalt",
        "toothpaste_75": "drogerie-haushalt",
        "shower_gel_250": "drogerie-haushalt",
        "shampoo_300": "drogerie-haushalt",
        "wet_wipes_80": "baby",
        "cat_food_400": "tier",
        "dog_food_1kg": "tier",
        "cat_litter_10l": "tier",
    ]
}
