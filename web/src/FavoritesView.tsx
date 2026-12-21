import { Heart, Plus, Search } from "lucide-react";
import type { GroceryProduct } from "./data";
import type { PriceWithStore } from "./comparison";
import { NBSP } from "./format";
import { useLanguage } from "./locales/LanguageProvider";
import { localizedPackage } from "./locales/catalogLabels";
import { retailerLabel } from "./chains";
import { displayTitle } from "./productTitle";
import { AppPriceBadge, ChainName, ObservedDate, OfferPrice, ProductVisual } from "./ui";
import "./einkauf.css";

// Favoriten im Korb (wie mobile/src/components/list-favorites.tsx): Lieblingsprodukte mit günstigstem Preis,
// Herz zum Entfernen, „In den Korb“. Für einen Wunschpreis gibt es im Produkt den Preisalarm.
export function FavoritesView({ products, priceOf, inCart, onOpen, onAdd, onRemove, onBrowse }: {
  products: GroceryProduct[];
  priceOf: (product: GroceryProduct) => PriceWithStore | undefined;
  inCart: (productId: string) => number;
  onOpen: (productId: string) => void;
  onAdd: (productId: string) => void;
  onRemove: (productId: string) => void;
  onBrowse: () => void;
}) {
  const { t } = useLanguage();
  if (!products.length) {
    return (
      <div className="empty-card korb-empty">
        <span className="korb-empty-icon" aria-hidden="true"><Heart size={28} /></span>
        <h2 className="display-title">{t("favorites.empty")}</h2>
        <p>{t("favorites.empty.help")}</p>
        <button className="button button-primary" type="button" onClick={onBrowse}>
          <Search size={17} aria-hidden="true" /> {t("search.input")}
        </button>
      </div>
    );
  }
  return (
    <>
      <p className="note favorites-intro">{t("favorites.help")}</p>
      <ul className="favorites">
        {products.map((product) => {
          const title = displayTitle(product);
          const size = localizedPackage(t, product.packageSize);
          const price = priceOf(product);
          const quantity = inCart(product.id);
          return (
            <li key={product.id} className="favorite">
              <button className="favorite-open" type="button" aria-haspopup="dialog" onClick={() => onOpen(product.id)}>
                <span className="favorite-visual"><ProductVisual product={product} iconSize={24} /></span>
                <span className="favorite-copy">
                  <strong>{title}{size ? <span className="muted">{NBSP}· {size}</span> : null}</strong>
                  {price ? (
                    <>
                      <OfferPrice price={price} />
                      <AppPriceBadge price={price} />
                      <span className="card-meta">
                        <ChainName chainId={price.chainId} name={retailerLabel(price.retailer)} />
                        <ObservedDate value={price.observedAt} />
                      </span>
                    </>
                  ) : <small className="muted">{t("favorites.price.none")}</small>}
                </span>
              </button>
              <div className="favorite-actions">
                <button className="icon-button favorite-heart" type="button" onClick={() => onRemove(product.id)} aria-label={t("favorites.remove.item", { name: title })} title={t("detail.favorite.remove")}>
                  <Heart size={20} aria-hidden="true" fill="currentColor" />
                </button>
                <button className="button button-primary favorite-add" type="button" onClick={() => onAdd(product.id)} aria-label={t("basket.item.add.aria", { name: title })}>
                  <Plus size={16} aria-hidden="true" /> {quantity ? t("favorites.added", { count: quantity }) : t("basket.item.add")}
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}
