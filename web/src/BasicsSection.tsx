import { useEffect, useRef, useState, type MouseEvent } from "react";
import { BadgePercent, CheckCircle2, X } from "lucide-react";
import {
  cheapestOfferPerRetailer,
  formatReferenceAmount,
  loadBasicOffers,
  type BasicOffer,
  type BasicSummary
} from "./basics";
import { demoProducts } from "./data";
import { chainForRetailer, retailerLabel } from "./chains";
import { formatDate, formatEuro } from "./format";
import { kiBasicImageUrl } from "./kiBasics";
import { ChainName, ObservedDate, ProductVisual } from "./ui";

// Basics heißen wie die Seed-Produkte (data/standard_products.json): daher Kategorie und Bild.
// Ein freigegebenes KI-Bild der Ware (public/ki-basics) hat Vorrang und trägt „KI-Bild“.
const seedById = new Map(demoProducts.map(product => [product.id, product]));

export function BasicsSection({ basics, includeAppOffers }: { basics: BasicSummary[]; includeAppOffers: boolean }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const openBasic = openId ? basics.find(basic => basic.id === openId) : undefined;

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
              <button type="button" className="basic-card" aria-haspopup="dialog" onClick={() => setOpenId(basic.id)}>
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
      {openBasic ? (
        <BasicDialog key={openBasic.id} basic={openBasic} includeAppOffers={includeAppOffers} onClose={() => setOpenId(null)} />
      ) : null}
    </section>
  );
}

function BasicDialog({
  basic,
  includeAppOffers,
  onClose
}: {
  basic: BasicSummary;
  includeAppOffers: boolean;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const [offers, setOffers] = useState<BasicOffer[] | null>(null);
  const reference = formatReferenceAmount(basic.referenceAmount, basic.referenceUnit);
  // Nur Standard-Supermarktketten, wie im übrigen Vergleich.
  const ranked = offers
    ? cheapestOfferPerRetailer(offers.filter(offer => chainForRetailer(offer.retailerName)), { includeAppOffers })
    : [];
  const hiddenAppOffers = Boolean(offers && !includeAppOffers && offers.some(offer => offer.requiresApp));

  useEffect(() => {
    const dialog = dialogRef.current;
    // StrictMode ruft Effekte doppelt auf: nur beim ersten Mal öffnen und den Auslöser merken.
    if (dialog && !dialog.open) {
      opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      dialog.showModal();
    }
    return () => opener.current?.focus();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    // loadBasicOffers liefert bei Fehlern eine leere Liste und lehnt nie ab.
    loadBasicOffers(basic.id, controller.signal).then(rows => {
      if (!controller.signal.aborted) setOffers(rows);
    });
    return () => controller.abort();
  }, [basic.id]);

  function close() {
    const dialog = dialogRef.current;
    // close() löst das close-Ereignis aus, das onClose aufruft.
    if (dialog?.open) dialog.close();
    else onClose();
  }

  function closeOnBackdrop(event: MouseEvent<HTMLDialogElement>) {
    if (event.target === event.currentTarget) close();
  }

  return (
    <dialog
      ref={dialogRef}
      className="basic-dialog"
      aria-labelledby="basic-dialog-title"
      aria-describedby="basic-dialog-description"
      onClose={onClose}
      onClick={closeOnBackdrop}
    >
      <div className="basic-dialog-body">
        <div className="basic-dialog-header">
          <div>
            <p className="kicker">Basics</p>
            <h2 id="basic-dialog-title" className="display-title">{basic.name}</h2>
            <p id="basic-dialog-description">Günstigstes Angebot je Kette, verglichen je {reference}.</p>
          </div>
          <button type="button" className="basic-dialog-close" aria-label="Schließen" onClick={close}>
            <X size={20} aria-hidden="true" />
          </button>
        </div>

        <p className="basic-dialog-status" role="status">
          {offers === null
            ? "Angebote werden geladen …"
            : ranked.length
              ? `${marketCount(ranked.length)} im Vergleich`
              : "Für diesen Produkttyp gibt es gerade keine passenden Angebote."}
        </p>

        {ranked.length ? (
          <ol className="basic-offer-list">
            {ranked.map((offer, index) => (
              <BasicOfferRow key={offer.id} offer={offer} best={index === 0} />
            ))}
          </ol>
        ) : null}

        {hiddenAppOffers ? (
          <p className="basic-dialog-note">
            Preise, die nur mit einer Händler-App gelten, sind ausgeblendet. Mit „Mit App vergleichen“ werden sie berücksichtigt.
          </p>
        ) : null}
        <p className="basic-dialog-note">Preise sind Beobachtungen, keine garantierten Filialpreise.</p>
      </div>
    </dialog>
  );
}

function BasicOfferRow({ offer, best }: { offer: BasicOffer; best: boolean }) {
  const name = offer.brandName && !offer.productName.toLowerCase().includes(offer.brandName.toLowerCase())
    ? `${offer.brandName} ${offer.productName}`
    : offer.productName;

  return (
    <li className={best ? "basic-offer best" : "basic-offer"}>
      <div className="basic-offer-copy">
        {best ? (
          <span className="basic-offer-best">
            <CheckCircle2 size={14} aria-hidden="true" /> Bester Preis
          </span>
        ) : null}
        <strong className="basic-offer-retailer"><ChainName name={retailerLabel(offer.retailerName)} size="md" /></strong>
        <span className="basic-offer-name">{name}</span>
        <span className="basic-offer-pack">
          {offer.packageLabel ? `${offer.packageLabel} für ` : "Packung für "}
          <b>{formatEuro(offer.price)}</b>
          {offer.regularPrice !== null ? (
            <>
              {" "}
              <del><span className="sr-only">statt </span>{formatEuro(offer.regularPrice)}</del>
            </>
          ) : null}
        </span>
        {offer.requiresApp ? (
          <span className="app-price-badge">
            <BadgePercent size={14} aria-hidden="true" /> Nur mit {offer.appName ?? `${retailerLabel(offer.retailerName)}-App`}
          </span>
        ) : null}
        {offer.validUntil ? <small className="basic-offer-meta">Gültig bis {formatDate(offer.validUntil)}</small> : null}
      </div>
      <div className="basic-offer-price">
        <strong>{formatEuro(offer.comparablePrice)}</strong>
        <small>je {formatReferenceAmount(offer.referenceAmount, offer.referenceUnit)}</small>
        <ObservedDate value={offer.observedAt} />
      </div>
    </li>
  );
}

function marketCount(count: number) {
  return count === 1 ? "1 Markt" : `${count} Märkte`;
}
