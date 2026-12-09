import { View } from 'react-native';

import { AppText } from '@/components/ui';
import { Colors, Radius } from '@/constants/theme';

// Schlichte Fläche statt der Karte: im Browser (react-native-maps läuft dort nicht) und in
// Android-Builds ohne Google-Maps-Schlüssel (siehe app.config.js).
export function StoreMapPlaceholder({ label, height = 260 }: { label: string; height?: number }) {
  return (
    <View
      style={{
        height,
        borderRadius: Radius.medium,
        backgroundColor: Colors.tile,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 16,
      }}>
      <AppText style={{ textAlign: 'center' }}>{label}</AppText>
    </View>
  );
}
