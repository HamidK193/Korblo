import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { ProductImage } from '@/components/product-image';
import { AppText, DisplayText, Icon, ObservationLine, Pill, observationText } from '@/components/ui';
import { Colors, Radius, TOUCH } from '@/constants/theme';
import type { Product } from '@/data/products';
import { getChain, type StoreId } from '@/data/stores';
import { cheapestPrice, discountPercent, formatEuro, scopedToNearby } from '@/lib/pricing';
import { productTitle } from '@/lib/product-title';
import { useAppState } from '@/state/app-state';

// Produktkarte wie „Gerade beobachtet“ im Konzept „Markt“: weiße Karte, Foto, Name · Größe,
// Preis in Tomate, unten links die Kette und unten rechts nur das Datum („03.12.26“). Rabatt und „+“ bleiben dezent.
// Mit storeId zeigt die Karte den Preis dieses Markts statt des guenstigsten. Preise zählen nur mit
// einer Filiale des Händlers im Umkreis (Netto je Händler).
export function ProductCard({ product, width = 150, storeId }: { product: Product; width?: number; storeId?: StoreId }) {
  const { addToCart, activeStoreIds, nearby } = useAppState();
  const { prices } = scopedToNearby(product, nearby);
  const best = (storeId && prices.find((price) => price.storeId === storeId)) || cheapestPrice({ ...product, prices }, activeStoreIds);
  // Noch ohne Preis (Katalogartikel): keine Karte statt Absturz.
  if (!best) return null;
  const discount = discountPercent(best);
  const title = productTitle(product);
  const add = () => addToCart(product.id);

  // Das „+“ liegt neben dem Karten-Knopf, nicht darin: verschachtelte Knöpfe sind im Web ungültig.
  return (
    <View style={{ width, borderRadius: Radius.card, backgroundColor: Colors.card }}>
      <Pressable
        onPress={() => router.push({ pathname: '/produkt/[id]', params: { id: product.id } })}
        accessibilityRole="button"
        accessibilityLabel={[
          `${title}, ${product.packageSize}`,
          `${formatEuro(best.price)}${best.regularPrice ? ` statt ${formatEuro(best.regularPrice)}` : ''}`,
          `bei ${getChain(best.storeId).name}`,
          observationText(best),
        ].join(', ')}
        accessibilityActions={[{ name: 'add', label: 'In den Korb legen' }]}
        onAccessibilityAction={(event) => {
          if (event.nativeEvent.actionName === 'add') add();
        }}
        style={({ pressed }) => ({
          flexGrow: 1,
          padding: 10,
          gap: 6,
          borderRadius: Radius.card,
          opacity: pressed ? 0.85 : 1,
        })}>
        <View style={{ height: 104 }}>
          <ProductImage product={product} thumbnail iconSize={54}
            style={{ flex: 1, borderRadius: Radius.medium, backgroundColor: Colors.card }} />
          {discount ? (
            <View style={{ position: 'absolute', top: 0, left: 0 }}>
              <Pill tone="butter" label={`-${discount} %`} />
            </View>
          ) : null}
        </View>
        <AppText weight="bold" size={13} numberOfLines={2} style={{ lineHeight: 17 }}>
          {title} · {product.packageSize}
        </AppText>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6, flexWrap: 'wrap' }}>
          <DisplayText size={21} color={Colors.priceText}>
            {formatEuro(best.price)}
          </DisplayText>
          {best.regularPrice ? (
            <AppText size={11} color={Colors.textSecondary} style={{ textDecorationLine: 'line-through' }}>
              {formatEuro(best.regularPrice)}
            </AppText>
          ) : null}
        </View>
        <ObservationLine observation={best} chain />
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${title} in den Korb legen`}
        onPress={add}
        hitSlop={(TOUCH - 30) / 2}
        style={({ pressed }) => ({
          position: 'absolute',
          right: 10,
          top: 84,
          width: 30,
          height: 30,
          borderRadius: 15,
          backgroundColor: pressed ? Colors.butter : Colors.butterSoft,
          alignItems: 'center',
          justifyContent: 'center',
        })}>
        <Icon name={{ ios: 'plus', android: 'add', web: 'add' }} size={14} color={Colors.priceText} />
      </Pressable>
    </View>
  );
}
