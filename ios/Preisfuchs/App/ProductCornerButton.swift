import PreisfuchsDomain
import SwiftUI

/// Runder Korb-Knopf oben rechts auf der Produktkarte (docs/UX_V3_EINFACH.md, „Produktkarte und Produktseite“,
/// Betreiberentscheidung 19.12.2026). 44 pt, die obere Hälfte ragt über die Karte, die untere liegt auf ihr.
///
/// - Nicht im Korb: Butter mit Korb und Plus in Textfarbe, leichter Schatten. Ein Tipp legt ein Stück hinein, mit
///   kurzem Aufploppen (nicht bei „Bewegung reduzieren“) und leichter Haptik.
/// - Im Korb: Aktion-Rot mit weißem Haken (Menge 1) oder weißer Menge (ab 2). Ein Tipp öffnet die Produktseite mit
///   der Mengenwahl, wie ein Tipp auf die Karte.
///
/// Nur-lesen-Körbe sperren den Knopf wie zuvor die Aktion am Kartenfuß. Die Zeilen-Ansicht behält
/// `ProductBasketButton`.
struct ProductCornerButton: View {
    /// Kantenlänge des Knopfs, zugleich Tippfläche.
    static let size: CGFloat = Metrics.touch
    /// Abstand der rechten Knopfkante zur rechten Kartenkante; der Knopf ragt seitlich nicht hinaus.
    static let trailingInset: CGFloat = 10
    /// Teil des Knopfs über der Karte; so viel Platz halten Raster und Reihen über jeder Karte frei.
    static let overhang: CGFloat = size / 2

    let model: PriceListModel
    let product: GroceryProduct
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    /// Zählt Hinzufügen über diesen Knopf; löst Haptik und Aufploppen aus.
    @State private var addCount = 0
    /// Nur nach einem Tipp ploppt der Knopf auf, nicht beim erneuten Erscheinen der Karte.
    @State private var popPending = false
    @State private var popped = false

    private var isInBasket: Bool { model.shoppingIDs.contains(product.id) }
    private var quantity: Int { model.shoppingProgress.quantity(for: product.id) }

    /// „Milch 1 l“: Name und Packung, wie Screenreader den Artikel am Knopf nennen.
    static func spokenTitle(for product: GroceryProduct) -> String {
        let size = product.packageSize.trimmingCharacters(in: .whitespacesAndNewlines)
        return size.isEmpty ? product.name : "\(product.name) \(size)"
    }

    /// „Milch 1 l in den Korb legen“ bzw. „Milch 1 l, 2 im Korb, Menge ändern“ (`quantity` nil = nicht im Korb).
    static func accessibilityLabel(for product: GroceryProduct, quantity: Int?) -> String {
        let title = spokenTitle(for: product)
        guard let quantity else { return Wording.addToBasketAction(title) }
        return Wording.changeQuantityAction(title, quantity: quantity)
    }

    var body: some View {
        Button(action: tap) {
            symbol
                .frame(width: Self.size, height: Self.size)
                .background(isInBasket ? AppColors.action : AppColors.butter, in: Circle())
                .shadow(color: Color.black.opacity(0.18), radius: 4, x: 0, y: 2)
                .contentShape(Circle())
                .scaleEffect(popped ? 1.15 : 1)
        }
        .buttonStyle(.plain)
        .disabled(!model.canEditActiveBasket)
        .opacity(model.canEditActiveBasket ? 1 : 0.55)
        .sensoryFeedback(.impact(weight: .light), trigger: addCount)
        .task(id: addCount) {
            guard popPending else { return }
            popPending = false
            withAnimation(.easeOut(duration: 0.1)) { popped = true }
            try? await Task.sleep(for: .milliseconds(110))
            withAnimation(.spring(response: 0.3, dampingFraction: 0.55)) { popped = false }
        }
        .accessibilityLabel(Self.accessibilityLabel(for: product, quantity: isInBasket ? quantity : nil))
        .accessibilityIdentifier("product.basket.\(product.id)")
    }

    @ViewBuilder
    private var symbol: some View {
        if !isInBasket {
            // Korb mit kleinem Plus oben rechts; der Butter-Ring um das Plus trennt es vom Henkel.
            Image(systemName: "basket")
                .font(.system(size: 19, weight: .semibold))
                .foregroundStyle(AppColors.ink)
                .overlay(alignment: .topTrailing) {
                    Image(systemName: "plus")
                        .font(.system(size: 10, weight: .black))
                        .foregroundStyle(AppColors.ink)
                        .padding(1.5)
                        .background(AppColors.butter, in: Circle())
                        .offset(x: 6, y: -7)
                }
                .offset(x: -1, y: 1)
        } else if quantity <= 1 {
            Image(systemName: "checkmark")
                .font(.system(size: 18, weight: .bold))
                .foregroundStyle(Color.white)
        } else {
            Text(verbatim: "\(quantity)")
                .font(.custom("Fredoka-Bold", fixedSize: 19).monospacedDigit())
                .foregroundStyle(Color.white)
                .lineLimit(1)
                .minimumScaleFactor(0.7)
        }
    }

    private func tap() {
        guard !isInBasket else {
            model.selectedProduct = product
            return
        }
        model.toggleShopping(product)
        guard isInBasket else { return }
        popPending = !reduceMotion
        addCount += 1
    }
}

#Preview("Eckknopf") {
    let model = PriceListModel(environment: .demo)
    ScrollView {
        ProductGrid(model: model, products: Array(model.products.prefix(4)))
            .padding(Metrics.page)
    }
    .background(AppColors.paper)
    .task { await model.loadIfNeeded() }
}
