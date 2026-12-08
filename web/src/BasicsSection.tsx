import { useEffect, useRef, useState, type MouseEvent } from "react";
import { BadgePercent, CheckCircle2, X } from "lucide-react";
import {
  cheapestOfferPerRetailer,
  formatReferenceAmount,
  loadBasicOffers,
  type BasicOffer,
  type BasicSummary
} from "./basics";

const currency = new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" });
const dateFormat = new Intl.DateTimeFormat("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" });
const collapsedCount = 8;

export function BasicsSection({ basics, includeAppOffers }: { basics: BasicSummary[]; includeAppOffers: boolean }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);
  const visible = expanded ? basics : basics.slice(0, collapsedCount);
  const openBasic = openId ? basics.find(basic => basic.id === openId) : undefined;

  return (
    <section className="basics-section" aria-labelledby="basics-title">
      <p className="section-label">Produkttypen im Vergleich</p>
      <h2 id="basics-title">Basics im Preisvergleich</h2>
      <p className="basics-intro">
        Günstigster beobachteter Preis je Produkttyp, umgerechnet auf eine Vergleichsmenge. Filialpreise können abweichen.
      </p>
      <ul className="basics-grid" id="basics-list">
        {visible.map(basic => (
          <li key={basic.id}>
            <button type="button" className="basic-card" aria-haspopup="dialog" onClick={() => setOpenId(basic.id)}>
              <span className="basic-card-name">{basic.name}</span>
              <span className="basic-card-price">
                <small>ab</small> <strong>{currency.format(basic.minComparablePrice)}</strong>{" "}
                <small>je {formatReferenceAmount(basic.referenceAmount, basic.referenceUnit)}</small>
              </span>
              <span className="basic-card-meta">{marketCount(basic.retailerCount)}</span>
              {basic.newestObservedAt ? (
                <span className="basic-card-meta">Zuletzt beobachtet am {formatDate(basic.newestObservedAt)}</span>
              ) : null}
            </button>
          </li>
        ))}
      </ul>
      {basics.length > collapsedCount ? (
        <button
          type="button"
          className="basics-more"
          aria-controls="basics-list"
          aria-expanded={expanded}
          onClick={() => setExpanded(value => !value)}
        >
          {expanded ? "Weniger Basics anzeigen" : `Alle ${basics.length} Basics anzeigen`}
        </button>
      ) : null}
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
  const ranked = offers ? cheapestOfferPerRetailer(offers, { includeAppOffers }) : [];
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
            <p className="section-label">Basics</p>
            <h2 id="basic-dialog-title">{basic.name}</h2>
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
        <strong className="basic-offer-retailer">{offer.retailerName}</strong>
        <span className="basic-offer-name">{name}</span>
        <span className="basic-offer-pack">
          {offer.packageLabel ? `${offer.packageLabel} für ` : "Packung für "}
          <b>{currency.format(offer.price)}</b>
          {offer.regularPrice !== null ? (
            <>
              {" "}
              <del><span className="sr-only">statt </span>{currency.format(offer.regularPrice)}</del>
            </>
          ) : null}
        </span>
        {offer.requiresApp ? (
          <span className="app-price-badge">
            <BadgePercent size={14} aria-hidden="true" /> Nur mit {offer.appName ?? `${offer.retailerName}-App`}
          </span>
        ) : null}
        {offer.validUntil ? <small className="basic-offer-meta">Gültig bis {formatDate(offer.validUntil)}</small> : null}
        <small className="basic-offer-meta">Beobachtet am {formatDate(offer.observedAt)}</small>
      </div>
      <div className="basic-offer-price">
        <strong>{currency.format(offer.comparablePrice)}</strong>
        <small>je {formatReferenceAmount(offer.referenceAmount, offer.referenceUnit)}</small>
      </div>
    </li>
  );
}

function marketCount(count: number) {
  return count === 1 ? "1 Markt" : `${count} Märkte`;
}

// Reine Datumsangaben (valid_until) als lokalen Tag lesen, damit sich der Tag nicht verschiebt.
function formatDate(value: string) {
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  const date = dateOnly
    ? new Date(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3]))
    : new Date(value);
  return Number.isNaN(date.getTime()) ? value : dateFormat.format(date);
}
