import { Pressable, View } from 'react-native';
import { ProductImage } from '@/components/product-image';
import { AppText, ObservationLine, StoreBadge } from '@/components/ui';
import { Colors, Inset, Radius, Spacing } from '@/constants/theme';
import type { Product, PriceObservation } from '@/data/products';
import { formatEuro, unitPriceLabel } from '@/lib/pricing';
import { productTitle } from '@/lib/product-title';

export function SearchResultRow({ product, observation, onPress, onAdd }: {
  product: Product; observation?: PriceObservation; onPress: () => void; onAdd: () => void;
}) {
  // Zeile und „+“ sind Geschwister: verschachtelte Knöpfe sind im Web ungültig.
  return <View style={{ flexDirection: 'row', gap: Spacing.three, backgroundColor: Colors.card, borderRadius: Radius.large, padding: Inset.compact, borderWidth: 1, borderColor: Colors.border, alignItems: 'center' }}>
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
        </> : <AppText size={12}>Keine Preisbeobachtung</AppText>}
      </View>
    </Pressable>
    <Pressable onPress={onAdd} accessibilityRole="button" accessibilityLabel={`${product.name} zur Einkaufsliste`} hitSlop={8}><AppText size={24}>+</AppText></Pressable>
  </View>;
}
