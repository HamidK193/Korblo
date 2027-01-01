import { Image } from 'expo-image';
import { useState } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { CategoryIcon, categoryTint } from '@/components/category-icon';
import { activeColorScheme, Colors, FontWeights, LightColors, Radius } from '@/constants/theme';
import type { Product } from '@/data/products';
import { useLanguage } from '@/i18n/language';
import { useKiBasicImage } from '@/lib/ki-basic-images';
import { neutralImageId } from '@/lib/neutral-image';
import { tileLines } from '@/lib/product-title';

type Props = {
  product: Pick<Product, 'imageUrl' | 'imageThumbUrl' | 'categoryId' | 'imageAi'> & Partial<Pick<Product, 'imageKind'>> & { id?: string } &
    Partial<Pick<Product, 'name' | 'brand' | 'packageSize'>>;
  style?: StyleProp<ViewStyle>;
  thumbnail?: boolean;
  iconSize?: number;
  fit?: 'contain' | 'cover';
  // Bild ließ sich nicht laden (Start blendet die Karte dann aus, docs/APP_ABGLEICH.md „Start“).
  onImageError?: () => void;
};

// Produktfoto; ohne Foto oder bei Ladefehler ab Kartengröße die Schrift-Kachel (Marke, Name, Packung;
// Betreiberentscheidung 11.12.2026), kleiner das Linien-Symbol der Kategorie auf ihrer Pastellfarbe.
// KI-Bilder ohne sichtbares Kennzeichen (Betreiberentscheidung 08.12.2026); Hinweis unter „Datenquellen“
// und für Screenreader.
// Standardprodukte (Basics-Typen) ohne Marke zeigen das freigegebene KI-Bild ihres Typs, wie auf den Basics-Karten
// (nur aus der Datenbank, src/lib/ki-basic-images.ts); mit Marke nie (neutralImageId).
export function ProductImage({ product, style, thumbnail, iconSize = 24, fit, onImageError }: Props) {
  const { t } = useLanguage();
  const ki = useKiBasicImage(neutralImageId(product));
  const [failed, setFailed] = useState<unknown>();
  const kiSource = ki ? (thumbnail ? ki.thumb : ki.source) : undefined;
  const uri = kiSource ?? ((thumbnail ? product.imageThumbUrl : undefined) || product.imageUrl);
  const photo = Boolean(uri) && failed !== uri;
  return (
    <View style={[{ backgroundColor: Colors.tile, borderRadius: Radius.medium, overflow: 'hidden' }, style,
      photo && activeColorScheme() === 'dark' ? darkPhotoMat() : null]}>
      {photo ? (
        <Image source={uri} style={{ flex: 1 }} contentFit={fit ?? (product.imageKind === 'produce' && !kiSource ? 'cover' : 'contain')}
          contentPosition="center" cachePolicy="memory-disk" onError={() => { setFailed(uri); onImageError?.(); }}
          accessibilityLabel={product.imageAi || ki ? t('product.imageAi') : undefined} />
      ) : (
        <View accessibilityLabel={t('product.noImage')} accessibilityRole="image"
          style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: categoryTint(product.categoryId, { surface: true }) }}>
          {product.name && iconSize >= 40 ? (
            <TextTile product={{ ...product, name: product.name }} large={iconSize >= 70} />
          ) : (
            <CategoryIcon id={product.categoryId} size={iconSize} />
          )}
        </View>
      )}
    </View>
  );
}

// Dunkler Modus: Fotos und KI-Bilder haben meist weißen Grund und stünden sonst als eckige weiße Kästen auf der
// dunklen Karte. Darum liegen sie auf einer hellen Fläche mit der Rundung des Rahmens und feinem Rand
// (Durchgang 13.12.2026, wie auf dem iPhone die gerundete Fläche hinter dem Bild). Gilt vor der Farbe des Aufrufers.
// Als Funktion, weil `Colors` beim Umschalten ersetzt wird.
function darkPhotoMat(): ViewStyle {
  return { backgroundColor: LightColors.card, borderWidth: StyleSheet.hairlineWidth, borderColor: Colors.border };
}

// Etikett mit Marke, Name und Packung; rein optisch (die Karte nennt Titel und Größe selbst).
function TextTile({ product, large }: { product: Pick<Product, 'categoryId' | 'name'> & Partial<Pick<Product, 'brand' | 'packageSize'>>; large: boolean }) {
  const { brand, name, packageSize } = tileLines(product);
  return (
    <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden
      style={{ alignItems: 'center', gap: large ? 10 : 5, paddingHorizontal: 8, maxWidth: '100%' }}>
      <View style={{ opacity: 0.7 }}>
        <CategoryIcon id={product.categoryId} size={large ? 32 : 18} />
      </View>
      <View style={{
        alignItems: 'center', gap: large ? 3 : 1, maxWidth: large ? '86%' : '92%', paddingHorizontal: large ? 16 : 8,
        paddingVertical: large ? 10 : 5, borderRadius: large ? 14 : 10, backgroundColor: Colors.card,
      }}>
        {brand ? (
          <Text allowFontScaling={false} numberOfLines={1} style={{ fontSize: large ? 13 : 10, fontWeight: FontWeights.extrabold, letterSpacing: 0.6, color: Colors.priceText }}>
            {brand.toLocaleUpperCase('de')}
          </Text>
        ) : null}
        <Text allowFontScaling={false} numberOfLines={large ? 3 : 2} style={{ fontSize: large ? 17 : 12, lineHeight: large ? 21 : 15, fontWeight: FontWeights.bold, color: Colors.text, textAlign: 'center' }}>
          {name}
        </Text>
        {packageSize ? (
          <Text allowFontScaling={false} numberOfLines={1} style={{ fontSize: large ? 14 : 11, fontWeight: FontWeights.bold, color: Colors.textSecondary }}>
            {packageSize}
          </Text>
        ) : null}
      </View>
    </View>
  );
}
