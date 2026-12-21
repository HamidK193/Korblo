import { useLanguage } from "./locales/LanguageProvider";
import { localizeMessage, numberMessage } from "./locales/messages";
import { Clock, MapPin, X } from "lucide-react";
import { chainName, chains, type ChainId } from "./chains";
import { distanceLabel } from "./basketText";
import type { StoreInfo } from "./stores";
import { ChainLogo } from "./ui";
import { ScrollRail } from "./ScrollRail";

export type ShopChain = { id: ChainId; count: number };

// Markt-Ansicht: Kopf mit Logo und nächster Filiale. Die Marktauswahl (options) nur ohne
// Standort; mit Standort wechselt man über die Märkte „In deiner Nähe“ oben.
// Gezeigt werden beobachtete Preise dieser Kette, kein vollständiges Sortiment.
export function ShopHeader({ chainId, store, count, options, onChoose, onClear }: {
  chainId: ChainId;
  store?: StoreInfo;
  count: number;
  options: ShopChain[];
  onChoose: (chainId: ChainId) => void;
  onClear: () => void;
}) {
  const { t } = useLanguage();
  const name = chainName(chainId);
  return (
    <div className="shop-head">
      <div className="shop-head-main">
        <ChainLogo chainId={chainId} size="lg" />
        <div className="shop-head-text">
          <h1 id="products-title" className="display-title">{name}</h1>
          <p className="muted">
            {count
              ? t("store.prices", { items: numberMessage(t, "basket.items.one", "basket.items.other", count), name })
              : t("store.prices.none", { name })}
          </p>
          {store ? (
            <p className="shop-head-store">
              <span className="shop-head-fact">
                <MapPin size={15} aria-hidden="true" />
                <span>{t("store.nearest", { distance: distanceLabel(store.distanceKm) })}{store.address ? ` · ${localizeMessage(t, store.address)}` : ""}</span>
              </span>
              {store.openingHours ? (
                <span className="shop-head-fact">
                  <Clock size={15} aria-hidden="true" />
                  <span className="shop-head-hours" title={localizeMessage(t, store.openingHours)}>{localizeMessage(t, store.openingHours)}</span>
                </span>
              ) : null}
            </p>
          ) : null}
        </div>
        <button className="icon-button shop-head-close" type="button" onClick={onClear} aria-label={t("store.all.show")}>
          <X size={20} aria-hidden="true" />
        </button>
      </div>
      {options.length ? <ShopSwitch chainId={chainId} options={options} onChoose={onChoose} onClear={onClear} /> : null}
    </div>
  );
}

// Marktauswahl als Chip-Reihe; „Alle Märkte“ ist aktiv, solange keine Kette gewählt ist.
export function ShopSwitch({ chainId, options, onChoose, onClear }: {
  chainId: ChainId | null;
  options: ShopChain[];
  onChoose: (chainId: ChainId) => void;
  onClear: () => void;
}) {
  const { t } = useLanguage();
  return (
    <ScrollRail label={t("profile.markets.all")}>
      <nav className="chip-row shop-switch" aria-label={t("store.select")}>
        <button type="button" className={chainId ? "chip" : "chip active"} aria-pressed={!chainId} onClick={onClear}>{t("profile.markets.all")}</button>
        {options.map((option) => {
          const active = option.id === chainId;
          return (
            <button key={option.id} type="button" className={active ? "chip active" : "chip"} aria-pressed={active}
              onClick={() => onChoose(option.id)}>
              <ChainLogo chainId={option.id} size="sm" />
              {chainName(option.id)} <small>{option.count}</small>
            </button>
          );
        })}
      </nav>
    </ScrollRail>
  );
}

export function chainFromUrl(): ChainId | null {
  const value = new URLSearchParams(window.location.search).get("markt");
  return chains.find((chain) => chain.id === value)?.id ?? null;
}
