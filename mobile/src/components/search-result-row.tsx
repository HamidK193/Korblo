import { memo } from 'react';
import { Pressable, View } from 'react-native';

import { AddButton, PriceFooter, productAccessibilityLabel } from '@/components/product-card';
import { ProductImage } from '@/components/product-image';
import { AppText, DisplayText, Icon, ObservedDate, OfferPrice } from '@/components/ui';
import { Colors, Radius, Spacing, TOUCH } from '@/constants/theme';
import type { Product, PriceObservation } from '@/data/products';
import { formatEuro, offerBadgeLabel, unitPriceLabel } from '@/lib/pricing';
import { productTitle } from '@/lib/product-title';
import { searchWords } from '@/lib/search-words';
import { NO_PRICE_LABEL, type ComparableBasic } from '@/lib/unpriced';

const IMAGE = 56;

const SEARCH_KIND_LABELS = new Map([
  ['cat_wet', 'Nassfutter'],
  ['cat_dry', 'Trockenfutter'],
  ['cat_snack', 'Katzensnack'],
  ['cat_supplement', 'Ergänzungsfutter'],
  ['water_still', 'Still'],
  ['water_medium', 'Medium'],
  ['water_sparkling', 'Sprudel'],
  ['water_flavoured', 'Mit Geschmack'],
]);

function resultKind(product: Product, title: string) {
  const label = product.searchKind && SEARCH_KIND_LABELS.get(product.searchKind);
  if (!label) return undefined;
  // Die Antwort bestimmt die Art. Der Textvergleich unterdrückt nur eine doppelte sichtbare Benennung.
  const text = searchWords(`${title} ${product.packageSize}`).join(' ');
  return text.includes(searchWords(label).join(' ')) ? undefined : label;
}

type Props = {
  product: Product;
  observation?: PriceObservation;
  comparable?: ComparableBasic;
  // Kette in der Fußzeile weglassen (Markt-Seite).
  hideChain?: boolean;
  showSearchKind?: boolean;
  onPress: () => void;
  onAdd: () => void;
  onOpenComparable?: (basicId: string) => void;
  onReport?: () => void;
};

// Kompakte Zeile der Listen-Ansicht mit denselben Angaben wie die Kachel: Bild, Name (2 Zeilen), Packung,
// rechts der Preis in Tomate mit Streich- und Grundpreis, darunter links die Kette, rechts nur das Datum.
export const SearchResultRow = memo(function SearchResultRow({ product, observation, comparable, hideChain, showSearchKind, onPress, onAdd, onOpenComparable, onReport }: Props) {
  // Ohne jeden Preis: „Noch kein Preis“, vergleichbarer Basics-Preis und „Preis melden“.
  // Hat der Artikel woanders einen Preis, nur nicht in den gewählten Märkten, steht das dabei.
  const unpriced = !observation && !product.prices.length && product.hasPrice !== true;
  const title = productTitle(product);
  const kindLabel = showSearchKind ? resultKind(product, title) : undefined;
  const offer = offerBadgeLabel(observation);
  // Zeile, „+“ und die Aktionen darunter sind Geschwister: keine verschachtelten Knöpfe.
  return (
    <View style={{ gap: Spacing.one, backgroundColor: Colors.card, borderRadius: Radius.row, paddingVertical: 10, paddingHorizontal: Spacing.three }}>
      <View style={{ flexDirection: 'row', gap: Spacing.two, alignItems: 'center' }}>
        <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={productAccessibilityLabel(product, observation, { hideChain, kindLabel })}
          style={{ flex: 1, flexDirection: 'row', gap: Spacing.three, alignItems: 'center' }}>
          <ProductImage product={product} thumbnail style={{ width: IMAGE, height: IMAGE }} />
          <View style={{ flex: 1, gap: 2 }}>
            <AppText weight="bold" size={14} numberOfLines={2}>{title}</AppText>
            <AppText size={12} color={Colors.textSecondary}>
              {kindLabel ? `${product.packageSize} · ${kindLabel}` : product.packageSize}
            </AppText>
          </View>
          {observation ? (
            <View style={[
              { alignItems: 'flex-end', maxWidth: '40%', gap: 2 },
              offer ? { maxWidth: '55%', padding: 6, backgroundColor: Colors.offerSurface, borderRadius: Radius.medium } : undefined,
            ]}>
              {offer ? <OfferPrice observation={observation} label={offer} size={19} alignEnd /> : (
                <DisplayText size={19} color={Colors.priceText}>{formatEuro(observation.price)}</DisplayText>
              )}
              <AppText size={11} color={Colors.textSecondary}>{unitPriceLabel(product, observation.price)}</AppText>
            </View>
          ) : (
            <AppText size={12} weight={unpriced ? 'bold' : 'regular'} color={Colors.textSecondary} style={{ maxWidth: '35%', textAlign: 'right' }}>
              {unpriced ? NO_PRICE_LABEL : 'Noch kein Preis in deinen Märkten'}
            </AppText>
          )}
        </Pressable>
        <AddButton label={`${title} in den Korb legen`} onPress={onAdd} />
      </View>
      {observation ? (
        <View style={{ paddingLeft: IMAGE + Spacing.three }}>
          <PriceFooter observation={observation} hideChain={hideChain} />
        </View>
      ) : null}
      {unpriced && (comparable || onReport) ? (
        <View style={{ gap: Spacing.one, paddingLeft: IMAGE + Spacing.three, alignItems: 'flex-start' }}>
          {/* Vergleichspreis mit dem Datum seiner Beobachtung („03.12.26“, klein rechts). */}
          {comparable && onOpenComparable ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.two, alignSelf: 'stretch' }}>
              <Pressable onPress={() => onOpenComparable(comparable.basicId)} accessibilityRole="link"
                accessibilityHint="Öffnet den Produkttyp mit den Preisen je Markt." style={{ flexShrink: 1, minHeight: TOUCH, justifyContent: 'center' }}>
                <AppText size={13} weight="semibold" color={Colors.priceText} style={{ textDecorationLine: 'underline' }}>{comparable.text}</AppText>
              </Pressable>
              <ObservedDate observation={{ observedAt: comparable.observedAt, demo: false }} style={{ marginLeft: 'auto' }} />
            </View>
          ) : null}
          {onReport ? (
            <Pressable onPress={onReport} accessibilityRole="button" accessibilityLabel={`Preis melden für ${title}`}
              style={({ pressed }) => ({
                flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: TOUCH, paddingHorizontal: 14,
                borderRadius: Radius.pill, borderWidth: 1, borderColor: Colors.border,
                backgroundColor: pressed ? Colors.butterSoft : Colors.card,
              })}>
              <Icon name={{ ios: 'camera', android: 'photo_camera', web: 'photo_camera' }} size={16} />
              <AppText weight="bold" size={13}>Preis melden</AppText>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  );
});
