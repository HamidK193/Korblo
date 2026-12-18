import { router } from 'expo-router';
import { ScrollView, View } from 'react-native';

import { HomeBasics, HomeBasicsRow } from '@/components/home-basics';
import { HomeBasket } from '@/components/home-basket';
import { HomeCategories, HomeFooter, HomeHeader, HomeNotice, HomeSlider } from '@/components/home-sections';
import { ListState } from '@/components/system-states';
import { Colors, PAGE, Radius, Spacing } from '@/constants/theme';
import { ContentTitle } from '@/components/ui';
import { useAndroidInsets } from '@/lib/android-insets';
import { buyingProfile, localStartRows, oftenBought, offersForYou, recentlyViewed, startFilter, type HomeRowItem } from '@/lib/home-rows';
import { useKiBasicImages } from '@/lib/ki-basic-images';
import { rankedOftenBought, useOftenBought } from '@/lib/often-bought';
import { usePricedProducts } from '@/lib/use-basket';
import { useRecentProducts } from '@/lib/recent-products';
import { useStartPage } from '@/lib/use-start-page';
import { useAppState } from '@/state/app-state';

// Start nach UX v3 (docs/UX_V3_EINFACH.md, „Start“): Kopf, „Dein Korb“, „Oft gekauft“ und „Angebote für dich“ auf dem
// ersten Bildschirm; erst danach Kategorien, Basics und der kurze Fußbereich. Höchstens eine Hinweis-Karte (Standort,
// Märkte, Datenstand, Einführung) und nur mit Anlass. „Oft gekauft“ und die Reihenfolge der Angebote zählen nur auf dem
// Gerät (lib/often-bought.ts), ohne Tracking und ohne KI-Modell.
// Mit Standort kommen die Angebote aus einer Abfrage (start_page, lib/start-page.ts); bis zur ersten Antwort und nach
// einem Fehler baut Start sie aus allen Preisen.
export default function StartScreen() {
  const { activeStoreIds, nearby, priceData, storesFromOsm, favorites, trips } = useAppState();
  const start = useStartPage();
  const viewedSnapshots = useRecentProducts();
  const counts = useOftenBought();
  const kiImages = useKiBasicImages();
  const top = useAndroidInsets().top;
  const shown = startFilter(kiImages, priceData.kind === 'demo');
  const { offers, observed, reduced } = start.page ?? localStartRows(priceData, { nearby, activeStoreIds }, shown);
  const ranked = rankedOftenBought(counts);
  const { products: tracked } = usePricedProducts(ranked);
  const often = oftenBought(priceData, tracked, favorites, recentlyViewed(priceData, viewedSnapshots, shown), shown);
  const forYou = offersForYou(offers, reduced, buyingProfile(priceData, counts, trips));
  // Bis zur ersten Antwort bzw. beim allerersten Laden ohne gespeicherte Preise Platzhalter statt einer leeren Seite.
  const firstLoad = !start.page && !offers.length && !observed.length && (start.loading || (priceData.reloading && !priceData.loadedAt));
  const withStore = (items: readonly HomeRowItem[]) => items.map(({ product, price }) => ({ product, storeId: price.storeId }));
  // Ohne Verlauf die Angebote der Woche; „in deiner Nähe“ nur mit Standort (ohne zählen Angebote aus ganz Deutschland).
  const offersTitle = forYou.personal ? 'Angebote für dich' : storesFromOsm ? 'Angebote in deiner Nähe' : 'Angebote der Woche';

  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" keyboardShouldPersistTaps="handled"
      style={{ backgroundColor: Colors.background }} contentContainerStyle={{ paddingBottom: Spacing.six, gap: Spacing.five }}>
      {/* Kopf in Creme bis unter die Statusleiste (auch beim Herunterziehen), darunter der warm-weiße Inhalt.
          Auf Android beginnt der Inhalt erst unter der Statusleiste (top), die Creme-Fläche reicht dahinter. */}
      <View style={{ marginTop: -600, paddingTop: 600 + top + Spacing.two, paddingBottom: Spacing.three, backgroundColor: Colors.chrome,
        borderBottomLeftRadius: Radius.hero, borderBottomRightRadius: Radius.hero, borderBottomWidth: 1, borderColor: Colors.chromeLine }}>
        <HomeHeader />
      </View>
      <HomeNotice />
      <HomeBasket />
      <HomeSlider title="Oft gekauft" keepWithoutImage items={often.map((product) => ({ product }))} />
      {firstLoad ? <ListState status="loading" compact /> : null}
      {forYou.items.length ? (
        <HomeSlider title={offersTitle} items={withStore(forYou.items)} action="Alle" onAction={() => router.navigate('/angebote')} />
      ) : (
        <HomeSlider title="Gerade beobachtet" items={withStore(observed)} action="Alle" onAction={() => router.navigate('/suche')} />
      )}
      <View style={{ gap: Spacing.three }}>
        <View style={{ paddingHorizontal: PAGE }}><ContentTitle>Kategorien</ContentTitle></View>
        <HomeCategories />
      </View>
      {start.page ? <HomeBasicsRow cards={start.page.basics} /> : start.loading ? null : <HomeBasics />}
      <HomeFooter />
    </ScrollView>
  );
}
