import { router, Stack, useLocalSearchParams } from 'expo-router';
import { Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ProductImage } from '@/components/product-image';
import { AppText, CheckCircle, DisplayText, Kicker, MetaTag, observationText, ObservedDate, StoreBadge } from '@/components/ui';
import { Colors, PAGE, Radius, Spacing, TOUCH } from '@/constants/theme';
import { categories } from '@/data/products';
import type { StoreId } from '@/data/stores';
import { formatEuro } from '@/lib/pricing';
import { productTitle } from '@/lib/product-title';
import { useBasketProducts } from '@/lib/use-basket';
import { useAppState } from '@/state/app-state';

// Einkaufen im Markt: Artikel nach Kategorie, Zeilen und Abhaken-Kreise wie in der Liste.
export default function ShoppingModeScreen() {
  const { markt } = useLocalSearchParams<{ markt: StoreId }>();
  const { cart, checked, toggleChecked, finishShopping, getStore } = useAppState();
  const { products, find } = useBasketProducts();
  const store = getStore(markt);

  const lines = cart.flatMap((line) => {
    const product = find(line.productId);
    return product ? [{ line, product, observation: product.prices.find((item) => item.storeId === store.id) }] : [];
  });
  const done = lines.filter(({ line }) => checked.includes(line.productId)).length;
  const estimate = lines.reduce((sum, { line, observation }) => (observation ? sum + observation.price * line.quantity : sum), 0);
  const demo = lines.some(({ observation }) => observation?.demo);
  const progress = lines.length ? done / lines.length : 0;

  const groups = categories
    .map((category) => ({ category, items: lines.filter(({ product }) => product.categoryId === category.id) }))
    .filter((group) => group.items.length > 0);

  return (
    <View style={{ flex: 1, backgroundColor: Colors.background }}>
      <Stack.Screen options={{ title: 'Einkaufsmodus', headerLargeTitle: false }} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: PAGE, paddingTop: Spacing.three, paddingBottom: Spacing.five, gap: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.three }}>
          <StoreBadge storeId={store.id} size="large" />
          <View style={{ flex: 1 }}>
            <DisplayText size={26} accessibilityRole="header" style={{ lineHeight: 30 }}>
              Einkaufen bei {store.name}
            </DisplayText>
            <AppText size={13} color={Colors.textSecondary}>
              {done} von {lines.length} erledigt · ca. {formatEuro(estimate)}
            </AppText>
          </View>
        </View>

        <View
          accessibilityRole="progressbar"
          accessibilityLabel="Fortschritt"
          accessibilityValue={{ min: 0, max: lines.length, now: done }}
          style={{ height: 8, borderRadius: 4, backgroundColor: Colors.divider, overflow: 'hidden', marginBottom: Spacing.one }}>
          <View style={{ width: `${progress * 100}%`, height: '100%', borderRadius: 4, backgroundColor: Colors.greenFill }} />
        </View>

        {groups.map(({ category, items }) => (
          <View key={category.id} style={{ gap: Spacing.two }}>
            <Kicker style={{ marginTop: Spacing.two }}>{category.label}</Kicker>
            {items.map(({ line, product, observation }) => {
              const isChecked = checked.includes(product.id);
              const title = productTitle(product);
              const detail = observation
                ? [observation.offerName, `${line.quantity} × ${formatEuro(observation.price)}`].filter(Boolean).join(' · ')
                : `Bei ${store.name} kein Preis bekannt`;
              return (
                <Pressable
                  key={product.id}
                  onPress={() => toggleChecked(product.id)}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: isChecked }}
                  accessibilityLabel={`${line.quantity} × ${title}, ${product.packageSize}. ${detail}${observation ? `, ${observationText(observation)}` : ''}`}
                  style={({ pressed }) => ({
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 12,
                    minHeight: 64,
                    paddingVertical: 8,
                    paddingLeft: 8,
                    paddingRight: 14,
                    borderRadius: Radius.row,
                    backgroundColor: pressed ? Colors.butterSoft : Colors.card,
                  })}>
                  <View style={{ width: TOUCH, height: TOUCH, alignItems: 'center', justifyContent: 'center' }}>
                    <CheckCircle checked={isChecked} />
                  </View>
                  <ProductImage product={product} thumbnail iconSize={22}
                    style={{ width: TOUCH, height: TOUCH, backgroundColor: Colors.card, opacity: isChecked ? 0.55 : 1 }} />
                  <View style={{ flex: 1, gap: 1 }}>
                    <AppText weight="extrabold" size={15} numberOfLines={2} color={isChecked ? Colors.textSecondary : Colors.text}
                      style={{ textDecorationLine: isChecked ? 'line-through' : 'none' }}>
                      {line.quantity} × {title} · {product.packageSize}
                    </AppText>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 4, flexWrap: 'wrap' }}>
                        <AppText size={12} weight={observation ? 'regular' : 'bold'} color={observation ? Colors.textSecondary : Colors.warningText}
                          style={{ flexShrink: 1 }}>
                          {detail}
                        </AppText>
                        {observation?.demo ? <MetaTag label="Demo" /> : null}
                      </View>
                      {observation ? <ObservedDate observation={observation} /> : null}
                    </View>
                  </View>
                  {observation ? (
                    <DisplayText size={18} color={isChecked ? Colors.textSecondary : Colors.text}>
                      {formatEuro(observation.price * line.quantity)}
                    </DisplayText>
                  ) : (
                    <AppText weight="bold" size={18} color={Colors.textSecondary}>–</AppText>
                  )}
                </Pressable>
              );
            })}
          </View>
        ))}

        <AppText size={11} color={Colors.textSecondary} style={{ marginTop: Spacing.two }}>
          {demo
            ? 'Geschätzte Summe aus beobachteten Preisen, teils Demo-Daten.'
            : 'Geschätzte Summe aus Preisbeobachtungen mit dem angegebenen Datum.'}{' '}
          Im Markt kann der Preis abweichen.
        </AppText>
      </ScrollView>

      <SafeAreaView edges={['bottom']} style={{ backgroundColor: Colors.card, boxShadow: `0 -1px 0 ${Colors.divider}` }}>
        <View style={{ paddingTop: 12, paddingHorizontal: PAGE, paddingBottom: 12 }}>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              const trip = finishShopping(store.id, products);
              if (trip) {
                router.replace({ pathname: '/einkauf-fertig', params: { id: trip.id } });
              } else {
                router.back();
              }
            }}
            style={({ pressed }) => ({
              minHeight: 54,
              alignItems: 'center',
              justifyContent: 'center',
              paddingHorizontal: Spacing.four,
              borderRadius: Radius.pill,
              backgroundColor: pressed ? Colors.primaryDark : Colors.primary,
            })}>
            <AppText weight="extrabold" size={16} color="#FFFFFF" style={{ textAlign: 'center' }}>
              {done > 0 ? `Einkauf abschließen · ${done} erledigt` : 'Einkauf beenden'}
            </AppText>
          </Pressable>
        </View>
      </SafeAreaView>
    </View>
  );
}
