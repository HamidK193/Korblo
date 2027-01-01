import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';

import { useLanguage } from '@/i18n/language';

import { AppText, Icon, Kicker, ObservedDate } from '@/components/ui';
import { Colors, Inset, Radius } from '@/constants/theme';
import { loadFamilySizes, type SizeOption } from '@/lib/families';
import { formatEuro } from '@/lib/pricing';

// „Andere Größen“ auf der Produktseite: dasselbe Produkt (family_key) in anderen Packungen mit Preis,
// nach Grundpreis. Antippen öffnet den Artikel. Fehler: Abschnitt bleibt weg.
export function OtherSizes({ productId }: { productId: string }) {
  const { t } = useLanguage();
  const [sizes, setSizes] = useState<SizeOption[]>([]);

  useEffect(() => {
    const controller = new AbortController();
    loadFamilySizes(productId, controller.signal)
      .then((items) => { if (!controller.signal.aborted) setSizes(items); })
      .catch(() => undefined);
    return () => controller.abort();
  }, [productId]);

  if (!sizes.length) return null;
  return (
    <View style={{ gap: 8 }}>
      <Kicker>{t('product.sizes')}</Kicker>
      <View style={{ borderRadius: Radius.large, backgroundColor: Colors.card, paddingHorizontal: Inset.row }}>
        {sizes.map((size, index) => {
          const unitPrice = size.unitPrice && size.unit ? `${formatEuro(size.unitPrice)} / ${size.unit}` : undefined;
          const label = [size.size, formatEuro(size.price), unitPrice].filter(Boolean).join(', ');
          return (
            <Pressable
              key={size.articleId}
              accessibilityRole="button"
              accessibilityLabel={label}
              accessibilityHint={t('product.openSize')}
              onPress={() => router.push({ pathname: '/produkt/[id]', params: { id: size.articleId } })}
              style={({ pressed }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                gap: 10,
                minHeight: 52,
                paddingVertical: 10,
                borderTopWidth: index === 0 ? 0 : 1,
                borderTopColor: Colors.divider,
                opacity: pressed ? 0.6 : 1,
              })}>
              <View style={{ flex: 1, gap: 2 }}>
                <AppText weight="extrabold" size={15}>{size.size}</AppText>
                {unitPrice ? <AppText size={12} color={Colors.textSecondary}>{unitPrice}</AppText> : null}
              </View>
              <View style={{ alignItems: 'flex-end', gap: 2 }}>
                <AppText weight="extrabold" size={15} color={Colors.priceText}>{formatEuro(size.price)}</AppText>
                <ObservedDate observation={{ observedAt: size.observedAt, demo: false }} />
              </View>
              <Icon name={{ ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }} size={13} color={Colors.textSecondary} />
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
