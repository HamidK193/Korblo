import { View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { WORDMARK_LETTERS, WORDMARK_RING, WORDMARK_VIEWBOX } from '@/constants/brand-paths';
import { DarkColors, LightColors } from '@/constants/theme';
import { useThemePreference } from '@/lib/color-scheme';

const { x, y, width, height } = WORDMARK_VIEWBOX;

// Wortmarke „korblo“ (docs/brand/korblo-wordmark.svg): Buchstaben in Aubergine, Ring in Tomate.
export function KorbloWordmark({ height: size = 27 }: { height?: number }) {
  const { scheme } = useThemePreference();
  const palette = scheme === 'dark' ? DarkColors : LightColors;
  return (
    <View accessible accessibilityRole="header" accessibilityLabel="Korblo">
      <Svg key={scheme} width={(size * width) / height} height={size} viewBox={`${x} ${y} ${width} ${height}`}>
        {WORDMARK_LETTERS.map((letter) => (
          <Path key={letter.id} d={letter.d} fill={palette.text} />
        ))}
        <Circle
          cx={WORDMARK_RING.cx}
          cy={WORDMARK_RING.cy}
          r={WORDMARK_RING.r}
          fill="none"
          stroke={scheme === 'dark' ? palette.primary : palette.ring}
          strokeWidth={WORDMARK_RING.strokeWidth}
        />
      </Svg>
    </View>
  );
}
