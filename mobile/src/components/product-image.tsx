import { Image } from 'expo-image';
import { useState } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import { CategoryIcon, categoryTint } from '@/components/category-icon';
import { AppText } from '@/components/ui';
import { Colors, Radius } from '@/constants/theme';
import type { Product } from '@/data/products';

type Props = {
  product: Pick<Product, 'imageUrl' | 'imageThumbUrl' | 'categoryId' | 'imageAi'>;
  style?: StyleProp<ViewStyle>;
  thumbnail?: boolean;
  iconSize?: number;
};

// Produktfoto; ohne Foto oder bei Ladefehler das Linien-Symbol der Kategorie auf ihrer Pastellfarbe.
// KI-Bilder tragen immer sichtbar „KI-Bild“ (klein: „KI“), Pflicht nach EU AI Act Art. 50.
export function ProductImage({ product, style, thumbnail, iconSize = 24 }: Props) {
  const uri = (thumbnail ? product.imageThumbUrl : undefined) || product.imageUrl;
  const [failed, setFailed] = useState<string>();
  return (
    <View style={[{ backgroundColor: Colors.tile, borderRadius: Radius.medium, overflow: 'hidden' }, style]}>
      {uri && failed !== uri ? (
        <>
          <Image source={uri} style={{ flex: 1 }} contentFit="contain" cachePolicy="memory-disk" onError={() => setFailed(uri)}
            accessibilityLabel={product.imageAi ? 'KI-Bild der Packung' : undefined} />
          {product.imageAi ? <AiBadge compact={thumbnail} /> : null}
        </>
      ) : (
        <View accessibilityLabel="Kein Produktbild verfügbar" accessibilityRole="image"
          style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: categoryTint(product.categoryId, { surface: true }) }}>
          <CategoryIcon id={product.categoryId} size={iconSize} />
        </View>
      )}
    </View>
  );
}

// Klein unten links (Karten: oben links sitzt der Rabatt, unten rechts das „+“), groß oben links
// (Produktseite: unten steht der Bildnachweis).
export function AiBadge({ compact }: { compact?: boolean }) {
  return (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
      style={[{ position: 'absolute', paddingHorizontal: compact ? 4 : 7, paddingVertical: 2, borderRadius: Radius.pill, backgroundColor: 'rgba(36, 22, 38, 0.78)' },
        compact ? { left: 4, bottom: 4 } : { left: 6, top: 6 }]}>
      <AppText weight="bold" size={compact ? 9 : 10} color="#FFFFFF">{compact ? 'KI' : 'KI-Bild'}</AppText>
    </View>
  );
}
