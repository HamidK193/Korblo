import { router } from 'expo-router';
import { memo } from 'react';
import { Pressable, View } from 'react-native';

import { ProductImage } from '@/components/product-image';
import { AppText, DisplayText, Icon, MetaTag, ObservedDate, OfferPrice, observationText } from '@/components/ui';
import { Colors, Radius, Spacing, TOUCH } from '@/constants/theme';
import { getProduct, rememberCatalogProducts, type PriceObservation, type Product } from '@/data/products';
import { getChain, type StoreId } from '@/data/stores';
import { isBasicTypeId } from '@/lib/basics';
import { cheapestPrice, formatEuro, offerBadgeLabel, scopedToNearby } from '@/lib/pricing';
import { productTitle } from '@/lib/product-title';
import { NO_PRICE_LABEL } from '@/lib/unpriced';
import { useAppState } from '@/state/app-state';

type ProductCardProps = {
  product: Product;
  width?: number;
  // Preis dieses Markts statt des günstigsten (Angebote, Markt-Seite).
  storeId?: StoreId;
  // Märkte für den günstigsten Preis; Standard: die aktiven Märkte.
  storeIds?: readonly StoreId[];
  // Kette unten links weglassen (Markt-Seite: alle Preise vom selben Markt).
  hideChain?: boolean;
  // Wird vor dem Öffnen des Produkts gerufen (die Suche merkt sich dann das Suchwort).
  onOpen?: (product: Product) => void;
  // Bild ließ sich nicht laden (Start blendet die Karte dann aus).
  onImageError?: (productId: string) => void;
};

// Gezeigter Preis einer Kachel oder Zeile: der Preis des Markts `storeId` oder der günstigste in `storeIds`.
// Preise zählen nur mit einer Filiale des Händlers im Umkreis (Netto je Händler).
export function shownPrice(
  product: Product,
  { storeId, storeIds, nearby }: { storeId?: StoreId; storeIds?: readonly StoreId[]; nearby: ReadonlySet<string> | null | undefined },
): PriceObservation | undefined {
  const { prices } = scopedToNearby(product, nearby ?? null);
  return (storeId && prices.find((price) => price.storeId === storeId)) || cheapestPrice({ ...product, prices }, storeIds ? [...storeIds] : undefined);
}

// Vorlesen wie sichtbar, gleich für Kachel und Zeile: „Name, Packung, Preis[ statt …], bei Kette, Datum“.
export function productAccessibilityLabel(
  product: Product, observation: PriceObservation | undefined,
  { hideChain, kindLabel }: { hideChain?: boolean; kindLabel?: string } = {},
): string {
  const regular = observation?.regularPrice && observation.regularPrice > observation.price ? ` statt ${formatEuro(observation.regularPrice)}` : '';
  return [
    `${productTitle(product)}, ${product.packageSize}`,
    kindLabel,
    observation ? `${formatEuro(observation.price)}${regular}` : NO_PRICE_LABEL,
    offerBadgeLabel(observation),
    observation && !hideChain ? `bei ${getChain(observation.storeId).name}` : undefined,
    observation ? observationText(observation) : undefined,
  ].filter(Boolean).join(', ');
}

// Fußzeile am Preis: links die Kette als Text und „Demo“, rechts nur das Datum („03.12.26“), ohne Logo.
export function PriceFooter({ observation, hideChain }: { observation: PriceObservation; hideChain?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
      <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 4 }}>
        {hideChain ? null : (
          <AppText size={11} color={Colors.textSecondary} numberOfLines={1} style={{ flexShrink: 1 }}>
            {getChain(observation.storeId).name}
          </AppText>
        )}
        {observation.demo ? <MetaTag label="Demo" /> : null}
      </View>
      <ObservedDate observation={observation} />
    </View>
  );
}

// Kompakte Aktion für schmale Suchzeilen.
export function AddButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={(TOUCH - 32) / 2}
      style={({ pressed }) => ({
        width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center',
        backgroundColor: pressed ? Colors.butterSoft : Colors.butter,
      })}>
      <Icon name={{ ios: 'plus', android: 'add', web: 'add' }} size={18} color={Colors.text} />
    </Pressable>
  );
}

// Die Produktfläche öffnet die Details. Die Korbaktion sitzt unabhängig davon unten auf jeder Kachel.
export const ProductCard = memo(function ProductCard({ product, width = 150, storeId, storeIds, hideChain, onOpen, onImageError }: ProductCardProps) {
  const { addToCart, activeStoreIds, nearby, cart } = useAppState();
  const best = shownPrice(product, { storeId, storeIds: storeIds ?? activeStoreIds, nearby });
  const offer = offerBadgeLabel(best);
  const title = productTitle(product);
  const quantity = cart.find((line) => line.productId === product.id)?.quantity ?? 0;
  // Karten aus start_page kennt die App erst, wenn alle Preise geladen sind: Damit der Korb den Artikel schon vorher
  // zeigt, merkt sie ihn hier (bekannte Artikel bleiben unverändert).
  const add = () => {
    if (!getProduct(product.id)) rememberCatalogProducts([product]);
    addToCart(product.id);
  };
  const open = () => {
    onOpen?.(product);
    router.push({ pathname: '/produkt/[id]', params: { id: product.id } });
  };
  // „Preis melden“ nur bei Artikeln ohne Preis (Produkttypen haben dafür keinen Weg).
  const report = best || isBasicTypeId(product.id) ? undefined
    : () => router.push({ pathname: '/preis-melden/[id]', params: { id: product.id } });
  return (
    <View style={{ width, padding: 10, gap: Spacing.two, borderRadius: Radius.card, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.card }}>
      <Pressable
        onPress={open}
        accessibilityRole="button"
        accessibilityLabel={productAccessibilityLabel(product, best, { hideChain })}
        style={({ pressed }) => ({ flexGrow: 1, gap: 6, opacity: pressed ? 0.85 : 1 })}>
        <View style={{ height: 104 }}>
          <ProductImage product={product} thumbnail iconSize={54} onImageError={onImageError ? () => onImageError(product.id) : undefined}
            style={{ flex: 1, borderRadius: Radius.medium, backgroundColor: Colors.card }} />
        </View>
        <AppText weight="bold" size={13} numberOfLines={2} style={{ lineHeight: 17 }}>{title}</AppText>
        <AppText size={12} color={Colors.textSecondary}>{product.packageSize}</AppText>
        <View style={[
          { marginTop: 'auto', gap: 6 },
          offer ? { padding: 6, backgroundColor: Colors.offerSurface, borderRadius: Radius.medium } : undefined,
        ]}>
          {best && offer ? (
            <OfferPrice observation={best} label={offer} size={21} />
          ) : best ? (
            <DisplayText size={21} color={Colors.priceText}>{formatEuro(best.price)}</DisplayText>
          ) : (
            <AppText weight="bold" size={13} color={Colors.textSecondary}>{NO_PRICE_LABEL}</AppText>
          )}
          {best ? <PriceFooter observation={best} hideChain={hideChain} /> : null}
        </View>
      </Pressable>
      {report ? (
        <Pressable onPress={report}
          accessibilityRole="link" accessibilityLabel={`Preis melden für ${title}`} style={{ minHeight: TOUCH, justifyContent: 'center' }}>
          <AppText weight="bold" size={13} color={Colors.primary} style={{ textDecorationLine: 'underline' }}>Preis melden</AppText>
        </Pressable>
      ) : null}
      <Pressable
        onPress={add}
        accessibilityRole="button"
        accessibilityLabel={quantity ? `${title}, ${quantity} im Korb, eine weitere Packung hinzufügen` : `${title} in den Korb legen`}
        style={({ pressed }) => ({
          minHeight: TOUCH, flexDirection: 'row', gap: 6, paddingVertical: Spacing.one, paddingHorizontal: Spacing.two,
          alignItems: 'center', justifyContent: 'center', borderRadius: Radius.medium,
          backgroundColor: pressed || quantity ? Colors.butterSoft : Colors.butter,
        })}>
        <Icon name={quantity
          ? { ios: 'checkmark', android: 'check', web: 'check' }
          : { ios: 'cart', android: 'shopping_cart', web: 'shopping_cart' }} size={17} />
        <AppText size={13} weight="extrabold" style={{ flexShrink: 1, textAlign: 'center' }}>
          {quantity ? 'Im Korb' : 'In den Korb'}
        </AppText>
      </Pressable>
    </View>
  );
});
