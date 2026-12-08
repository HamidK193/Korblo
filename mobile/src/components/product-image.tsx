import { Image } from 'expo-image';
import { useState } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import { CategoryIcon, categoryTint } from '@/components/category-icon';
import { Colors, Radius } from '@/constants/theme';
import type { Product } from '@/data/products';

type Props = {
  product: Pick<Product, 'imageUrl' | 'imageThumbUrl' | 'categoryId' | 'imageAi'>;
  style?: StyleProp<ViewStyle>;
  thumbnail?: boolean;
  iconSize?: number;
};

// Produktfoto; ohne Foto oder bei Ladefehler das Linien-Symbol der Kategorie auf ihrer Pastellfarbe.
// KI-Bilder ohne sichtbares Kennzeichen (Betreiberentscheidung 08.12.2026); Hinweis unter „Datenquellen“
// und für Screenreader.
export function ProductImage({ product, style, thumbnail, iconSize = 24 }: Props) {
  const uri = (thumbnail ? product.imageThumbUrl : undefined) || product.imageUrl;
  const [failed, setFailed] = useState<string>();
  return (
    <View style={[{ backgroundColor: Colors.tile, borderRadius: Radius.medium, overflow: 'hidden' }, style]}>
      {uri && failed !== uri ? (
        <Image source={uri} style={{ flex: 1 }} contentFit="contain" cachePolicy="memory-disk" onError={() => setFailed(uri)}
          accessibilityLabel={product.imageAi ? 'KI-Bild der Packung' : undefined} />
      ) : (
        <View accessibilityLabel="Kein Produktbild verfügbar" accessibilityRole="image"
          style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: categoryTint(product.categoryId, { surface: true }) }}>
          <CategoryIcon id={product.categoryId} size={iconSize} />
        </View>
      )}
    </View>
  );
}
