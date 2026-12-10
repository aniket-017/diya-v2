import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { memo, useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';

import { img } from '@/lib/assets';
import { C } from '@/theme';

/* A few hand-placed stars (x/y in %, size in px) that twinkle slowly on top of the painted sky. */
const STARS = [
  { x: 8, y: 7, s: 2.5, d: 0 },
  { x: 22, y: 15, s: 1.8, d: 900 },
  { x: 37, y: 5, s: 2.2, d: 1700 },
  { x: 58, y: 11, s: 1.6, d: 400 },
  { x: 71, y: 4, s: 2.8, d: 2300 },
  { x: 86, y: 14, s: 2, d: 1200 },
  { x: 93, y: 30, s: 1.6, d: 2800 },
  { x: 13, y: 33, s: 1.6, d: 2000 },
  { x: 46, y: 24, s: 1.4, d: 3100 },
  { x: 79, y: 41, s: 1.8, d: 600 },
  { x: 4, y: 52, s: 1.4, d: 1500 },
  { x: 64, y: 56, s: 1.4, d: 2600 },
];

const Star = memo(function Star({ x, y, s, d }: { x: number; y: number; s: number; d: number }) {
  const v = useSharedValue(0.25);
  useEffect(() => {
    v.value = withDelay(
      d,
      withRepeat(withSequence(withTiming(1, { duration: 1600, easing: Easing.inOut(Easing.sin) }), withTiming(0.25, { duration: 2200, easing: Easing.inOut(Easing.sin) })), -1),
    );
  }, [v, d]);
  const style = useAnimatedStyle(() => ({ opacity: v.value, transform: [{ scale: 0.7 + v.value * 0.5 }] }));
  return <Animated.View style={[styles.star, { left: `${x}%`, top: `${y}%`, width: s, height: s, borderRadius: s, shadowRadius: s * 2 }, style]} />;
});

/**
 * The signature Diya background: a painted night sky with distant hills and window lights,
 * a few slowly twinkling stars and a soft warm glow from the top.
 * `scene` swaps the painting (e.g. dawn for the morning note).
 */
export function Sky({ scene = 'night', stars = true }: { scene?: 'night' | 'dawn'; stars?: boolean }) {
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Image source={scene === 'dawn' ? img.dawn : img.backdrop} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition="bottom" transition={400} />
      {/* keep text readable: darken the middle a touch, let the hills show at the bottom */}
      <LinearGradient colors={['rgba(14,11,31,0.15)', 'rgba(14,11,31,0.55)', 'rgba(14,11,31,0.2)']} locations={[0, 0.55, 1]} style={StyleSheet.absoluteFill} />
      {stars && scene === 'night' ? STARS.map((st, i) => <Star key={i} {...st} />) : null}
    </View>
  );
}

/* ------------------------------------------------------------------ embers */

const EMBERS = Array.from({ length: 14 }, (_, i) => ({
  x: (i * 37) % 100,
  size: 3 + ((i * 7) % 5),
  delay: (i * 260) % 2400,
  dur: 2600 + ((i * 431) % 1800),
  drift: ((i % 2 ? 1 : -1) * (10 + ((i * 13) % 20))) as number,
}));

const Ember = memo(function Ember({ x, size, delay, dur, drift, height }: (typeof EMBERS)[number] & { height: number }) {
  const t = useSharedValue(0);
  useEffect(() => {
    t.value = withDelay(delay, withRepeat(withTiming(1, { duration: dur, easing: Easing.out(Easing.quad) }), -1));
  }, [t, delay, dur]);
  const style = useAnimatedStyle(() => ({
    opacity: t.value < 0.15 ? t.value / 0.15 : 1 - (t.value - 0.15) / 0.85,
    transform: [{ translateY: -t.value * height }, { translateX: Math.sin(t.value * Math.PI) * drift }, { scale: 1 - t.value * 0.5 }],
  }));
  return <Animated.View style={[styles.ember, { left: `${x}%`, width: size, height: size, borderRadius: size }, style]} />;
});

/** Warm embers drifting upward: used behind the lamp on the "lit" celebration. */
export function Embers({ width = 260, height = 320 }: { width?: number; height?: number }) {
  return (
    <View style={{ position: 'absolute', width, height, bottom: 0, alignSelf: 'center' }} pointerEvents="none">
      {EMBERS.map((e, i) => (
        <Ember key={i} {...e} height={height} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  star: { position: 'absolute', backgroundColor: '#FFF6DC', shadowColor: '#FFF6DC', shadowOpacity: 0.9, shadowOffset: { width: 0, height: 0 } },
  ember: { position: 'absolute', bottom: 0, backgroundColor: C.flame, shadowColor: C.flame, shadowOpacity: 1, shadowRadius: 6, shadowOffset: { width: 0, height: 0 } },
});
