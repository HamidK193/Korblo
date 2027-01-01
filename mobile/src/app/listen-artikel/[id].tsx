import { router, useLocalSearchParams } from 'expo-router';
import { Pressable, View } from 'react-native';

import { ProductImage } from '@/components/product-image';
import { PrimaryButton } from '@/components/settings';
import { SheetScroll } from '@/components/sheet';
import { AppText, DisplayText, Icon, ObservedDate } from '@/components/ui';
import { Colors, Radius, Spacing, TOUCH } from '@/constants/theme';
import { useLanguage } from '@/i18n/language';
import { formatEuro } from '@/lib/pricing';
import { productTitle } from '@/lib/product-title';
import { useListPlan } from '@/lib/use-basket';
import { useAppState } from '@/state/app-state';
import { useFamily } from '@/state/family-state';

// Blatt für einen Listenartikel: Menge ändern, Preise in allen Märkten, entfernen.
// Für jede Zeile gleich, damit man es überall findet.
export default function ListItemSheet() {
  const { t } = useLanguage();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { setQuantity, getStore, activeList } = useAppState();
  // Nur-lesen-Liste (Gruppe ohne Plus): Menge nicht änderbar, Entfernen geht.
  const readOnly = useFamily().isReadOnly(activeList);
  const { plan } = useListPlan();
  const item = plan?.items.find((entry) => entry.productId === id);
  const product = item?.product;

  if (!item || !product) {
    return (
      <SheetScroll contentContainerStyle={{ padding: Spacing.four }}>
        <AppText size={15} color={Colors.textSecondary}>{t('basket.itemMissing')}</AppText>
      </SheetScroll>
    );
  }

  const title = productTitle(product);
  const observation = item.observation;
  const where = item.storeId ? getStore(item.storeId).name : undefined;
  const step = (quantity: number) => {
    setQuantity(product.id, quantity);
    if (quantity <= 0) router.back();
  };

  return (
    <SheetScroll contentContainerStyle={{ padding: Spacing.four, gap: Spacing.four, paddingBottom: Spacing.six }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.three }}>
        <ProductImage product={product} thumbnail iconSize={26} style={{ width: 64, height: 64, backgroundColor: Colors.card }} />
        <View style={{ flex: 1, gap: 2 }}>
          <AppText weight="extrabold" size={19} numberOfLines={3}>{title} · {product.packageSize}</AppText>
          {observation && where ? (
            <AppText size={13} color={Colors.textSecondary}>
              {where}{observation.offerName ? `: ${observation.offerName}` : ''} · {t('basket.itemPrice', { price: formatEuro(observation.price) })}
            </AppText>
          ) : (
            <AppText size={13} weight="bold" color={Colors.warningText}>{t('basket.itemPriceMissing')}</AppText>
          )}
        </View>
      </View>

      {readOnly ? <AppText size={13} weight="bold" color={Colors.textSecondary}>{t('product.readOnly')}</AppText> : null}
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.three }}>
        {readOnly ? <AppText weight="extrabold" size={18}>{item.quantity} ×</AppText> : <View style={{ flexDirection: 'row', alignItems: 'center', borderRadius: Radius.pill, backgroundColor: Colors.butterSoft }}>
          <Pressable onPress={() => step(item.quantity - 1)} accessibilityRole="button"
            accessibilityLabel={item.quantity > 1 ? t('product.decrease') : t('basket.remove', { name: title })}
            style={{ width: 52, height: 52, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name={item.quantity > 1 ? { ios: 'minus', android: 'remove', web: 'remove' } : { ios: 'trash', android: 'delete', web: 'delete' }} size={18} />
          </Pressable>
          <AppText weight="extrabold" size={18} accessibilityLabel={t('basket.quantity', { count: item.quantity })} style={{ minWidth: 32, textAlign: 'center' }}>
            {item.quantity}
          </AppText>
          <Pressable onPress={() => step(item.quantity + 1)} accessibilityRole="button" accessibilityLabel={t('product.increase')}
            style={{ width: 52, height: 52, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name={{ ios: 'plus', android: 'add', web: 'add' }} size={18} />
          </Pressable>
        </View>}
        <View style={{ alignItems: 'flex-end', gap: 2 }}>
          <DisplayText size={24}>{item.lineTotal !== undefined ? formatEuro(item.lineTotal) : '–'}</DisplayText>
          {observation ? <ObservedDate observation={observation} /> : null}
        </View>
      </View>

      <PrimaryButton
        label={t('basket.allPrices')}
        onPress={() => {
          router.back();
          router.push({ pathname: '/produkt/[id]', params: { id: product.id } });
        }}
      />
      <Pressable
        onPress={() => step(0)}
        accessibilityRole="button"
        style={({ pressed }) => ({ minHeight: TOUCH, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, opacity: pressed ? 0.6 : 1 })}>
        <Icon name={{ ios: 'trash', android: 'delete', web: 'delete' }} size={16} color={Colors.primary} />
        <AppText weight="extrabold" size={15} color={Colors.primary}>{t('basket.takeOut')}</AppText>
      </Pressable>
    </SheetScroll>
  );
}
