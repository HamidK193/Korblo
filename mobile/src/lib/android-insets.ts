import { Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

// Android zeichnet die App randlos (Edge-to-Edge, ab Expo SDK 58 fest) unter Status- und
// Navigationsleiste. Die Tabs (NativeTabs) halten dort nur unten Abstand, und
// contentInsetAdjustmentBehavior wirkt nur auf iOS. Diese Abstände legen Android-Screens selbst
// drauf; auf iOS und im Web sind sie 0, dort regelt das System den Abstand schon.
export function useAndroidInsets(): { top: number; bottom: number } {
  const insets = useSafeAreaInsets();
  return Platform.OS === 'android' ? { top: insets.top, bottom: insets.bottom } : { top: 0, bottom: 0 };
}
