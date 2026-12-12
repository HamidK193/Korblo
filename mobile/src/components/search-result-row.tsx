import { Pressable, View } from 'react-native';
import { ProductImage } from '@/components/product-image';
import { AppText, Icon, ObservationLine, ObservedDate, StoreBadge } from '@/components/ui';
import { Colors, Inset, Radius, Spacing, TOUCH } from '@/constants/theme';
import type { Product, PriceObservation } from '@/data/products';
import { formatEuro, unitPriceLabel } from '@/lib/pricing';
import { productTitle } from '@/lib/product-title';
import { NO_PRICE_LABEL, type ComparableBasic } from '@/lib/unpriced';

export function SearchResultRow({ product, observation, comparable, onPress, onAdd, onOpenComparable, onReport }: {
  product: Product; observation?: PriceObservation; comparable?: ComparableBasic;
  onPress: () => void; onAdd: () => void; onOpenComparable?: (basicId: string) => void; onReport?: () => void;
}) {
  // Ohne jeden Preis: „Noch kein Preis“, vergleichbarer Basics-Preis und „Preis melden“.
  // Hat der Artikel woanders einen Preis, nur nicht in den gewählten Märkten, steht das dabei.
  const unpriced = !observation && !product.prices.length && product.hasPrice !== true;
  // Zeile, „+“ und die Aktionen darunter sind Geschwister: verschachtelte Knöpfe sind im Web ungültig.
  return <View style={{ gap: Spacing.two, backgroundColor: Colors.card, borderRadius: Radius.large, padding: Inset.compact, borderWidth: 1, borderColor: Colors.border }}>
    <View style={{ flexDirection: 'row', gap: Spacing.three, alignItems: 'center' }}>
      <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={productTitle(product)}
        style={{ flex: 1, flexDirection: 'row', gap: Spacing.three, alignItems: 'center' }}>
        <ProductImage product={product} style={{ width: 64, height: 64 }} thumbnail />
        <View style={{ flex: 1, gap: 4 }}>
          <AppText weight="bold" size={15}>{productTitle(product)}</AppText>
          <AppText size={12}>{product.packageSize}</AppText>
          {observation ? <>
            <StoreBadge storeId={observation.storeId} />
            <AppText weight="bold">{formatEuro(observation.price)} · {unitPriceLabel(product, observation.price)}</AppText>
            <ObservationLine observation={observation} />
          </> : <AppText size={12} weight={unpriced ? 'bold' : 'regular'} color={Colors.textSecondary}>
            {unpriced ? NO_PRICE_LABEL : 'Noch kein Preis in deinen Märkten'}
          </AppText>}
        </View>
      </Pressable>
      <Pressable onPress={onAdd} accessibilityRole="button" accessibilityLabel={`${productTitle(product)} in den Korb legen`}
        style={{ minWidth: TOUCH, minHeight: TOUCH, alignItems: 'center', justifyContent: 'center' }}><AppText size={24}>+</AppText></Pressable>
    </View>
    {unpriced && (comparable || onReport) ? <View style={{ gap: Spacing.two, paddingLeft: 64 + Spacing.three, alignItems: 'flex-start' }}>
      {/* Vergleichspreis mit dem Datum seiner Beobachtung („03.12.26“, klein rechts). */}
      {comparable && onOpenComparable ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.two, alignSelf: 'stretch' }}>
        <Pressable onPress={() => onOpenComparable(comparable.basicId)} accessibilityRole="link"
          accessibilityHint="Öffnet den Produkttyp mit den Preisen je Markt." style={{ flexShrink: 1, minHeight: TOUCH, justifyContent: 'center' }}>
          <AppText size={13} weight="semibold" color={Colors.priceText} style={{ textDecorationLine: 'underline' }}>{comparable.text}</AppText>
        </Pressable>
        <ObservedDate observation={{ observedAt: comparable.observedAt, demo: false }} style={{ marginLeft: 'auto' }} />
      </View> : null}
      {onReport ? <Pressable onPress={onReport} accessibilityRole="button" accessibilityLabel={`Preis melden für ${productTitle(product)}`}
        style={({ pressed }) => ({
          flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: TOUCH, paddingHorizontal: 14,
          borderRadius: Radius.pill, borderWidth: 1.5, borderColor: Colors.text,
          backgroundColor: pressed ? Colors.butterSoft : Colors.card,
        })}>
        <Icon name={{ ios: 'camera', android: 'photo_camera', web: 'photo_camera' }} size={16} />
        <AppText weight="bold" size={13}>Preis melden</AppText>
      </Pressable> : null}
    </View> : null}
  </View>;
}
