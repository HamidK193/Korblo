import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';

import { Page, PrimaryButton, SecondaryButton } from '@/components/settings';
import { EmptyState } from '@/components/system-states';
import { AppText, Card } from '@/components/ui';
import { Colors, Spacing } from '@/constants/theme';
import { getProduct, type Product } from '@/data/products';
import { hydrateCatalogProducts } from '@/lib/catalog';
import { parseCartParam, parseSharedItems } from '@/lib/share-list';
import { useAppState } from '@/state/app-state';
import { productTitle } from '@/lib/product-title';

// Ziel geteilter Listen-Links: Vorschau und Übernehmen. Liest das Web-Format
// (https://korblo.de/app/?cart=id:menge,…, über +native-intent hierher) und das frühere
// App-Format korblo://liste?n=…&e=…&a=id*menge,….
export default function ImportListScreen() {
  const { n, e, a, cart } = useLocalSearchParams<{ n?: string; e?: string; a?: string; cart?: string }>();
  const { createList } = useAppState();
  const lines = useMemo(() => cart !== undefined ? parseCartParam(cart) : parseSharedItems(a), [a, cart]);
  const key = cart ?? a;
  // Nachgeschlagene Artikel im Zustand, damit die Vorschau sie sicher neu liest.
  const [lookup, setLookup] = useState<{ key?: string; products: ReadonlyMap<string, Product> }>({ products: new Map() });
  const needsLookup = lines.some((line) => !getProduct(line.productId));
  useEffect(() => {
    if (!needsLookup) return;
    const controller = new AbortController();
    void hydrateCatalogProducts(lines.map((line) => line.productId), controller.signal).then(() => {
      if (controller.signal.aborted) return;
      const found = lines.flatMap((line): [string, Product][] => {
        const product = getProduct(line.productId);
        return product ? [[line.productId, product]] : [];
      });
      setLookup({ key, products: new Map(found) });
    });
    return () => controller.abort();
  }, [key, lines, needsLookup]);
  const productOf = (id: string) => lookup.products.get(id) ?? getProduct(id);
  const known = lines.filter((line) => productOf(line.productId));
  const unknownCount = lines.length - known.length;
  const name = n?.trim() || 'Geteilte Liste';

  if (needsLookup && lookup.key !== key) {
    return <Page><AppText>Artikel werden geladen …</AppText></Page>;
  }

  if (known.length === 0) {
    return (
      <Page>
        <EmptyState
          title="Liste nicht lesbar"
          text="In diesem Link stehen keine Artikel, die Korblo kennt. Vielleicht ist er unvollständig.">
          <SecondaryButton label="Zur Liste" onPress={() => router.replace('/warenkorb')} />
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
          const product = productOf(line.productId)!;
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
