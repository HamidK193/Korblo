import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import {
  MARK_K_BOX, MARK_RING, MARK_VIEWBOX, WORDMARK_K_BOX, WORDMARK_LETTERS, WORDMARK_RING, WORDMARK_VIEWBOX,
} from '@/constants/brand-paths';
import { Colors } from '@/constants/theme';

// Startanimation: Aus dem „ko“ des Startbilds rollt der Ring nach rechts, dazwischen
// springen „o r b l“ auf, darunter erscheint der Claim. Tippen überspringt.
// Bei „Bewegung reduzieren“ steht die Wortmarke sofort und blendet nach kurzer Zeit aus.
// Sie beginnt erst, wenn das Startbild weg ist; ihr erstes Bild liegt deckungsgleich darauf.

const CLAIM = 'Voller Korb, kleiner Preis.';
// Frühestes Ausblenden; mit dem Ausblenden zusammen höchstens 1,8 s.
const MIN_DURATION_MS = 1400;
const REDUCED_DURATION_MS = 700;
const FADE_OUT_MS = 320;

// Startbild (app.json, expo-splash-screen): splash-icon.png mit 76 dp Breite, mittig im Fenster. Darin
// das 100er-Raster des App-Zeichens, Faktor 1,35 um den Inhaltsmittelpunkt (scripts/render_brand_icons.py).
const SPLASH_IMAGE_DP = 76;
const SPLASH_CONTENT = 1.35;
const SPLASH_CENTER = { x: 54, y: 48.2 };
// dp je Einheit des App-Zeichens im Startbild.
const SPLASH_UNIT = (SPLASH_IMAGE_DP * SPLASH_CONTENT) / MARK_VIEWBOX;
const MARK_RING_OUTER = MARK_RING.r + MARK_RING.strokeWidth / 2;

type Props = {
  /** App-Zustand geladen (und Schrift bereit); vorher blendet das Intro nicht aus. */
  ready: boolean;
  onDone: () => void;
};

// Startwerte, damit „k“ und Ring genau wie im Startbild liegen. Alle Angaben in dp relativ zur
// Bildschirmmitte (dort liegen Startbild und Wortmarke); `scale` = dp je Einheit der Wortmarke.
function splashStart(scale: number) {
  const center = { x: WORDMARK_VIEWBOX.x + WORDMARK_VIEWBOX.width / 2, y: WORDMARK_VIEWBOX.y + WORDMARK_VIEWBOX.height / 2 };
  // Einheiten des App-Zeichens je Einheit der Wortmarke (über die Höhe des „k“).
  const ratio = (MARK_K_BOX.bottom - MARK_K_BOX.top) / (WORDMARK_K_BOX.bottom - WORDMARK_K_BOX.top);
  const toScreen = (x: number, y: number) => ({ x: (x - SPLASH_CENTER.x) * SPLASH_UNIT, y: (y - SPLASH_CENTER.y) * SPLASH_UNIT });
  const groupScale = (ratio * SPLASH_UNIT) / scale;
  const kTarget = toScreen((MARK_K_BOX.left + MARK_K_BOX.right) / 2, (MARK_K_BOX.top + MARK_K_BOX.bottom) / 2);
  const kNow = {
    x: ((WORDMARK_K_BOX.left + WORDMARK_K_BOX.right) / 2 - center.x) * scale,
    y: ((WORDMARK_K_BOX.top + WORDMARK_K_BOX.bottom) / 2 - center.y) * scale,
  };
  const group = { x: kTarget.x - groupScale * kNow.x, y: kTarget.y - groupScale * kNow.y, scale: groupScale };
  // Ring: Mitte und äußerer Rand wie im Startbild (innerhalb der skalierten Gruppe).
  const ringTarget = toScreen(MARK_RING.cx, MARK_RING.cy);
  const ringNow = { x: (WORDMARK_RING.cx - center.x) * scale, y: (WORDMARK_RING.cy - center.y) * scale };
  const ring = {
    x: (ringTarget.x - group.x) / groupScale - ringNow.x,
    y: (ringTarget.y - group.y) / groupScale - ringNow.y,
    scale: MARK_RING_OUTER / ((WORDMARK_RING.r + WORDMARK_RING.strokeWidth / 2) * ratio),
  };
  return { group, ring };
}

export function BrandIntro({ ready, onDone }: Props) {
  const { width: screenWidth } = useWindowDimensions();
  const width = Math.min(screenWidth * 0.64, 280);
  const scale = width / WORDMARK_VIEWBOX.width;
  const height = WORDMARK_VIEWBOX.height * scale;
  const toX = (x: number) => (x - WORDMARK_VIEWBOX.x) * scale;
  const toY = (y: number) => (y - WORDMARK_VIEWBOX.y) * scale;
  const start = splashStart(scale);

  const [k, ...rest] = WORDMARK_LETTERS;
  const ringOuter = WORDMARK_RING.r + WORDMARK_RING.strokeWidth / 2;

  // Animierte Werte einmal anlegen (useState statt useRef: im Render lesbar).
  const [progress] = useState(() => new Animated.Value(0));
  const [letters] = useState(() => WORDMARK_LETTERS.slice(1).map(() => new Animated.Value(0)));
  const [claim] = useState(() => new Animated.Value(0));
  const [pulse] = useState(() => new Animated.Value(0));
  const [fade] = useState(() => new Animated.Value(1));
  const [splashGone, setSplashGone] = useState(false);
  const [minElapsed, setMinElapsed] = useState(false);
  const [skipped, setSkipped] = useState(false);
  const finishing = useRef(false);
  const hiding = useRef(false);

  // Erst das Startbild ausblenden, dann animieren: so springt nichts.
  const hideSplash = () => {
    if (hiding.current) return;
    hiding.current = true;
    SplashScreen.hideAsync().catch(() => undefined).then(() => setSplashGone(true));
  };

  useEffect(() => {
    if (!splashGone) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => false)
      .then((reduceMotion) => {
        if (cancelled) return;
        if (reduceMotion) {
          progress.setValue(1);
          letters.forEach((value) => value.setValue(1));
          claim.setValue(1);
          timer = setTimeout(() => setMinElapsed(true), REDUCED_DURATION_MS);
          return;
        }
        Animated.parallel([
          Animated.timing(progress, {
            toValue: 1, duration: 620, delay: 80, easing: Easing.out(Easing.cubic), useNativeDriver: true,
          }),
          Animated.stagger(70, letters.map((value) =>
            Animated.spring(value, { toValue: 1, delay: 220, friction: 5, tension: 90, useNativeDriver: true }))),
          Animated.sequence([
            Animated.delay(700),
            Animated.parallel([
              Animated.timing(claim, { toValue: 1, duration: 300, easing: Easing.out(Easing.quad), useNativeDriver: true }),
              Animated.sequence([
                Animated.timing(pulse, { toValue: 1, duration: 120, easing: Easing.out(Easing.quad), useNativeDriver: true }),
                Animated.spring(pulse, { toValue: 0, friction: 4, tension: 120, useNativeDriver: true }),
              ]),
            ]),
          ]),
        ]).start();
        timer = setTimeout(() => setMinElapsed(true), MIN_DURATION_MS);
      });
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [splashGone, progress, letters, claim, pulse]);

  useEffect(() => {
    if (!ready || !(minElapsed || skipped) || finishing.current) return;
    finishing.current = true;
    Animated.timing(fade, { toValue: 0, duration: FADE_OUT_MS, easing: Easing.in(Easing.quad), useNativeDriver: true })
      .start(() => onDone());
  }, [ready, minElapsed, skipped, fade, onDone]);

  const ringSize = ringOuter * 2 * scale;
  // Am Anfang zeigt der Ring die Form aus dem Startbild (dicker), dann die der Wortmarke.
  const markRingOpacity = progress.interpolate({ inputRange: [0, 0.2], outputRange: [1, 0], extrapolate: 'clamp' });
  const wordRingOpacity = progress.interpolate({ inputRange: [0, 0.2], outputRange: [0, 1], extrapolate: 'clamp' });

  return (
    <Animated.View
      style={[
        StyleSheet.absoluteFill,
        styles.overlay,
        { backgroundColor: Colors.background },
        { opacity: fade, transform: [{ scale: fade.interpolate({ inputRange: [0, 1], outputRange: [1.06, 1] }) }] },
      ]}
      onLayout={hideSplash}
      accessible
      accessibilityRole="image"
      accessibilityLabel={`Korblo. ${CLAIM}`}>
      <Pressable style={styles.center} onPress={() => setSkipped(true)} accessibilityHint="Tippen überspringt die Startanimation">
        <Animated.View
          style={{
            width,
            height,
            transform: [
              { translateX: progress.interpolate({ inputRange: [0, 1], outputRange: [start.group.x, 0] }) },
              { translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [start.group.y, 0] }) },
              { scale: progress.interpolate({ inputRange: [0, 1], outputRange: [start.group.scale, 1] }) },
            ],
          }}>
          <Letter letter={k} left={toX(k.x)} scale={scale} height={height} />
          {rest.map((letter, index) => {
            const value = letters[index];
            return (
              <Animated.View
                key={letter.id}
                style={[
                  styles.absolute,
                  {
                    left: toX(letter.x),
                    opacity: value.interpolate({ inputRange: [0, 0.6, 1], outputRange: [0, 1, 1], extrapolate: 'clamp' }),
                    transform: [
                      { translateY: value.interpolate({ inputRange: [0, 1], outputRange: [height * 0.35, 0] }) },
                      { scale: value.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1] }) },
                    ],
                  },
                ]}>
                <Letter letter={letter} left={0} scale={scale} height={height} />
              </Animated.View>
            );
          })}
          <Animated.View
            style={[
              styles.absolute,
              {
                left: toX(WORDMARK_RING.cx - ringOuter),
                top: toY(WORDMARK_RING.cy - ringOuter),
                width: ringSize,
                height: ringSize,
                transform: [
                  { translateX: progress.interpolate({ inputRange: [0, 1], outputRange: [start.ring.x, 0] }) },
                  { translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [start.ring.y, 0] }) },
                  { scale: progress.interpolate({ inputRange: [0, 1], outputRange: [start.ring.scale, 1] }) },
                  { scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.16] }) },
                ],
              },
            ]}>
            <Animated.View style={[StyleSheet.absoluteFill, { opacity: wordRingOpacity }]}>
              <Svg
                width={ringSize}
                height={ringSize}
                viewBox={`${WORDMARK_RING.cx - ringOuter} ${WORDMARK_RING.cy - ringOuter} ${ringOuter * 2} ${ringOuter * 2}`}>
                <Circle cx={WORDMARK_RING.cx} cy={WORDMARK_RING.cy} r={WORDMARK_RING.r} fill="none" stroke={Colors.ring} strokeWidth={WORDMARK_RING.strokeWidth} />
              </Svg>
            </Animated.View>
            <Animated.View style={[StyleSheet.absoluteFill, { opacity: markRingOpacity }]}>
              <Svg
                width={ringSize}
                height={ringSize}
                viewBox={`${MARK_RING.cx - MARK_RING_OUTER} ${MARK_RING.cy - MARK_RING_OUTER} ${MARK_RING_OUTER * 2} ${MARK_RING_OUTER * 2}`}>
                <Circle cx={MARK_RING.cx} cy={MARK_RING.cy} r={MARK_RING.r} fill="none" stroke={Colors.ring} strokeWidth={MARK_RING.strokeWidth} />
              </Svg>
            </Animated.View>
          </Animated.View>
        </Animated.View>
        {/* Außerhalb des Flusses, damit die Wortmarke genau in der Mitte liegt (wie das Startbild). */}
        <View pointerEvents="none" style={[styles.claimRow, { marginTop: height / 2 + 22 }]}>
          <Animated.Text
            maxFontSizeMultiplier={1.25}
            style={[
              styles.claim, { color: Colors.textSecondary },
              { opacity: claim, transform: [{ translateY: claim.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }] },
            ]}>
            {CLAIM}
          </Animated.Text>
        </View>
      </Pressable>
    </Animated.View>
  );
}

function Letter({ letter, left, scale, height }: {
  letter: (typeof WORDMARK_LETTERS)[number];
  left: number;
  scale: number;
  height: number;
}) {
  return (
    <Svg
      style={[styles.absolute, { left, top: 0 }]}
      width={letter.width * scale}
      height={height}
      viewBox={`${letter.x} ${WORDMARK_VIEWBOX.y} ${letter.width} ${WORDMARK_VIEWBOX.height}`}>
      <Path d={letter.d} fill={Colors.text} />
    </Svg>
  );
}

const styles = StyleSheet.create({
  overlay: {
    zIndex: 1000,
    elevation: 1000,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  absolute: {
    position: 'absolute',
    top: 0,
  },
  claimRow: {
    position: 'absolute',
    top: '50%',
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  claim: {
    fontSize: 17,
    fontWeight: '600',
    letterSpacing: 0.2,
  },
});
