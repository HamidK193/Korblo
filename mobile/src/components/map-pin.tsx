import Svg, { Circle, Path } from 'react-native-svg';

import { Colors } from '@/constants/theme';

// Karten-Stecknadel wie im Konzept (eigene Linie, damit sie überall gleich aussieht).
export function MapPin({ size, color = Colors.text }: { size: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2}
      strokeLinecap="round" strokeLinejoin="round" accessible={false}>
      <Path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z" />
      <Circle cx={12} cy={10} r={2.5} />
    </Svg>
  );
}
