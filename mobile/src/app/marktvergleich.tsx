import { useState } from 'react';
import { Linking, Pressable, View } from 'react-native';

import { Page, PrimaryButton } from '@/components/settings';
import { AppText, Icon, ObservationLine, StoreBadge, uniqueObservationDates } from '@/components/ui';
import { Colors, Inset, Radius, Spacing } from '@/constants/theme';
import type { Store } from '@/data/stores';
import { bestTwoStoreSplit, formatEuro, totalsPerStore } from '@/lib/pricing';
import { useBasketProducts } from '@/lib/use-basket';
import { useAppState } from '@/state/app-state';
import { productTitle } from '@/lib/product-title';

type Mode = 'ein-markt' | 'aufteilen';

const openRoute = (store: Store) => {
  Linking.openURL(`https://maps.apple.com/?daddr=${encodeURIComponent(`${store.name}, ${store.address}`)}`);
};

export default function ComparisonScreen() {
  const { cart, activeStoreIds, getStore } = useAppState();
  const [mode, setMode] = useState<Mode>('ein-markt');
  const [expanded, setExpanded] = useState<Store['id'] | undefined>();
  // Standardprodukte mit echten Basics-Preisen je Kette, sonst wie bisher.
  const { products: allProducts, find } = useBasketProducts();
  const productName = (id: string) => {
    const product = find(id);
    return product ? productTitle(product) : id;
  };

  if (cart.length === 0) {
    return (
      <Page>
        <AppText size={15} color={Colors.textSecondary}>
          Dein Warenkorb ist leer. Füge Artikel hinzu, um Märkte zu vergleichen.
        </AppText>
      </Page>
    );
  }

  const totals = totalsPerStore(cart, allProducts, activeStoreIds);
  const split = bestTwoStoreSplit(cart, allProducts, activeStoreIds);
  const singleBest = totals.find((item) => item.missingProductIds.length === 0);
  const saving = split && singleBest ? singleBest.total - split.total : 0;

  return (
    <Page>
      <AppText size={14} color={Colors.textSecondary}>
        {cart.length} Artikel im Warenkorb · {activeStoreIds.length} aktive Märkte
      </AppText>

      <View style={{ flexDirection: 'row', backgroundColor: Colors.tile, borderRadius: Radius.pill, padding: Inset.segment }}>
        {(['ein-markt', 'aufteilen'] as Mode[]).map((item) => (
          <Pressable
            key={item}
            onPress={() => setMode(item)}
            style={{ flex: 1, borderRadius: Radius.pill, paddingVertical: Inset.segmentItem, alignItems: 'center', backgroundColor: mode === item ? Colors.card : 'transparent' }}>
            <AppText weight="bold" size={13} color={mode === item ? Colors.text : Colors.textSecondary}>
              {item === 'ein-markt' ? 'Ein Markt' : '2 Märkte'}
            </AppText>
          </Pressable>
        ))}
      </View>

      {mode === 'aufteilen' ? (
        split ? (
          <View style={{ backgroundColor: Colors.greenFill, borderRadius: Radius.large, padding: Inset.card, gap: Spacing.three }}>
            <AppText weight="extrabold" size={22} color="#FFFFFF">
              {getStore(split.storeIds[0]).name} + {getStore(split.storeIds[1]).name}: {formatEuro(split.total)}
            </AppText>
            <AppText size={13} color="#DCEFE4">
              {saving > 0.004 ? `Spart ca. ${formatEuro(saving)} gegenüber dem günstigsten Einzelmarkt.` : 'Ein einzelner Markt ist hier genauso günstig.'}
            </AppText>
            {split.storeIds.map((storeId) => {
              const items = Object.entries(split.assignments).filter(([, store]) => store === storeId);
              return (
                <View key={storeId} style={{ backgroundColor: Colors.card, borderRadius: Radius.medium, padding: Inset.compact, gap: Spacing.two }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.two }}>
                    <StoreBadge storeId={storeId} />
                    <AppText weight="bold" size={14}>
                      {getStore(storeId).name} · {items.length} Artikel
                    </AppText>
                  </View>
                  {items.map(([productId]) => (
                    <AppText key={productId} size={13} color={Colors.textSecondary}>
                      • {productName(productId)}
                    </AppText>
                  ))}
                </View>
              );
            })}
            <Pressable
              onPress={() => openRoute(getStore(split.storeIds[0]))}
              style={{ backgroundColor: Colors.primary, borderRadius: Radius.pill, paddingVertical: Inset.buttonV, alignItems: 'center' }}>
              <AppText weight="bold" size={15} color="#FFFFFF">
                Route zu {getStore(split.storeIds[0]).name} starten
              </AppText>
            </Pressable>
          </View>
        ) : (
          <AppText size={14} color={Colors.textSecondary}>
            Mit zwei Märkten lässt sich dein Warenkorb nicht vollständig abdecken.
          </AppText>
        )
      ) : (
        <View style={{ gap: Spacing.three }}>
          {totals.map((item, index) => {
            const store = getStore(item.storeId);
            const isBest = index === 0 && item.availableCount > 0;
            const observations = uniqueObservationDates(cart.flatMap((line) => {
              const price = find(line.productId)?.prices.find((p) => p.storeId === item.storeId);
              return price ? [price] : [];
            }));
            const open = expanded === item.storeId;
            return (
              <Pressable
                key={item.storeId}
                onPress={() => setExpanded(open ? undefined : item.storeId)}
                style={{
                  padding: Inset.card,
                  borderRadius: Radius.large,
                  borderWidth: 1,
                  borderColor: isBest ? Colors.greenSoft : Colors.border,
                  backgroundColor: isBest ? Colors.greenSoft : Colors.card,
                  gap: Spacing.three,
                }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.three }}>
                  <StoreBadge storeId={item.storeId} size="large" />
                  <View style={{ flex: 1, gap: 2 }}>
                    <AppText weight="bold" size={16}>
                      {store.name}
                      {isBest ? '  · Günstigster Markt' : ''}
                    </AppText>
                    <AppText size={12} color={item.missingProductIds.length ? Colors.warning : Colors.textSecondary}>
                      {item.availableCount} von {cart.length} Artikeln
                      {item.missingProductIds.length ? ' · Preise fehlen' : ''}
                    </AppText>
                  </View>
                  <AppText weight="extrabold" size={18} color={isBest ? Colors.green : Colors.text}>
                    {item.availableCount ? `${formatEuro(item.total)} geschätzt` : 'Keine Preisbeobachtung'}
                  </AppText>
                  {item.missingProductIds.length ? (
                    <Icon
                      name={open ? { ios: 'chevron.up', android: 'expand_less', web: 'expand_less' } : { ios: 'chevron.down', android: 'expand_more', web: 'expand_more' }}
                      size={13}
                      color={Colors.textSecondary}
                    />
                  ) : null}
                </View>
                {observations.map((observation) => <ObservationLine key={`${observation.observedAt}|${observation.demo}`} observation={observation} />)}
                {open && item.missingProductIds.length ? (
                  <View style={{ gap: 4 }}>
                    <AppText weight="bold" size={12} color={Colors.textSecondary}>
                      FEHLT BEI {store.name.toUpperCase()}
                    </AppText>
                    {item.missingProductIds.map((productId) => (
                      <AppText key={productId} size={13}>
                        • {productName(productId)}
                      </AppText>
                    ))}
                  </View>
                ) : null}
                {isBest ? <PrimaryButton label={`Route zu ${store.name}`} onPress={() => openRoute(store)} /> : null}
              </Pressable>
            );
          })}
        </View>
      )}

      <AppText size={12} color={Colors.textSecondary}>
        Summen sind geschätzt und basieren auf Preisbeobachtungen. Fehlende Preise sind nicht eingerechnet.
      </AppText>
    </Page>
  );
}
