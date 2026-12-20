import { router } from 'expo-router';
import { memo, useState } from 'react';
import { AccessibilityInfo, Animated, Pressable, useWindowDimensions, View } from 'react-native';

import { ProductImage } from '@/components/product-image';
import { AppText, DisplayText, Icon, MAX_TEXT_SCALE, MetaTag, ObservedDate, observationText } from '@/components/ui';
import { Colors, Radius, TOUCH } from '@/constants/theme';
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

// Feste Fächer jeder Produktkachel in Rastern und Reihen (docs/UX_V3_EINFACH.md, „Angebote auf Produktkarten
// einheitlich“): Bild, Name (immer zwei Zeilen Platz), Packung (eine Zeile), Preis (eine Zeile), Fuß „Kette | Datum“
// unten bündig. Die Höhen wachsen mit der Systemschrift wie der Text (höchstens 1,25-fach, siehe AppText), so sind
// alle Karten einer Reihe gleich hoch. Listenzeilen und Produktseite haben ihr eigenes Format.
const NAME_LINE = 17;
const PACK_LINE = 16;
const PRICE_LINE = 26;
const FOOTER_LINE = 18;
export const TILE_IMAGE = 104;
const TILE_GAP = 6;

function useTileScale(): number {
  const { fontScale } = useWindowDimensions();
  return Math.min(fontScale || 1, MAX_TEXT_SCALE);
}

// Angebotsfeld oben links auf dem Bild, gegenüber dem Eckknopf: „−41 %“ oder „Angebot“, immer gleich hoch.
function OfferBadge({ label }: { label: string }) {
  return (
    <View testID="offer-badge" style={{
      position: 'absolute', top: 8, left: 8, height: 24, justifyContent: 'center', paddingHorizontal: 7,
      borderRadius: 6, backgroundColor: Colors.action,
    }}>
      <AppText size={13} weight="extrabold" color="#FFFFFF" maxFontSizeMultiplier={1} style={{ lineHeight: 16, fontVariant: ['tabular-nums'] }}>
        {label}
      </AppText>
    </View>
  );
}

// Name, Packung, Preis und Fuß einer Kachel. `footer: false` lässt den Fuß weg (dort steht dann „Preis melden“).
export function TileDetails({ product, observation, hideChain, footer = true }: {
  product: Pick<Product, 'packageSize'> & { title: string }; observation?: PriceObservation; hideChain?: boolean; footer?: boolean;
}) {
  const scale = useTileScale();
  const offer = offerBadgeLabel(observation);
  const regular = observation?.regularPrice && observation.regularPrice > observation.price ? formatEuro(observation.regularPrice) : undefined;
  return (
    <>
      <AppText weight="bold" size={13} numberOfLines={2} style={{ lineHeight: NAME_LINE, minHeight: NAME_LINE * 2 * scale }}>{product.title}</AppText>
      <AppText size={12} color={Colors.textSecondary} numberOfLines={1} style={{ lineHeight: PACK_LINE, minHeight: PACK_LINE * scale }}>
        {product.packageSize}
      </AppText>
      {/* Preisfach: eine Zeile, Angebotspreis und klein der durchgestrichene Normalpreis auf derselben Grundlinie. */}
      <View testID="tile-price" style={{ height: PRICE_LINE * scale, flexDirection: 'row', alignItems: 'baseline', gap: 6, overflow: 'hidden' }}>
        {observation ? (
          <>
            <DisplayText size={21} numberOfLines={1} color={offer ? Colors.offerPrice : Colors.priceText} style={{ lineHeight: PRICE_LINE, flexShrink: 0 }}>
              {formatEuro(observation.price)}
            </DisplayText>
            {regular ? (
              <AppText size={12} numberOfLines={1} color={Colors.textSecondary} style={{ lineHeight: PACK_LINE, flexShrink: 1, textDecorationLine: 'line-through' }}>
                {regular}
              </AppText>
            ) : null}
          </>
        ) : (
          <AppText weight="bold" size={13} numberOfLines={1} color={Colors.textSecondary} style={{ lineHeight: PRICE_LINE }}>{NO_PRICE_LABEL}</AppText>
        )}
      </View>
      {footer ? (
        <View testID="tile-footer" style={{ height: FOOTER_LINE * scale, marginTop: 'auto', justifyContent: 'center' }}>
          {observation ? <PriceFooter observation={observation} hideChain={hideChain} /> : null}
        </View>
      ) : null}
    </>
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

// Runder Eckknopf (UX v3, docs/UX_V3_EINFACH.md „Produktkarte und Produktseite“): 44 dp, mittig auf der oberen
// Kartenkante, 10 dp vor der rechten Kante. Auf Android reicht die Tippfläche mit hitSlop bis 48 dp. Damit Android
// den Knopf weder abschneidet noch Tipps außerhalb der Elterngrenzen verliert, liegt er ganz in einer Hülle; die
// Karte beginnt darin um CARD_TOP tiefer. Karten ohne Knopf in derselben Reihe rücken um CARD_TOP nach unten.
const KNOB = 44;
const KNOB_SLOP = (TOUCH - KNOB) / 2;
export const CARD_TOP = KNOB / 2 + KNOB_SLOP;

// Korb mit Plus wie das Korb-Symbol der App (Tab „Korb“), das Plus oben rechts über dem Henkel.
function BasketPlusIcon() {
  return (
    <View style={{ width: 32, height: 30, transform: [{ translateX: 2 }, { translateY: -2 }] }}>
      <View style={{ position: 'absolute', left: 0, top: 6 }}>
        <Icon name={{ ios: 'basket', android: 'shopping_basket', web: 'shopping_basket' }} size={24} color={Colors.text} />
      </View>
      <View style={{ position: 'absolute', left: 15, top: 0 }}>
        <Icon name={{ ios: 'plus', android: 'add', web: 'add' }} size={17} color={Colors.text} />
      </View>
    </View>
  );
}

// Nicht im Korb: Butter mit Korb-Plus, legt ein Stück hinein und ploppt kurz auf (nicht bei „Bewegung reduzieren“).
// Im Korb: Aktion-Rot mit Haken (Menge 1) oder Zahl (ab 2); öffnet die Produktseite mit der Mengenwahl.
function BasketKnob({ title, quantity, onAdd, onOpen }: { title: string; quantity: number; onAdd: () => void; onOpen: () => void }) {
  const [scale] = useState(() => new Animated.Value(1));
  const pop = () => {
    AccessibilityInfo.isReduceMotionEnabled().then((reduced) => {
      if (reduced) return;
      Animated.sequence([
        Animated.timing(scale, { toValue: 1.15, duration: 90, useNativeDriver: true }),
        Animated.spring(scale, { toValue: 1, friction: 5, tension: 180, useNativeDriver: true }),
      ]).start();
    }, () => undefined);
  };
  const inBasket = quantity > 0;
  return (
    <Animated.View style={{ position: 'absolute', top: KNOB_SLOP, right: 10, transform: [{ scale }] }}>
      <Pressable
        testID="product-card-knob"
        onPress={inBasket ? onOpen : () => {
          onAdd();
          pop();
        }}
        hitSlop={KNOB_SLOP}
        accessibilityRole="button"
        accessibilityLabel={inBasket ? `${title}, ${quantity} im Korb, Menge ändern` : `${title} in den Korb legen`}
        style={({ pressed }) => ({
          width: KNOB, height: KNOB, borderRadius: KNOB / 2, alignItems: 'center', justifyContent: 'center',
          backgroundColor: inBasket ? (pressed ? Colors.actionPressed : Colors.action) : (pressed ? Colors.butterSoft : Colors.butter),
          boxShadow: inBasket ? undefined : '0 2px 6px rgba(45, 27, 61, 0.18)',
        })}>
        {!inBasket ? <BasketPlusIcon /> : quantity === 1 ? (
          <Icon name={{ ios: 'checkmark', android: 'check', web: 'check' }} size={26} color="#FFFFFF" />
        ) : (
          <AppText weight="extrabold" size={quantity > 9 ? 16 : 18} color="#FFFFFF" maxFontSizeMultiplier={1} style={{ fontVariant: ['tabular-nums'] }}>
            {quantity}
          </AppText>
        )}
      </Pressable>
    </Animated.View>
  );
}

// Die Produktfläche öffnet die Details. Der runde Eckknopf oben rechts legt den Artikel in den Korb.
export const ProductCard = memo(function ProductCard({ product, width = 150, storeId, storeIds, hideChain, onOpen, onImageError }: ProductCardProps) {
  const { addToCart, activeStoreIds, nearby, cart } = useAppState();
  const scale = useTileScale();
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
    <View style={{ width, paddingTop: CARD_TOP }}>
      <View style={{ flexGrow: 1, padding: 10, gap: TILE_GAP, borderRadius: Radius.card, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.card }}>
        <Pressable
          onPress={open}
          accessibilityRole="button"
          accessibilityLabel={productAccessibilityLabel(product, best, { hideChain })}
          style={({ pressed }) => ({ flexGrow: 1, gap: TILE_GAP, opacity: pressed ? 0.85 : 1 })}>
          <View style={{ height: TILE_IMAGE }}>
            <ProductImage product={product} thumbnail iconSize={54} onImageError={onImageError ? () => onImageError(product.id) : undefined}
              style={{ flex: 1, borderRadius: Radius.medium, backgroundColor: Colors.card }} />
            {offer ? <OfferBadge label={offer} /> : null}
          </View>
          <TileDetails product={{ title, packageSize: product.packageSize }} observation={best} hideChain={hideChain} footer={!report} />
        </Pressable>
        {/* Ohne Preis steht „Preis melden“ im Fuß; die Tippfläche reicht über hitSlop bis 48 dp. */}
        {report ? (
          <Pressable onPress={report} hitSlop={Math.max(0, (TOUCH - FOOTER_LINE * scale) / 2)}
            accessibilityRole="link" accessibilityLabel={`Preis melden für ${title}`} style={{ height: FOOTER_LINE * scale, justifyContent: 'center' }}>
            <AppText weight="bold" size={13} color={Colors.primary} numberOfLines={1} style={{ lineHeight: FOOTER_LINE, textDecorationLine: 'underline' }}>Preis melden</AppText>
          </Pressable>
        ) : null}
      </View>
      <BasketKnob title={title} quantity={quantity} onAdd={add} onOpen={open} />
    </View>
  );
});
