import { ProductImage } from '@/components/product-image';
import { Link, router } from 'expo-router';
import { Pressable, ScrollView, View } from 'react-native';

import { ListState } from '@/components/system-states';
import { AppText, DisplayText, Icon, PriceLevelPill, ObservationLine, StoreBadge } from '@/components/ui';
import { Colors, PAGE, Radius, Spacing, Inset, TOUCH } from '@/constants/theme';
import { useAndroidInsets } from '@/lib/android-insets';
import { cheapestPrice, formatEuro, priceLevel } from '@/lib/pricing';
import { productTitle } from '@/lib/product-title';
import { usePricedProducts } from '@/lib/use-basket';
import { useAppState } from '@/state/app-state';

export default function FavoritesScreen({ header }: { header?: React.ReactNode }) {
  const { favorites, toggleFavorite, addToCart, activeStoreIds } = useAppState();
  const top = useAndroidInsets().top;
  // Dieselben Preise wie in der Liste (Basics je Kette, ohne Demo-Preise neben echten).
  const { products } = usePricedProducts(favorites);
  const items = products.filter((product) => favorites.includes(product.id));

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: Colors.background }}
      contentContainerStyle={{ paddingHorizontal: PAGE, paddingTop: Spacing.three + top, gap: Spacing.four, paddingBottom: Spacing.six }}>
      {header}
      <View style={{ gap: 4 }}>
        <DisplayText size={28} accessibilityRole="header">
          Favoriten
        </DisplayText>
        <AppText size={14} color={Colors.textSecondary}>
          Behalte die Preise deiner Lieblingsprodukte im Blick. Für einen Wunschpreis setzt du im Produkt einen Preisalarm.
        </AppText>
      </View>

      {items.length === 0 ? (
        <ListState
          status="empty"
          title="Noch keine Favoriten"
          text="Tippe im Produkt auf das Herz, um es hier zu speichern."
          onRetry={() => router.push('/suche')}
          actionLabel="Produkte suchen"
        />
      ) : null}

      {items.map((product) => {
        const best = product.prices.length ? cheapestPrice(product, activeStoreIds) : undefined;
        const level = best && product.history.length ? priceLevel(product, activeStoreIds) : undefined;
        return (
          // Link und Knöpfe sind Geschwister: verschachtelte Knöpfe sind im Web ungültig.
          <View key={product.id} style={{ backgroundColor: Colors.card, borderRadius: Radius.card, padding: Inset.card, gap: Spacing.three }}>
            <View style={{ flexDirection: 'row', gap: Spacing.three, alignItems: 'center' }}>
              <Link href={{ pathname: '/produkt/[id]', params: { id: product.id } }} asChild>
                <Pressable accessibilityRole="button" style={{ flex: 1, flexDirection: 'row', gap: Spacing.three, alignItems: 'center' }}>
                  <ProductImage product={product} style={{ width: 64, height: 64 }} thumbnail />
                  <View style={{ flex: 1, gap: 3 }}>
                    <AppText weight="bold" size={15} numberOfLines={1}>
                      {productTitle(product)}
                    </AppText>
                    {best ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <DisplayText size={20} color={Colors.priceText}>
                        {formatEuro(best.price)}
                      </DisplayText>
                      <StoreBadge storeId={best.storeId} />
                    </View> : <AppText size={12} color={Colors.textSecondary}>Keine Preisbeobachtung</AppText>}
                    {best ? <ObservationLine observation={best} /> : null}
                  </View>
                </Pressable>
              </Link>
              <Pressable onPress={() => toggleFavorite(product.id)} accessibilityRole="button" accessibilityLabel={`${productTitle(product)} aus Favoriten entfernen`}
                style={{ minWidth: TOUCH, minHeight: TOUCH, alignItems: 'center', justifyContent: 'center' }}>
                <Icon name={{ ios: 'heart.fill', android: 'favorite', web: 'favorite' }} size={22} color={Colors.primary} />
              </Pressable>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              {level ? <PriceLevelPill level={level.level} percent={Math.abs(level.percentVsAverage)} /> : null}
              <Pressable
                onPress={() => addToCart(product.id)}
                accessibilityRole="button"
                accessibilityLabel={`${productTitle(product)} in den Korb legen`}
                style={({ pressed }) => ({
                  minHeight: TOUCH,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 4,
                  marginLeft: 'auto',
                  backgroundColor: pressed ? Colors.actionPressed : Colors.action,
                  borderRadius: Radius.pill,
                  paddingHorizontal: Inset.chipH,
                  paddingVertical: Inset.chipV,
                })}>
                <Icon name={{ ios: 'plus', android: 'add', web: 'add' }} size={16} color="#FFFFFF" />
                <AppText weight="bold" size={13} color="#FFFFFF">
                  In den Korb
                </AppText>
              </Pressable>
            </View>
          </View>
        );
      })}
    </ScrollView>
  );
}
