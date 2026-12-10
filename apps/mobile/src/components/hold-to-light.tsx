import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { haptic } from '@/lib/device';
import { C, F, R } from '@/theme';

const HOLD_MS = 1300;

/**
 * The signature moment: press and hold to light your diya.
 * A warm fill grows across the button with soft haptic ticks; let go early and it fades back.
 * Screen readers get a normal "activate" action.
 */
export function HoldToLight({ onLit, disabled, title = 'Hold to light your diya' }: { onLit: () => void; disabled?: boolean; title?: string }) {
  const p = useSharedValue(0);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const [holding, setHolding] = useState(false);

  const clear = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  };
  const start = () => {
    if (disabled) return;
    clear();
    setHolding(true);
    haptic.tap();
    p.value = withTiming(1, { duration: HOLD_MS * (1 - p.value), easing: Easing.inOut(Easing.quad) });
    [0.3, 0.55, 0.8].forEach((f) => timers.current.push(setTimeout(() => haptic.tap(), HOLD_MS * f)));
    timers.current.push(
      setTimeout(() => {
        clear();
        haptic.success();
        onLit();
      }, HOLD_MS),
    );
  };
  const stop = () => {
    if (!timers.current.length) return;
    clear();
    setHolding(false);
    cancelAnimation(p);
    p.value = withTiming(0, { duration: 350 });
  };

  const fill = useAnimatedStyle(() => ({ width: `${p.value * 100}%` }));
  const flame = useAnimatedStyle(() => ({ transform: [{ scale: 1 + p.value * 0.6 }, { translateY: -p.value * 2 }] }));

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityActions={[{ name: 'activate' }]}
      onAccessibilityAction={() => !disabled && onLit()}
      disabled={disabled}
      onPressIn={start}
      onPressOut={stop}
      style={{ opacity: disabled ? 0.5 : 1 }}
    >
      <View style={styles.track}>
        <Animated.View style={[styles.fill, fill]}>
          <LinearGradient colors={['#FFC24A', '#FF8A1F']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} />
        </Animated.View>
        <View style={styles.row}>
          <Animated.View style={flame}>
            <Ionicons name="flame" size={20} color={holding ? '#FFF6E5' : C.flame} />
          </Animated.View>
          <Text style={[styles.txt, holding && styles.txtHold]}>{holding ? 'Keep holding…' : title}</Text>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  track: {
    height: 60,
    borderRadius: R.pill,
    overflow: 'hidden',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,178,44,0.12)',
    borderWidth: 1.5,
    borderColor: 'rgba(255,178,44,0.55)',
  },
  fill: { position: 'absolute', left: 0, top: 0, bottom: 0 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  txt: { fontFamily: F.bold, fontSize: 16, color: C.flame },
  txtHold: { color: '#FFF6E5', textShadowColor: 'rgba(42,22,6,0.55)', textShadowRadius: 6, textShadowOffset: { width: 0, height: 1 } },
});
