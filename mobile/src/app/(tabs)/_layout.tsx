import { NativeTabs } from 'expo-router/native-tabs';
import { Platform, View } from 'react-native';

import { Colors } from '@/constants/theme';
import { useLanguage } from '@/i18n/language';
import { useAndroidInsets } from '@/lib/android-insets';
import { useAppState } from '@/state/app-state';

export default function TabLayout() {
  const { t } = useLanguage();
  const { cartCount } = useAppState();
  const statusBarHeight = useAndroidInsets().top;

  return (
    <View style={{ flex: 1 }}>
      {/* Aktiver Tab in Tomate, übrige in Grau-Aubergine wie im Konzept „Markt“.
          Ab iOS 26 zeichnet das System den Hintergrund der Leiste (Liquid Glass).
          Android: Markierung, Ripple und Badge fest in Korblo-Farben, sonst nimmt Material You
          die Farben des Hintergrundbilds (dynamic secondaryContainer/primary). Alle fünf Tabs
          zeigen immer ihren Namen (labelVisibilityMode). */}
      <NativeTabs
        labelVisibilityMode="labeled"
        tintColor={Colors.primary}
        backgroundColor={Colors.chrome}
        iconColor={{ default: Colors.textSecondary, selected: Colors.primary }}
        labelStyle={{
          default: { color: Colors.textSecondary, fontWeight: '700' },
          selected: { color: Colors.primary, fontWeight: '800' },
        }}
        indicatorColor={Colors.butter}
        rippleColor={`${Colors.primary}29`}
        badgeBackgroundColor={Colors.action}
        badgeTextColor="#FFFFFF">
        <NativeTabs.Trigger name="index">
          <NativeTabs.Trigger.Label>{t('tabs.home')}</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon sf={{ default: 'house', selected: 'house.fill' }} md="home" />
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="suche">
          <NativeTabs.Trigger.Label>{t('tabs.search')}</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon sf="magnifyingglass" md="search" />
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="angebote">
          <NativeTabs.Trigger.Label>{t('tabs.offers')}</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon sf={{ default: 'tag', selected: 'tag.fill' }} md="local_offer" />
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="warenkorb" accessibilityLabel={cartCount ? `${t('tabs.basket')}, ${t(cartCount === 1 ? 'common.item' : 'common.items', { count: cartCount })}` : t('tabs.basket')}>
          <NativeTabs.Trigger.Label>{t('tabs.basket')}</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon sf={{ default: 'basket', selected: 'basket.fill' }} md="shopping_basket" />
          {cartCount > 0 ? <NativeTabs.Trigger.Badge>{String(cartCount)}</NativeTabs.Trigger.Badge> : null}
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="profil">
          <NativeTabs.Trigger.Label>{t('tabs.profile')}</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon sf={{ default: 'person', selected: 'person.fill' }} md="person" />
        </NativeTabs.Trigger>
      </NativeTabs>
      {/* Nur Android (randlos): feste Fläche hinter der Statusleiste, damit beim Scrollen nichts
          unter die Uhr läuft. Berührungen gehen durch. */}
      {Platform.OS === 'android' ? (
        <View
          pointerEvents="none"
          style={{ position: 'absolute', top: 0, left: 0, right: 0, height: statusBarHeight, backgroundColor: Colors.chrome }}
        />
      ) : null}
    </View>
  );
}
