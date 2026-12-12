import { useEffect, useState, type Dispatch, type SetStateAction } from 'react';
import { Animated, StyleSheet } from 'react-native';

import { DarkColors, LightColors, type ColorScheme } from '@/constants/theme';

// Vorhang beim Wechsel Hell/Dunkel: Die App baut sich dabei neu auf (key={scheme} im Root-Layout).
// Damit dabei nichts flackert, liegt im selben Bild sofort eine Fläche in der Seitenfarbe des neuen
// Schemas über allem und fängt Berührungen ab. Nach zwei Bildern und 120 ms blendet sie in 180 ms
// aus und gibt die Berührungen wieder frei. Beim allerersten Zeichnen erscheint sie nicht.
const HOLD_MS = 120;
const FADE_MS = 180;

type Cover = { id: number; scheme: ColorScheme };

export function SchemeCurtain({ scheme }: { scheme: ColorScheme }) {
  const [shownFor, setShownFor] = useState(scheme);
  const [cover, setCover] = useState<Cover | null>(null);
  // Wechsel schon beim Rendern erkennen: der Vorhang erscheint im selben Commit wie das neue Schema.
  if (scheme !== shownFor) {
    setShownFor(scheme);
    setCover({ id: (cover?.id ?? 0) + 1, scheme });
  }
  if (!cover) {
    return null;
  }
  return <CurtainCover key={cover.id} cover={cover} setCover={setCover} />;
}

function CurtainCover({ cover, setCover }: { cover: Cover; setCover: Dispatch<SetStateAction<Cover | null>> }) {
  const [opacity] = useState(() => new Animated.Value(1));
  const { id } = cover;

  useEffect(() => {
    let frame = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        timer = setTimeout(() => {
          Animated.timing(opacity, { toValue: 0, duration: FADE_MS, useNativeDriver: true }).start(({ finished }) => {
            if (finished) setCover((current) => (current?.id === id ? null : current));
          });
        }, HOLD_MS);
      });
    });
    return () => {
      cancelAnimationFrame(frame);
      if (timer) clearTimeout(timer);
      opacity.stopAnimation();
    };
  }, [opacity, id, setCover]);

  return (
    <Animated.View
      testID="scheme-curtain"
      pointerEvents="auto"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        StyleSheet.absoluteFill,
        { zIndex: 999, elevation: 999, opacity, backgroundColor: cover.scheme === 'dark' ? DarkColors.background : LightColors.background },
      ]}
    />
  );
}
