import { NativeTabs } from 'expo-router/native-tabs';

import { Colors } from '@/constants/theme';
import { useAppState } from '@/state/app-state';

export default function TabLayout() {
  const { cartCount } = useAppState();

  return (
    // Aktiver Tab in Tomate, übrige in Grau-Aubergine wie im Konzept „Markt“.
    // Ab iOS 26 zeichnet das System den Hintergrund der Leiste (Liquid Glass).
    // Android: Markierung, Ripple und Badge fest in Korblo-Farben, sonst nimmt Material You
    // die Farben des Hintergrundbilds (dynamic secondaryContainer/primary).
    <NativeTabs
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
        <NativeTabs.Trigger.Label>Start</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'house', selected: 'house.fill' }} md="home" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="suche">
        <NativeTabs.Trigger.Label>Suche</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="magnifyingglass" md="search" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="angebote">
        <NativeTabs.Trigger.Label>Angebote</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'tag', selected: 'tag.fill' }} md="local_offer" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="warenkorb">
        <NativeTabs.Trigger.Label>Liste</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'basket', selected: 'basket.fill' }} md="shopping_basket" />
        {cartCount > 0 ? <NativeTabs.Trigger.Badge>{String(cartCount)}</NativeTabs.Trigger.Badge> : null}
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="profil">
        <NativeTabs.Trigger.Label>Profil</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'person', selected: 'person.fill' }} md="person" />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
