import { useEffect, useMemo } from "react";
import { formatReferenceAmount, type BasicOffer, type BasicSummary } from "./basics";
import { basicPriceNote, basicProduct } from "./basicProducts";
import { chainForRetailer } from "./chains";
import { demoProducts } from "./data";
import { formatEuro, keepUnitsTogether } from "./format";
import { kiBasicImageUrl, useBasicImagesVersion } from "./kiBasics";
import { ObservedDate, ProductVisual } from "./ui";
import { ScrollRail } from "./ScrollRail";
import { hasPendingImage, preloadImages, useImageStates, withLoadedImage } from "./imageReady";
import { RowPlaceholder } from "./RowPlaceholder";
import type { StartBasicCard } from "./startPage";

const ignoreNear = () => undefined;

// Basics heißen wie die Seed-Produkte (data/standard_products.json): daher Kategorie und Bild.
// Ein freigegebenes KI-Bild der Ware (Tabelle basic_images, nur aus der Datenbank) hat Vorrang.
const seedById = new Map(demoProducts.map(product => [product.id, product]));

// Ein Klick öffnet das normale Produktblatt (Bild, Preise je Markt, „In den Korb“).
// Preis, Marktzahl und Datum kommen aus denselben Angeboten wie im Produktblatt (nur Standardketten), Preis
// und Datum aus genau einem Angebot. Bevor die Angebote da sind, zeigt die Leiste nichts: Die Zusammenfassung
// hat nur den niedrigsten Preis und das neueste Datum, die von verschiedenen Angeboten stammen können.
// Basics ohne Angebot einer Standardkette fallen weg.
// onlyWithImage: nur Basics mit Bild (Startseite, Auftrag W-D).
// pending: Basics oder ihre Angebote werden noch geladen (Startseite hält dann den Platz frei).
// cards: fertige Karten aus der Start-RPC (startPage.ts); dann zählen basics und offers nicht.
export function BasicsSection({ basics, offers, includeAppOffers, onOpen, title = "Basics im Preisvergleich", onlyWithImage = false, pending = false, cards: readyCards }: {
  title?: string;
  cards?: StartBasicCard[];
  pending?: boolean;
  onlyWithImage?: boolean;
  basics: BasicSummary[];
  offers: Record<string, BasicOffer[]>;
  includeAppOffers: boolean;
  onOpen: (id: string) => void;
}) {
  const imagesVersion = useBasicImagesVersion(); // neu zeichnen, sobald die Basics-Bilder aus der Datenbank da sind
  const allCards: BasicCard[] = useMemo(
    () => readyCards ?? basicCards(basics, offers, includeAppOffers).filter(({ basic }) => !onlyWithImage || Boolean(basicImage(basic.id).imageUrl)),
    // imagesVersion: Bilder kommen nach den Angeboten.
    [readyCards, basics, offers, includeAppOffers, onlyWithImage, imagesVersion]
  );
  const cardImage = (card: BasicCard) => card.imageUrl ?? basicImage(card.basic.id).imageUrl;
  // Start: Karte erst mit geladenem Bild, kaputte Bilder fallen weg (imageReady.ts).
  useImageStates();
  const imageKey = onlyWithImage ? allCards.map((card) => cardImage(card) ?? "").join("\n") : "";
  useEffect(() => {
    if (imageKey) preloadImages(imageKey.split("\n"));
  }, [imageKey]);
  const cards = onlyWithImage ? withLoadedImage(allCards, cardImage, allCards.length) : allCards;
  // Solange die Basics oder ihre Bilder noch laden: Platzhalter gleicher Höhe, damit darunter nichts springt.
  if (!cards.length) {
    return onlyWithImage && (pending || hasPendingImage(allCards, cardImage))
      ? <RowPlaceholder row="basics" onNear={ignoreNear} />
      : null;
  }
  return (
    <section className="home-section basics-section" aria-labelledby="basics-title">
      <div className="section-head">
        <div>
          <h2 id="basics-title" className="display-title">{title}</h2>
          <p className="muted">Vergleichbare Artikel aller Marken, günstigster Preis je Menge</p>
        </div>
      </div>
      <ScrollRail label="Basics">
        <ul className="h-scroller" id="basics-list">
          {cards.map((card) => {
            const { basic, price, markets, observedAt, best } = card;
            const seed = seedById.get(basic.id);
            const image = basicImage(basic.id);
            const imageUrl = card.imageUrl ?? image.imageUrl;
            const imageKind = card.imageUrl ? card.imageKind ?? "ai_packshot" : image.imageKind;
            return (
              <li key={basic.id}>
                <button type="button" className="basic-card" aria-haspopup="dialog" onClick={() => onOpen(basic.id)}>
                  <span className="basic-card-visual">
                    <ProductVisual product={{
                      category: seed?.category ?? "Sonstiges",
                      imageUrl,
                      imageKind
                    }} iconSize={34} />
                  </span>
                  <span className="basic-card-name">{keepUnitsTogether(basic.name)}</span>
                  <span className="basic-card-price">
                    <small>ab</small> <strong>{formatEuro(price)}</strong>
                  </span>
                  <small className="basic-card-unit">{basicPriceNote(formatReferenceAmount(basic.referenceAmount, basic.referenceUnit), best)}</small>
                  <span className="card-meta">
                    <span>{marketCount(markets)}</span>
                    {observedAt ? <ObservedDate value={observedAt} /> : null}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </ScrollRail>
    </section>
  );
}

type BasicCard = StartBasicCard;

// Eine Karte je Basic mit geladenen Angeboten: günstigster Preis samt Datum genau dieses Angebots.
export function basicCards(basics: BasicSummary[], offers: Record<string, BasicOffer[]>, includeAppOffers: boolean) {
  return basics.flatMap((basic) => {
    const loaded = offers[basic.id];
    if (!loaded) return [];
    const prices = basicProduct(basic, loaded, { includeAppOffers }).prices;
    const best = prices[0];
    // Märkte = Ketten: Netto Marken-Discount und Netto (Stavenhagen) zählen zusammen als Netto.
    const markets = new Set(prices.map((price) => chainForRetailer(price.retailer))).size;
    return best ? [{ basic, price: best.price, markets, observedAt: best.observedAt, best }] : [];
  });
}

// Bild eines Basics: KI-Bild aus der Datenbank, sonst das Foto aus den Startdaten.
function basicImage(id: string) {
  const seed = seedById.get(id);
  const kiImage = kiBasicImageUrl(id, { thumb: true });
  return { imageUrl: kiImage ?? seed?.imageUrl, imageKind: kiImage ? "ai_packshot" as const : seed?.imageKind };
}

function marketCount(count: number) {
  return count === 1 ? "1 Markt" : `${count} Märkte`;
}
