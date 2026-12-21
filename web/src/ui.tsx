import { useLanguage } from "./locales/LanguageProvider";
import { useState, type ReactNode } from "react";
import { BadgePercent } from "lucide-react";
import type { GroceryProduct, PriceObservation } from "./data";
import { CategoryIcon, categorySlug, categoryTint } from "./categoryIcons";
import { chainName, resolveChain, retailerLabel, type ChainId } from "./chains";
import { CHAIN_BADGES, useChainLogo } from "./chainLogos";
import { formatEuro, observationDate } from "./format";
import { tileLines } from "./productTitle";

// Wortmarke aus docs/brand/korblo-wordmark.svg (Fredoka Bold als Pfad, roter Ring);
// im Dunkelmodus die helle Fassung (korblo-wordmark-dark.svg), umgeschaltet per CSS.
export function Wordmark({ width = 132 }: { width?: number }) {
  const height = Math.round(width * 0.27);
  return (
    <>
      <img className="brand-wordmark on-light" src={`${import.meta.env.BASE_URL}korblo-wordmark.svg`} width={width} height={height} alt="Korblo" />
      <img className="brand-wordmark on-dark" src={`${import.meta.env.BASE_URL}korblo-wordmark-dark.svg`} width={width} height={height} alt="Korblo" />
    </>
  );
}

export function plural(count: number, one: string, many: string) {
  return `${count.toLocaleString("de-DE")} ${count === 1 ? one : many}`;
}

// Nur das Datum („03.12.26“), klein und gedämpft; alte Beobachtungen in warmer Warnfarbe.
// Vorlesen: „Beobachtet am 03.12.2026“ (+ „, möglicherweise veraltet“).
export function ObservedDate({ value, className = "" }: { value: string; className?: string }) {
  const { t } = useLanguage();
  const date = observationDate(value);
  if (!date) return null;
  const label = t(date.stale ? "price.observed.stale" : "price.observed.date", { date: date.full });
  return (
    <span className={`obs-date${date.stale ? " stale" : ""}${className ? ` ${className}` : ""}`} title={label}>
      <span aria-hidden="true">{date.short}</span>
      <span className="sr-only">{label}</span>
    </span>
  );
}

// Zeitraum mehrerer Beobachtungen (Summen im Korb).
export function ObservedRange({ values }: { values: string[] }) {
  const { t } = useLanguage();
  const dates = values
    .map((value) => ({ value, date: observationDate(value) }))
    .filter((entry): entry is { value: string; date: NonNullable<ReturnType<typeof observationDate>> } => Boolean(entry.date))
    .sort((left, right) => Date.parse(left.value) - Date.parse(right.value));
  if (!dates.length) return null;
  const first = dates[0].date;
  const last = dates[dates.length - 1].date;
  const stale = dates.some((entry) => entry.date.stale);
  const same = first.short === last.short;
  const label = same
    ? t("price.observed.date", { date: first.full })
    : t("price.observed.range", { first: first.full, last: last.full });
  return (
    <span className={stale ? "obs-date stale" : "obs-date"} title={stale ? t("price.observed.range.stale", { label }) : label}>
      <span aria-hidden="true">{same ? first.short : `${first.short}–${last.short}`}</span>
      <span className="sr-only">{stale ? t("price.observed.range.stale", { label }) : label}</span>
    </span>
  );
}

// Preis in Fredoka; ein Normalpreis steht klein, gedämpft und durchgestrichen mit Abstand daneben.
type PriceStyle = {
  size?: "sm" | "md" | "lg" | "xl";
  // offer: Angebotspreis auf Kacheln in Aktion-Rot (docs/UX_V3_EINFACH.md „Angebote auf Produktkarten einheitlich“).
  tone?: "deal" | "ink" | "green" | "offer";
};

export function PriceText({ price, regularPrice, size = "md", tone = "deal" }: PriceStyle & {
  price: number;
  regularPrice?: number;
}) {
  const { t } = useLanguage();
  return (
    <span className={`price price-${size} price-${tone}`}>
      <strong>{formatEuro(price)}</strong>
      {regularPrice && Number.isFinite(regularPrice) && regularPrice > price ? (
        <del><span className="sr-only">{t("price.regular.prefix")}{" "}</span>{formatEuro(regularPrice)}</del>
      ) : null}
    </span>
  );
}

export function discountPercent(price: PriceObservation) {
  if (!price.regularPrice || !Number.isFinite(price.regularPrice) || !Number.isFinite(price.price)
      || price.price < 0 || price.regularPrice <= price.price) return 0;
  return Math.round((1 - price.price / price.regularPrice) * 100);
}

export function isOfferPrice(price: PriceObservation) {
  return price.offerType === "sale" || price.offerType === "app_discount" || discountPercent(price) > 0;
}

// Angebotsfeld: „−41 %“ oder, ohne Normalpreis, „Angebot“.
export function OfferBadge({ price, className = "offer-badge" }: { price: PriceObservation; className?: string }) {
  const { t } = useLanguage();
  const discount = discountPercent(price);
  return (
    <span className={className}>
      {discount > 0 ? <><span className="sr-only">{t("sort.discount")}{" "}</span>−{discount} %</> : t("item.offer")}
    </span>
  );
}

// Listenzeilen und Produktseite: Preis mit Angebotsfeld auf heller Fläche. Kacheln nutzen TilePrice.
export function OfferPrice({ price, size, tone }: PriceStyle & { price: PriceObservation }) {
  if (!isOfferPrice(price)) return <PriceText price={price.price} regularPrice={price.regularPrice} size={size} tone={tone} />;
  return (
    <span className="price-with-offer">
      <PriceText price={price.price} regularPrice={price.regularPrice} size={size} />
      <OfferBadge price={price} />
    </span>
  );
}

// Kacheln: eine Zeile ohne Fläche, Angebotspreis in Aktion-Rot, daneben klein der durchgestrichene Normalpreis.
// Das Angebotsfeld steht auf dem Bild (ProductCard).
export function TilePrice({ price }: { price: PriceObservation }) {
  return <PriceText price={price.price} regularPrice={price.regularPrice} tone={isOfferPrice(price) ? "offer" : "deal"} />;
}

// Echtes Händlerlogo auf weißer Kachel; unbekannte Händler bekommen den Anfangsbuchstaben.
// size: "lg" 40 px (Listen), "md" 28 px, "sm" 20 px (neben dem Namen im Fließtext).
export function ChainLogo({ chainId, name, size = "lg", highlight = false, labelled = false }: {
  chainId?: ChainId;
  name?: string;
  size?: "sm" | "md" | "lg";
  highlight?: boolean;
  labelled?: boolean;
}) {
  const id = chainId ?? resolveChain(name);
  const label = id ? chainName(id) : name ?? "";
  const className = `chain-logo chain-logo-${size}${highlight ? " best" : ""}`;
  const logoUrl = useChainLogo(id);
  // Adresse, deren Bild nicht laden wollte (offline): dann das Kürzel.
  const [failedUrl, setFailedUrl] = useState<string>();
  if (!id) {
    return <span className={`${className} chain-logo-letter`} aria-hidden="true">{label.charAt(0)}</span>;
  }
  if (!logoUrl || failedUrl === logoUrl) {
    const badge = CHAIN_BADGES[id];
    return (
      <span
        className={`${className} chain-logo-badge`}
        style={{ background: badge.bg, color: badge.fg }}
        title={label}
        role={labelled ? "img" : undefined}
        aria-label={labelled ? label : undefined}
        aria-hidden={labelled ? undefined : true}
      >
        {badge.short}
      </span>
    );
  }
  return (
    <span className={className} title={label}>
      <img src={logoUrl} alt={labelled ? label : ""} loading="lazy" decoding="async" onError={() => setFailedUrl(logoUrl)} />
    </span>
  );
}

// Logo und Name nebeneinander, z. B. in Karten-Metazeilen.
export function ChainName({ chainId, name, size = "sm" }: { chainId?: ChainId; name: string; size?: "sm" | "md" }) {
  const id = chainId ?? resolveChain(name);
  return (
    <span className="chain-name">
      <ChainLogo chainId={id} name={name} size={size} />
      <span>{id ? chainName(id) : name}</span>
    </span>
  );
}

export function AppPriceBadge({ price }: { price: PriceObservation }) {
  const { t } = useLanguage();
  if (!price.requiresApp) return null;
  const appName = price.appName ?? `${retailerLabel(price.retailer)}-App`;
  const details = [
    price.couponActivationRequired ? t("item.coupon") : null,
    price.personalized ? t("item.personalCoupon") : null
  ].filter(Boolean).join(" · ");
  return (
    <span className="app-price-badge" title={details || t("item.app.required", { app: appName })}>
      <BadgePercent size={12} aria-hidden="true" /> {t("item.app.required", { app: appName })}
    </span>
  );
}

// Packungsfoto, Foto loser Ware oder – ohne Foto – Schrift-Kachel bzw. Kategorie-Symbol auf Pastell
// (wie ProductImage in der App).
export function ProductVisual({ product, fallbackImage, iconSize = 40 }: {
  product: Pick<GroceryProduct, "category" | "imageUrl" | "imageKind"> & Partial<Pick<GroceryProduct, "name" | "brand" | "packageSize">>;
  fallbackImage?: Pick<GroceryProduct, "imageUrl" | "imageKind">;
  iconSize?: number;
}) {
  const { t } = useLanguage();
  const [failed, setFailed] = useState<string[]>([]);
  const slug = categorySlug(product.category);
  const image = [product, fallbackImage].find((candidate) => candidate?.imageUrl && !failed.includes(candidate.imageUrl));
  const url = image?.imageUrl;
  if (!url) {
    // Ab Kartengröße steht statt des bloßen Symbols eine Schrift-Kachel mit Marke, Name und Packung.
    if (product.name && iconSize >= 40) {
      return <ProductTile product={{ ...product, name: product.name }} size={iconSize >= 70 ? "large" : "card"} />;
    }
    return (
      <span className="visual visual-icon" style={{ background: categoryTint(slug, { surface: true }) }}>
        <CategoryIcon slug={slug} size={iconSize} />
      </span>
    );
  }
  return (
    <span className={image.imageKind === "produce" ? "visual visual-photo cover" : "visual visual-photo"}>
      {/* KI-Bilder ohne sichtbares Kennzeichen (Betreiberentscheidung 08.12.2026); Hinweis auf „Datenquellen“. */}
      <img src={url} alt={image.imageKind === "ai_packshot" ? t("item.aiImage") : ""} loading="lazy" decoding="async" onError={() => setFailed((current) => [...current, url])} />
    </span>
  );
}

// Schrift-Kachel für Artikel ohne brauchbares Foto (Betreiberentscheidung 11.12.2026): Etikett mit Marke,
// Name ohne Marke und Packung auf der Kategoriefarbe. Rein dekorativ – Titel und Größe stehen an der Karte.
export function ProductTile({ product, size = "card" }: {
  product: { category: string; name: string; brand?: string | null; packageSize?: string | null };
  size?: "mini" | "card" | "large";
}) {
  const slug = categorySlug(product.category);
  const { brand, name, packageSize } = tileLines(product);
  const iconSize = size === "large" ? 34 : size === "card" ? 20 : 16;
  return (
    <span className={`visual visual-tile visual-tile-${size}`} style={{ background: categoryTint(slug, { surface: true }) }} aria-hidden="true">
      <CategoryIcon slug={slug} size={iconSize} />
      <span className="visual-tile-label">
        {brand ? <span className="visual-tile-brand">{brand}</span> : null}
        {size === "mini" && brand ? null : <span className="visual-tile-name">{name}</span>}
        {packageSize ? <span className="visual-tile-size">{packageSize}</span> : null}
      </span>
    </span>
  );
}

export function Kicker({ children, as: Tag = "p" }: { children: ReactNode; as?: "p" | "h2" | "h3" }) {
  return <Tag className="kicker">{children}</Tag>;
}
