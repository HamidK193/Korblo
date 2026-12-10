import { Image } from 'expo-image';
import { useState } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import { CategoryIcon, categoryTint } from '@/components/category-icon';
import { Colors, Radius } from '@/constants/theme';
import type { Product } from '@/data/products';
import { useKiBasicImage } from '@/lib/ki-basic-images';

type Props = {
  product: Pick<Product, 'imageUrl' | 'imageThumbUrl' | 'categoryId' | 'imageAi'> & { id?: string };
  style?: StyleProp<ViewStyle>;
  thumbnail?: boolean;
  iconSize?: number;
};

// Produktfoto; ohne Foto oder bei Ladefehler das Linien-Symbol der Kategorie auf ihrer Pastellfarbe.
// KI-Bilder ohne sichtbares Kennzeichen (Betreiberentscheidung 08.12.2026); Hinweis unter „Datenquellen“
// und für Screenreader.
// Standardprodukte (Basics-Typen) zeigen das freigegebene KI-Bild ihres Typs, wie auf den Basics-Karten
// (eingebaut oder neuer von korblo.de, src/lib/ki-basic-images.ts).
export function ProductImage({ product, style, thumbnail, iconSize = 24 }: Props) {
  const ki = useKiBasicImage(product.id);
  const [failed, setFailed] = useState<unknown>();
  // Lädt das nachgeladene KI-Bild nicht, gilt das eingebaute.
  const kiSource = ki && failed === ki.source && ki.fallback !== undefined ? ki.fallback : ki?.source;
  const uri = kiSource ?? ((thumbnail ? product.imageThumbUrl : undefined) || product.imageUrl);
  return (
    <View style={[{ backgroundColor: Colors.tile, borderRadius: Radius.medium, overflow: 'hidden' }, style]}>
      {uri && failed !== uri ? (
        <Image source={uri} placeholder={ki?.fallback} style={{ flex: 1 }} contentFit="contain" cachePolicy="memory-disk" onError={() => setFailed(uri)}
          accessibilityLabel={product.imageAi || ki ? 'KI-Bild der Packung' : undefined} />
      ) : (
        <View accessibilityLabel="Kein Produktbild verfügbar" accessibilityRole="image"
          style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: categoryTint(product.categoryId, { surface: true }) }}>
          <CategoryIcon id={product.categoryId} size={iconSize} />
        </View>
      )}
    </View>
  );
}
