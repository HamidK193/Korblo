import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, Share, View } from 'react-native';

import { PrimaryButton, SecondaryButton } from '@/components/settings';
import { SheetScroll } from '@/components/sheet';
import { SheetHeader } from '@/components/sheet-header';
import { AppText, Card, Icon } from '@/components/ui';
import { Colors, Spacing, TOUCH } from '@/constants/theme';
import { getProduct, type Product } from '@/data/products';
import { hydrateCatalogProducts } from '@/lib/catalog';
import { MAX_SHARED_ITEMS, shareLink, shareText } from '@/lib/share-list';
import { useBasketProducts } from '@/lib/use-basket';
import { useAppState } from '@/state/app-state';

// Liste teilen: als Text oder als Link (korblo.de/app/?cart=…), der die Liste im Browser öffnet.
export default function ShareListScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { lists, activeListId } = useAppState();
  const basket = useBasketProducts();
  const list = lists.find((item) => item.id === id);
  // Artikel, die noch nicht geladen sind (z. B. Katalogartikel einer anderen Liste), nachschlagen;
  // im Zustand, damit der Text sie sicher neu liest.
  const [hydrated, setHydrated] = useState<ReadonlyMap<string, Product>>(new Map());
  const ids = list?.lines.map((line) => line.productId).join(',') ?? '';
  useEffect(() => {
    if (!ids) return;
    const controller = new AbortController();
    void hydrateCatalogProducts(ids.split(','), controller.signal).then(() => {
      if (controller.signal.aborted) return;
      setHydrated(new Map(ids.split(',').flatMap((productId): [string, Product][] => {
        const product = getProduct(productId);
        return product ? [[productId, product]] : [];
      })));
    });
    return () => controller.abort();
  }, [ids]);

  if (!list) {
    return (
      <SheetScroll contentContainerStyle={{ padding: Spacing.four }}>
        <AppText>Diesen Korb gibt es nicht mehr.</AppText>
      </SheetScroll>
    );
  }

  // Dieselben Titel wie in der Liste (bei der aktiven Liste mit den Basics-Namen).
  const text = shareText(list, (productId) =>
    (list.id === activeListId ? basket.find(productId) : undefined) ?? hydrated.get(productId) ?? getProduct(productId));
  const empty = list.lines.length === 0;
  const link = shareLink(list);

  return (
    <SheetScroll contentContainerStyle={{ padding: Spacing.four, gap: Spacing.four, paddingBottom: Spacing.six }}>
      <SheetHeader title={`„${list.name}“ teilen`} />

      <Card style={{ gap: Spacing.one }}>
        <AppText size={14} style={{ lineHeight: 21 }}>
          {empty ? 'Der Korb ist noch leer.' : text}
        </AppText>
      </Card>

      <PrimaryButton
        label="Link zum Übernehmen teilen"
        disabled={empty}
        onPress={() => Share.share({ message: `${text}\n\nIn Korblo öffnen: ${link}` })}
      />
      <SecondaryButton label="Nur als Text teilen" onPress={() => Share.share({ message: text })} />

      <AppText size={12} color={Colors.textSecondary}>
        Der Link öffnet den Korb auf korblo.de, auch ohne App und ohne Konto. Wer ihn öffnet, bekommt eine eigene Kopie;
        Änderungen werden nicht abgeglichen.{list.lines.length > MAX_SHARED_ITEMS ? ` Der Link enthält die ersten ${MAX_SHARED_ITEMS} Artikel.` : ''}
      </AppText>

      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.three, backgroundColor: Colors.tile, borderColor: Colors.tile }}>
        <Icon name={{ ios: 'person.2.fill', android: 'group', web: 'group' }} size={22} color={Colors.textSecondary} />
        <View style={{ flex: 1, gap: 2 }}>
          <AppText weight="bold" size={14}>
            Gemeinsam bearbeiten
          </AppText>
          <AppText size={12} color={Colors.textSecondary}>
            Mit „Familie & Gruppen“ sehen alle Mitglieder Änderungen sofort (Anmeldung per E-Mail).
          </AppText>
        </View>
        <Pressable
          onPress={() => router.push('/familie')}
          accessibilityRole="link"
          accessibilityLabel="Mehr zu Familie & Gruppen"
          style={{ minWidth: TOUCH, minHeight: TOUCH, alignItems: 'center', justifyContent: 'center' }}>
          <AppText weight="bold" size={13} color={Colors.primary}>
            Mehr
          </AppText>
        </Pressable>
      </Card>
    </SheetScroll>
  );
}
