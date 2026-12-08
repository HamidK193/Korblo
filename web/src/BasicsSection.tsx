import { formatReferenceAmount, type BasicSummary } from "./basics";
import { demoProducts } from "./data";
import { formatEuro } from "./format";
import { kiBasicImageUrl } from "./kiBasics";
import { ObservedDate, ProductVisual } from "./ui";

// Basics heißen wie die Seed-Produkte (data/standard_products.json): daher Kategorie und Bild.
// Ein freigegebenes KI-Bild der Ware (public/ki-basics) hat Vorrang.
const seedById = new Map(demoProducts.map(product => [product.id, product]));

// Ein Klick öffnet das normale Produktblatt (Bild, Preise je Markt, „In den Warenkorb“).
export function BasicsSection({ basics, onOpen }: { basics: BasicSummary[]; onOpen: (id: string) => void }) {
  return (
    <section className="home-section basics-section" aria-labelledby="basics-title">
      <div className="section-head">
        <div>
          <h2 id="basics-title" className="display-title">Basics im Preisvergleich</h2>
          <p className="muted">Vergleichbare Artikel aller Marken, günstigster Preis je Menge</p>
        </div>
      </div>
      <ul className="h-scroller" id="basics-list">
        {basics.map(basic => {
          const seed = seedById.get(basic.id);
          const kiImage = kiBasicImageUrl(basic.id);
          return (
            <li key={basic.id}>
              <button type="button" className="basic-card" aria-haspopup="dialog" onClick={() => onOpen(basic.id)}>
                <span className="basic-card-visual">
                  <ProductVisual product={{
                    category: seed?.category ?? "Sonstiges",
                    imageUrl: kiImage ?? seed?.imageUrl,
                    imageKind: kiImage ? "ai_packshot" : seed?.imageKind
                  }} iconSize={34} />
                </span>
                <span className="basic-card-name">{basic.name}</span>
                <span className="basic-card-price">
                  <small>ab</small> <strong>{formatEuro(basic.minComparablePrice)}</strong>
                </span>
                <small className="basic-card-unit">je {formatReferenceAmount(basic.referenceAmount, basic.referenceUnit)}</small>
                <span className="card-meta">
                  <span>{marketCount(basic.retailerCount)}</span>
                  {basic.newestObservedAt ? <ObservedDate value={basic.newestObservedAt} /> : null}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function marketCount(count: number) {
  return count === 1 ? "1 Markt" : `${count} Märkte`;
}
