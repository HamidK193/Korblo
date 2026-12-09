import { Platform, View } from 'react-native';

import SearchScreen from '@/components/search-screen';
import { Colors } from '@/constants/theme';
import { useAndroidInsets } from '@/lib/android-insets';

// Auf Android beginnt die Suche unter der Statusleiste (randlose Darstellung); iOS regelt das selbst.
export default function SearchTab() {
  const top = useAndroidInsets().top;
  if (Platform.OS !== 'android') return <SearchScreen />;
  return (
    <View style={{ flex: 1, paddingTop: top, backgroundColor: Colors.background }}>
      <SearchScreen />
    </View>
  );
}
