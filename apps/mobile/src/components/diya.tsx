import { Image, type ImageSource } from 'expo-image';
import { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { img } from '@/lib/assets';
import { haptic } from '@/lib/device';
import { C, F } from '@/theme';

/**
 * A living diya: soft breathing body + pulsing warm glow when lit.
 * All motion is subtle on purpose: calm, not gamey.
 */
export function Diya({
  source,
  size = 140,
  lit = true,
  label,
  sub,
  delay = 0,
  pop = false,
  onPress,
  intensity = 0,
}: {
  /** 0..1: extra warmth (e.g. grows as you write) */
  intensity?: number;
  /** tap the lamp: it wiggles happily (and the screen can respond) */
  onPress?: () => void;
  source: ImageSource | number;
  size?: number;
  lit?: boolean;
  label?: string;
  sub?: string;
  delay?: number;
  /** entrance pop (used on the "Lit!" moment) */
  pop?: boolean;
}) {
  const breathe = useSharedValue(0);
  const glow = useSharedValue(0);
  const enter = useSharedValue(pop ? 0 : 1);
  const wiggle = useSharedValue(0);
  const tap = () => {
    haptic.tap();
    wiggle.value = withSequence(
      withTiming(-1, { duration: 90 }),
      withTiming(1, { duration: 120 }),
      withTiming(-0.6, { duration: 110 }),
      withTiming(0.3, { duration: 100 }),
      withSpring(0, { damping: 8 }),
    );
    onPress?.();
  };

  useEffect(() => {
    breathe.value = withDelay(delay, withRepeat(withTiming(1, { duration: 2600, easing: Easing.inOut(Easing.sin) }), -1, true));
    glow.value = withDelay(
      delay,
      withRepeat(
        withSequence(
          withTiming(1, { duration: 1400, easing: Easing.inOut(Easing.quad) }),
          withTiming(0.55, { duration: 1100, easing: Easing.inOut(Easing.quad) }),
        ),
        -1,
        true,
      ),
    );
    if (pop) enter.value = withDelay(delay, withSpring(1, { damping: 9, stiffness: 120 }));
  }, [breathe, glow, enter, delay, pop]);

  const bodyStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: -breathe.value * 4 - Math.abs(wiggle.value) * 6 },
      { rotate: `${wiggle.value * 7}deg` },
      { scale: enter.value * (1 + breathe.value * 0.015 + Math.abs(wiggle.value) * 0.04) },
    ],
    opacity: Math.min(1, enter.value * 1.4),
  }));
  const boost = useSharedValue(intensity);
  useEffect(() => {
    boost.value = withSpring(intensity, { damping: 14 });
  }, [intensity, boost]);
  const glowStyle = useAnimatedStyle(() => ({
    opacity: lit ? Math.min(1, 0.45 + glow.value * 0.5 + boost.value * 0.3) : 0,
    transform: [{ scale: (0.85 + glow.value * 0.2 + boost.value * 0.35) * enter.value }],
  }));

  return (
    <View style={{ alignItems: 'center' }}>
      <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
        <Animated.View style={[styles.glow, { width: size * 1.7, height: size * 1.7, top: -size * 0.55 }, glowStyle]}>
          <Image source={img.glow} style={{ width: '100%', height: '100%' }} contentFit="fill" />
        </Animated.View>
        <Animated.View style={[{ width: size, height: size }, bodyStyle]}>
          {onPress ? (
            <Pressable onPress={tap} accessibilityRole="button" accessibilityLabel="Your diya" style={{ width: '100%', height: '100%' }}>
              <Image source={source} style={{ width: '100%', height: '100%' }} contentFit="contain" transition={250} />
            </Pressable>
          ) : (
            <Image source={source} style={{ width: '100%', height: '100%' }} contentFit="contain" transition={250} />
          )}
        </Animated.View>
      </View>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      {sub ? <Text style={styles.sub}>{sub}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  glow: { position: 'absolute', alignSelf: 'center' },
  label: { fontFamily: F.semibold, fontSize: 15, color: C.text, marginTop: 6 },
  sub: { fontFamily: F.regular, fontSize: 12.5, color: C.muted, marginTop: 2 },
});
