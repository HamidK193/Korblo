import { router } from 'expo-router';
import { ScrollView, View } from 'react-native';

import { HomeBasics } from '@/components/home-basics';
import { HomeBasket, HomeCategories, HomeHeader, HomeSlider } from '@/components/home-sections';
import { HomeStores } from '@/components/store-shop';
import { OfflineBanner } from '@/components/system-states';
import { TutorialHint } from '@/components/tutorial';
import { DemoNotice } from '@/components/ui';
import { Colors, PAGE, Radius, Spacing } from '@/constants/theme';
import { products } from '@/data/products';
import { useAndroidInsets } from '@/lib/android-insets';
import { discountPercent, scopedToNearby } from '@/lib/pricing';
import { useAppState } from '@/state/app-state';

// Start im Look „Markt“: Kopf, Suche, Korb-Karte, Kategorien, „Gerade beobachtet“, danach weitere Reihen.
export default function StartScreen() {
  const { activeStoreIds, stores, location, nearby: nearbyMarkets } = useAppState();
  const top = useAndroidInsets().top;
  const nearbyIds = stores.filter((store) => activeStoreIds.includes(store.id) && store.distanceKm <= location.radiusKm).map((store) => store.id);
  // Preise nur mit einer Filiale des Händlers im Umkreis (Netto je Händler), je Kette der günstigste.
  const scoped = products.map((product) => scopedToNearby(product, nearbyMarkets));
  const recent = scoped.flatMap((product) => {
    const price = product.prices.filter((item) => activeStoreIds.includes(item.storeId))
      .sort((a, b) => b.observedAt.localeCompare(a.observedAt) || a.price - b.price)[0];
    return price ? [{ product, price }] : [];
  }).sort((a, b) => b.price.observedAt.localeCompare(a.price.observedAt) || a.price.price - b.price.price).slice(0, 12);
  const deals = scoped.flatMap((product) => {
    const price = product.prices.filter((item) => activeStoreIds.includes(item.storeId) && discountPercent(item)).sort((a, b) => a.price - b.price)[0];
    return price ? [{ product, price }] : [];
  }).sort((a, b) => (discountPercent(b.price) ?? 0) - (discountPercent(a.price) ?? 0)).slice(0, 12);
  const nearby = scoped.flatMap((product) => {
    const price = product.prices.filter((item) => nearbyIds.includes(item.storeId)).sort((a, b) => a.price - b.price)[0];
    return price ? [{ product, price }] : [];
  }).sort((a, b) => a.price.price - b.price.price).slice(0, 12);

  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" keyboardShouldPersistTaps="handled"
      style={{ backgroundColor: Colors.background }} contentContainerStyle={{ paddingBottom: Spacing.six, gap: 14 }}>
      {/* Kopf in Creme bis unter die Statusleiste (auch beim Herunterziehen), darunter der warm-weiße Inhalt.
          Auf Android beginnt der Inhalt erst unter der Statusleiste (top), die Creme-Fläche reicht dahinter. */}
      <View style={{ marginTop: -600, paddingTop: 600 + top + Spacing.three, paddingBottom: Spacing.four, backgroundColor: Colors.chrome,
        borderBottomLeftRadius: Radius.hero, borderBottomRightRadius: Radius.hero, borderBottomWidth: 1, borderColor: Colors.chromeLine }}>
        <HomeHeader />
      </View>
      <HomeStores />
      <OfflineBanner style={{ marginHorizontal: PAGE }} />
      <TutorialHint />
      <HomeBasket />
      <HomeCategories />
      <HomeSlider title="Gerade beobachtet" items={recent} action="Alle" onAction={() => router.navigate('/suche')} empty="Für deine Märkte liegen noch keine Preisbeobachtungen vor." />
      <HomeBasics />
      <HomeSlider title="Angebotsbeobachtungen" items={deals} action="Alle" onAction={() => router.navigate('/angebote')} empty="Für deine Märkte liegen keine Angebotsbeobachtungen vor." />
      <HomeSlider title="Günstig in deiner Nähe" items={nearby} action="Standort" onAction={() => router.push('/einstellungen/standort')} empty="Wähle deinen Standort und Märkte, um Preisbeobachtungen im Umkreis zu sehen." />
      {recent.concat(deals, nearby).some(({ price }) => price.demo) ? <DemoNotice style={{ marginHorizontal: PAGE }} /> : null}
    </ScrollView>
  );
}
