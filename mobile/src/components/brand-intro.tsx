import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Pressable, StyleSheet, useWindowDimensions } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { WORDMARK_LETTERS, WORDMARK_RING, WORDMARK_VIEWBOX } from '@/constants/brand-paths';
import { Colors } from '@/constants/theme';

// Startanimation: Aus dem „ko“ des Startbilds rollt der Ring nach rechts, dazwischen
// springen „o r b l“ auf, darunter erscheint der Claim. Tippen überspringt.
// Bei „Bewegung reduzieren“ steht die Wortmarke sofort und blendet nach kurzer Zeit aus.

const RING_COLOR = '#D23A22';
const CLAIM = 'Voller Korb, kleiner Preis.';
const MIN_DURATION_MS = 1800;
const REDUCED_DURATION_MS = 700;
const FADE_OUT_MS = 380;
// Dauert das erste Laden der Preise länger, erscheint ein Hinweis statt eines stehenden Bilds.
const SLOW_HINT_MS = 2600;

type Props = {
  /** App-Zustand geladen; vorher blendet das Intro nicht aus. */
  ready: boolean;
  onDone: () => void;
};

export function BrandIntro({ ready, onDone }: Props) {
  const { width: screenWidth } = useWindowDimensions();
  const width = Math.min(screenWidth * 0.64, 280);
  const scale = width / WORDMARK_VIEWBOX.width;
  const height = WORDMARK_VIEWBOX.height * scale;
  const toX = (x: number) => (x - WORDMARK_VIEWBOX.x) * scale;
  const toY = (y: number) => (y - WORDMARK_VIEWBOX.y) * scale;

  // Start wie im Startbild: Ring direkt neben dem k, beides mittig.
  const [k, ...rest] = WORDMARK_LETTERS;
  const ringOuter = WORDMARK_RING.r + WORDMARK_RING.strokeWidth / 2;
  const startRingCx = k.x + k.width + 1 + ringOuter;
  const ringShift = (startRingCx - WORDMARK_RING.cx) * scale;
  const groupCenter = (k.x + startRingCx + ringOuter) / 2;
  const groupShift = (WORDMARK_VIEWBOX.x + WORDMARK_VIEWBOX.width / 2 - groupCenter) * scale;

  // Animierte Werte einmal anlegen (useState statt useRef: im Render lesbar).
  const [progress] = useState(() => new Animated.Value(0));
  const [letters] = useState(() => WORDMARK_LETTERS.slice(1).map(() => new Animated.Value(0)));
  const [claim] = useState(() => new Animated.Value(0));
  const [pulse] = useState(() => new Animated.Value(0));
  const [fade] = useState(() => new Animated.Value(1));
  const [hint] = useState(() => new Animated.Value(0));
  const [minElapsed, setMinElapsed] = useState(false);
  const [skipped, setSkipped] = useState(false);
  const finishing = useRef(false);

  useEffect(() => {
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
            toValue: 1, duration: 760, delay: 260, easing: Easing.out(Easing.cubic), useNativeDriver: true,
          }),
          Animated.stagger(95, letters.map((value) =>
            Animated.spring(value, { toValue: 1, delay: 340, friction: 5, tension: 90, useNativeDriver: true }))),
          Animated.sequence([
            Animated.delay(1000),
            Animated.parallel([
              Animated.timing(claim, { toValue: 1, duration: 380, easing: Easing.out(Easing.quad), useNativeDriver: true }),
              Animated.sequence([
                Animated.timing(pulse, { toValue: 1, duration: 140, easing: Easing.out(Easing.quad), useNativeDriver: true }),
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
  }, [progress, letters, claim, pulse]);

  useEffect(() => {
    if (ready) return;
    const timer = setTimeout(() => {
      Animated.loop(Animated.sequence([
        Animated.timing(hint, { toValue: 1, duration: 700, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(hint, { toValue: 0.45, duration: 700, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ])).start();
    }, SLOW_HINT_MS);
    return () => clearTimeout(timer);
  }, [ready, hint]);

  useEffect(() => {
    if (!ready || !(minElapsed || skipped) || finishing.current) return;
    finishing.current = true;
    Animated.timing(fade, { toValue: 0, duration: FADE_OUT_MS, easing: Easing.in(Easing.quad), useNativeDriver: true })
      .start(() => onDone());
  }, [ready, minElapsed, skipped, fade, onDone]);

  const ringSize = ringOuter * 2 * scale;

  return (
    <Animated.View
      style={[
        StyleSheet.absoluteFill,
        styles.overlay,
        { backgroundColor: Colors.background },
        { opacity: fade, transform: [{ scale: fade.interpolate({ inputRange: [0, 1], outputRange: [1.06, 1] }) }] },
      ]}
      onLayout={() => { SplashScreen.hideAsync().catch(() => {}); }}
      accessible
      accessibilityRole="image"
      accessibilityLabel={`Korblo. ${CLAIM}`}>
      <Pressable style={styles.center} onPress={() => setSkipped(true)} accessibilityHint="Tippen überspringt die Startanimation">
        <Animated.View
          style={{
            width,
            height,
            transform: [
              { translateX: progress.interpolate({ inputRange: [0, 1], outputRange: [groupShift, 0] }) },
              { scale: progress.interpolate({ inputRange: [0, 1], outputRange: [0.72, 1] }) },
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
                transform: [
                  { translateX: progress.interpolate({ inputRange: [0, 1], outputRange: [ringShift, 0] }) },
                  { scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.16] }) },
                ],
              },
            ]}>
            <Svg
              width={ringSize}
              height={ringSize}
              viewBox={`${WORDMARK_RING.cx - ringOuter} ${WORDMARK_RING.cy - ringOuter} ${ringOuter * 2} ${ringOuter * 2}`}>
              <Circle
                cx={WORDMARK_RING.cx}
                cy={WORDMARK_RING.cy}
                r={WORDMARK_RING.r}
                fill="none"
                stroke={RING_COLOR}
                strokeWidth={WORDMARK_RING.strokeWidth}
              />
            </Svg>
          </Animated.View>
        </Animated.View>
        <Animated.Text
          style={[
            styles.claim, { color: Colors.textSecondary },
            { opacity: claim, transform: [{ translateY: claim.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }] },
          ]}>
          {CLAIM}
        </Animated.Text>
        <Animated.Text style={[styles.hint, { color: Colors.textSecondary }, { opacity: hint }]} accessibilityLiveRegion="polite">
          Preise werden geladen …
        </Animated.Text>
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
  hint: {
    position: 'absolute',
    bottom: 64,
    fontSize: 14,
  },
  claim: {
    marginTop: 22,
    fontSize: 17,
    fontWeight: '600',
    letterSpacing: 0.2,
  },
});
