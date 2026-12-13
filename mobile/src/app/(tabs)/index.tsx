import { router } from 'expo-router';
import { ScrollView, View } from 'react-native';

import { HomeBasics } from '@/components/home-basics';
import { HomeCategories, HomeHeader, HomeNotice, HomeSlider } from '@/components/home-sections';
import { ListState } from '@/components/system-states';
import { AppText } from '@/components/ui';
import { Colors, PAGE, Radius, Spacing } from '@/constants/theme';
import { useAndroidInsets } from '@/lib/android-insets';
import { homeOffers, recentlyObserved, recentlyViewed } from '@/lib/home-rows';
import { useRecentProducts } from '@/lib/recent-products';
import { useAppState } from '@/state/app-state';

// Start als schnelle Einstiegsseite (gemeinsames Konzept, docs/APP_ABGLEICH.md): Kopf mit Suche,
// höchstens eine Hinweis-Karte, Kategorien, Angebote, Basics und „Zuletzt angesehen“. Kein Einkaufsplan:
// die Zahl am Tab „Korb“ zeigt, was im Korb liegt.
export default function StartScreen() {
  const { activeStoreIds, nearby, priceData, storesFromOsm } = useAppState();
  const viewedSnapshots = useRecentProducts();
  const top = useAndroidInsets().top;
  const scope = { nearby, activeStoreIds };
  const offers = homeOffers(priceData, scope);
  // „Gerade beobachtet“ nur als Ersatz, wenn es keine Angebote gibt.
  const observed = offers.length ? [] : recentlyObserved(priceData, scope);
  const viewed = recentlyViewed(priceData, viewedSnapshots);
  // Beim allerersten Laden ohne gespeicherte Preise Platzhalter statt einer leeren Seite.
  const firstLoad = priceData.reloading && !priceData.loadedAt && !offers.length && !observed.length;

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
        // „In deiner Nähe“ nur mit Standort; ohne Standort zählen Angebote aus ganz Deutschland (wie auf dem iPhone).
        <HomeSlider title={storesFromOsm ? 'Angebote in deiner Nähe' : 'Aktuelle Angebote'} items={offers.map(({ product, price }) => ({ product, storeId: price.storeId }))}
          action="Alle" onAction={() => router.navigate('/angebote')} />
      ) : (
        <HomeSlider title="Gerade beobachtet" items={observed.map(({ product, price }) => ({ product, storeId: price.storeId }))}
          action="Alle" onAction={() => router.navigate('/suche')} />
      )}
      <HomeBasics />
      <HomeSlider title="Zuletzt angesehen" items={viewed.map((product) => ({ product }))} />
      <AppText size={12} color={Colors.textSecondary} style={{ paddingHorizontal: PAGE, marginTop: Spacing.two }}>
        Preise sind Beobachtungen mit Datum und können im Markt abweichen.
      </AppText>
    </ScrollView>
  );
}
