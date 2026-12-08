import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';

import { Page, PrimaryButton, SecondaryButton } from '@/components/settings';
import { EmptyState } from '@/components/system-states';
import { AppText, Card } from '@/components/ui';
import { Colors, Spacing } from '@/constants/theme';
import { getProduct } from '@/data/products';
import { hydrateCatalogProducts } from '@/lib/catalog';
import { parseSharedItems } from '@/lib/share-list';
import { useAppState } from '@/state/app-state';
import { productTitle } from '@/lib/product-title';

// Ziel geteilter Listen-Links (preisfuchs://liste?n=…&a=…): Vorschau und Uebernehmen.
export default function ImportListScreen() {
  const { n, e, a } = useLocalSearchParams<{ n?: string; e?: string; a?: string }>();
  const { createList } = useAppState();
  const lines = useMemo(() => parseSharedItems(a), [a]);
  const [lookedUp, setLookedUp] = useState<string>();
  const needsLookup = lines.some((line) => !getProduct(line.productId));
  useEffect(() => {
    if (!needsLookup) return;
    const controller = new AbortController();
    void hydrateCatalogProducts(lines.map((line) => line.productId), controller.signal).then(() => {
      if (!controller.signal.aborted) setLookedUp(a);
    });
    return () => controller.abort();
  }, [a, lines, needsLookup]);
  const known = lines.filter((line) => getProduct(line.productId));
  const unknownCount = lines.length - known.length;
  const name = n?.trim() || 'Geteilte Liste';

  if (needsLookup && lookedUp !== a) {
    return <Page><AppText>Artikel werden geladen …</AppText></Page>;
  }

  if (known.length === 0) {
    return (
      <Page>
        <EmptyState
          title="Liste nicht lesbar"
          text="In diesem Link stehen keine Artikel, die Korblo kennt. Vielleicht ist er unvollständig.">
          <SecondaryButton label="Zum Warenkorb" onPress={() => router.replace('/warenkorb')} />
        </EmptyState>
      </Page>
    );
  }

  return (
    <Page>
      <AppText weight="extrabold" size={24}>
        {e ?? '🛒'} {name}
      </AppText>
      <AppText size={14} color={Colors.textSecondary}>
        Jemand hat diese Einkaufsliste mit dir geteilt. Du bekommst eine eigene Kopie auf diesem Gerät.
      </AppText>
      <Card style={{ gap: Spacing.two }}>
        {known.map((line) => {
          const product = getProduct(line.productId)!;
          return (
            <View key={line.productId} style={{ flexDirection: 'row', gap: Spacing.two }}>
              <AppText weight="bold" size={14}>
                {line.quantity} ×
              </AppText>
              <AppText size={14} style={{ flex: 1 }}>
                {productTitle(product)} · {product.packageSize}
              </AppText>
            </View>
          );
        })}
      </Card>
      {unknownCount > 0 ? (
        <AppText size={12} color={Colors.warning}>
          {unknownCount} {unknownCount === 1 ? 'Artikel ist' : 'Artikel sind'} hier noch nicht bekannt und werden nicht übernommen.
        </AppText>
      ) : null}
      <PrimaryButton
        label="Als neue Liste übernehmen"
        onPress={() => {
          createList(name, e ?? '🛒', known);
          router.replace('/warenkorb');
        }}
      />
    </Page>
  );
}
