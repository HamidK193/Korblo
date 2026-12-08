import { View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { WORDMARK_LETTERS, WORDMARK_RING, WORDMARK_VIEWBOX } from '@/constants/brand-paths';
import { Colors } from '@/constants/theme';

const { x, y, width, height } = WORDMARK_VIEWBOX;

// Wortmarke „korblo“ (docs/brand/korblo-wordmark.svg): Buchstaben in Aubergine, Ring in Tomate.
export function KorbloWordmark({ height: size = 27 }: { height?: number }) {
  return (
    <View accessible accessibilityRole="header" accessibilityLabel="Korblo">
      <Svg width={(size * width) / height} height={size} viewBox={`${x} ${y} ${width} ${height}`}>
        {WORDMARK_LETTERS.map((letter) => (
          <Path key={letter.id} d={letter.d} fill={Colors.text} />
        ))}
        <Circle
          cx={WORDMARK_RING.cx}
          cy={WORDMARK_RING.cy}
          r={WORDMARK_RING.r}
          fill="none"
          stroke={Colors.ring}
          strokeWidth={WORDMARK_RING.strokeWidth}
        />
      </Svg>
    </View>
  );
}
