import { Image } from 'expo-image';
import { useState } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import { Icon, type IconName } from '@/components/ui';
import { Colors, Radius } from '@/constants/theme';
import type { Product } from '@/data/products';

const categoryIcons: Record<string, IconName> = {
  obst: { ios: 'carrot', android: 'nutrition', web: 'nutrition' },
  milch: { ios: 'drop', android: 'water_drop', web: 'water_drop' },
  frische: { ios: 'leaf', android: 'eco', web: 'eco' },
  brot: { ios: 'birthday.cake', android: 'bakery_dining', web: 'bakery_dining' },
  vorrat: { ios: 'cabinet', android: 'kitchen', web: 'kitchen' },
  getraenke: { ios: 'waterbottle', android: 'local_drink', web: 'local_drink' },
  snacks: { ios: 'birthday.cake', android: 'cookie', web: 'cookie' },
  tiefkuehl: { ios: 'snowflake', android: 'ac_unit', web: 'ac_unit' },
  fleisch: { ios: 'fork.knife', android: 'restaurant', web: 'restaurant' },
  drogerie: { ios: 'bubbles.and.sparkles', android: 'soap', web: 'soap' },
  baby: { ios: 'figure.child', android: 'child_care', web: 'child_care' },
  tierbedarf: { ios: 'pawprint', android: 'pets', web: 'pets' },
};

type Props = {
  product: Pick<Product, 'imageUrl' | 'imageThumbUrl' | 'categoryId'>;
  style?: StyleProp<ViewStyle>;
  thumbnail?: boolean;
  iconSize?: number;
};

export function ProductImage({ product, style, thumbnail, iconSize = 24 }: Props) {
  const uri = (thumbnail ? product.imageThumbUrl : undefined) || product.imageUrl;
  const [failed, setFailed] = useState<string>();
  const placeholder: IconName = categoryIcons[product.categoryId] ?? { ios: 'shippingbox', android: 'inventory_2', web: 'inventory_2' };
  return (
    <View style={[{ backgroundColor: Colors.tile, borderRadius: Radius.medium, overflow: 'hidden' }, style]}>
      {uri && failed !== uri ? (
        <Image source={uri} style={{ flex: 1 }} contentFit="contain" cachePolicy="memory-disk" onError={() => setFailed(uri)} />
      ) : (
        <View accessibilityLabel="Kein Produktbild verfügbar" accessibilityRole="image"
          style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name={placeholder} size={iconSize} color={Colors.textSecondary} />
        </View>
      )}
    </View>
  );
}
