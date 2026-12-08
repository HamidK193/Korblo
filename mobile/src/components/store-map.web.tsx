import { View } from 'react-native';

import { AppText } from '@/components/ui';
import { Colors, Radius } from '@/constants/theme';
import type { Branch, StoreId } from '@/data/stores';

type Props = {
  center: { latitude: number; longitude: number };
  radiusKm?: number;
  branches: Branch[];
  height?: number;
  onPressBranch?: (chainId: StoreId) => void;
};

// react-native-maps läuft nicht im Browser. Die Web-Vorschau (nur für Design-Checks)
// zeigt deshalb eine schlichte Fläche statt der Karte.
export function StoreMap({ branches, height = 260 }: Props) {
  return (
    <View
      style={{
        height,
        borderRadius: Radius.medium,
        backgroundColor: Colors.tile,
        alignItems: 'center',
        justifyContent: 'center',
      }}>
      <AppText>{`Karte nur in der App · ${branches.length} Filialen`}</AppText>
    </View>
  );
}
