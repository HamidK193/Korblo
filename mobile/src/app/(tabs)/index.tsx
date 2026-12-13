import { router } from 'expo-router';
import { ScrollView, View } from 'react-native';

import { HomeBasics } from '@/components/home-basics';
import { HomeCategories, HomeFooter, HomeHeader, HomeNotice, HomeSlider, HomeTiles } from '@/components/home-sections';
import { ListState } from '@/components/system-states';
import { Colors, Radius, Spacing } from '@/constants/theme';
import { useAndroidInsets } from '@/lib/android-insets';
import {
  favoriteProducts, homeCategoryRows, homeOffers, recentlyObserved, recentlyViewed, reducedOffers, startFilter,
} from '@/lib/home-rows';
import { useKiBasicImages } from '@/lib/ki-basic-images';
import { useRecentProducts } from '@/lib/recent-products';
import { useAppState } from '@/state/app-state';

// Start als schnelle Einstiegsseite (Bauanleitung in docs/APP_ABGLEICH.md, „Start“, wie die Website): Kopf mit
// Suche, höchstens eine Hinweis-Karte, Kategorien, Angebote, Basics, „Stark reduziert“, die Karten „Hilf mit“
// und „Märkte in deiner Nähe“, vier Kategorie-Reihen, Favoriten und „Zuletzt angesehen“. Nur Karten mit Bild,
// leere Reihen fallen weg. Kein Einkaufsplan: die Zahl am Tab „Korb“ zeigt, was im Korb liegt.
export default function StartScreen() {
  const { activeStoreIds, nearby, priceData, storesFromOsm, favorites } = useAppState();
  const viewedSnapshots = useRecentProducts();
  const kiImages = useKiBasicImages();
  const top = useAndroidInsets().top;
  const scope = { nearby, activeStoreIds };
  const shown = startFilter(kiImages, priceData.kind === 'demo');
  const offers = homeOffers(priceData, scope, shown);
  // „Gerade beobachtet“ nur als Ersatz, wenn es keine Angebote gibt.
  const observed = offers.length ? [] : recentlyObserved(priceData, scope, shown);
  const reduced = reducedOffers(priceData, scope, shown);
  const categoryRows = homeCategoryRows(priceData, scope, [...offers, ...reduced], shown);
  const favoriteItems = favoriteProducts(priceData, favorites, shown);
  const viewed = recentlyViewed(priceData, viewedSnapshots, shown);
  // Beim allerersten Laden ohne gespeicherte Preise Platzhalter statt einer leeren Seite.
  const firstLoad = priceData.reloading && !priceData.loadedAt && !offers.length && !observed.length;
  const withStore = (items: typeof offers) => items.map(({ product, price }) => ({ product, storeId: price.storeId }));

  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" keyboardShouldPersistTaps="handled"
      style={{ backgroundColor: Colors.background }} contentContainerStyle={{ paddingBottom: Spacing.six, gap: 14 }}>
      {/* Kopf in Creme bis unter die Statusleiste (auch beim Herunterziehen), darunter der warm-weiße Inhalt.
          Auf Android beginnt der Inhalt erst unter der Statusleiste (top), die Creme-Fläche reicht dahinter. */}
      <View style={{ marginTop: -600, paddingTop: 600 + top + Spacing.three, paddingBottom: Spacing.four, backgroundColor: Colors.chrome,
        borderBottomLeftRadius: Radius.hero, borderBottomRightRadius: Radius.hero, borderBottomWidth: 1, borderColor: Colors.chromeLine }}>
        <HomeHeader />
      </View>
      <HomeNotice />
      <HomeCategories />
      {firstLoad ? <ListState status="loading" compact /> : null}
      {offers.length ? (
        // „In deiner Nähe“ nur mit Standort; ohne Standort zählen Angebote aus ganz Deutschland.
        <HomeSlider title={storesFromOsm ? 'Angebote in deiner Nähe' : 'Angebote'} items={withStore(offers)}
          action="Alle" onAction={() => router.navigate('/angebote')} />
      ) : (
        <HomeSlider title="Gerade beobachtet" items={withStore(observed)} action="Alle" onAction={() => router.navigate('/suche')} />
      )}
      <HomeBasics />
      <HomeSlider title="Stark reduziert" meta="Nach Rabatt laut Prospekt" items={withStore(reduced)}
        action="Alle" onAction={() => router.navigate('/angebote')} />
      <HomeTiles />
      {categoryRows.map((row) => (
        <HomeSlider key={row.categoryId} title={row.title} items={withStore(row.items)}
          action="Alle" onAction={() => router.push({ pathname: '/kategorie/[id]', params: { id: row.categoryId } })} />
      ))}
      <HomeSlider title="Deine Favoriten" items={favoriteItems.map((product) => ({ product }))} />
      <HomeSlider title="Zuletzt angesehen" items={viewed.map((product) => ({ product }))} />
      <HomeFooter />
    </ScrollView>
  );
}
