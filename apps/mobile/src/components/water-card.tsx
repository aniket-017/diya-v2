import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { minuteLabel, nextSip, waterExpected, type DayKey } from '@diya/core';

import { T } from '@/components/ui';
import { haptic } from '@/lib/device';
import { useStore } from '@/lib/store';
import { C, F } from '@/theme';

export const WATER = '#5BC0F8';
export const WATER_DEEP = '#2C8FD6';

/** A glass that fills up as you drink. */
export function Glass({ pct, w = 40, h = 54 }: { pct: number; w?: number; h?: number }) {
  const fill = useSharedValue(0);
  useEffect(() => {
    fill.value = withSpring(Math.min(1, Math.max(0, pct)), { damping: 14, stiffness: 90 });
  }, [pct]);
  const st = useAnimatedStyle(() => ({ height: `${fill.value * 100}%` }));
  return (
    <View style={[styles.glass, { width: w, height: h, borderRadius: w * 0.22 }]}>
      <Animated.View style={[styles.water, st]}>
        <LinearGradient colors={['#8FD8FF', WATER_DEEP]} style={StyleSheet.absoluteFill} />
        <View style={styles.shine} />
      </Animated.View>
    </View>
  );
}

/** Today's water: glasses so far, next sip, one tap to log a glass. */
export function WaterCard({ day }: { day: DayKey }) {
  const water = useStore((s) => s.water);
  const glasses = useStore((s) => s.waterLog[day]) ?? [];
  const drink = useStore((s) => s.drinkWater);
  const count = glasses.length;
  const done = count >= water.goal;
  const now = Date.now();
  const behind = waterExpected(water, now) - count;
  const next = nextSip(water, glasses, now);
  const pop = useSharedValue(1);
  const popSt = useAnimatedStyle(() => ({ transform: [{ scale: pop.value }] }));

  const sub = done
    ? `Goal reached. ${(count * water.glassMl) / 1000} L today 🎉`
    : behind >= 2
      ? `${behind} behind. Have one now?`
      : next !== null
        ? `Next sip around ${minuteLabel(next)}`
        : 'One more before bed?';

  return (
    <Pressable onPress={() => router.push('/water')} style={styles.card} accessibilityLabel={`Water, ${count} of ${water.goal} glasses`}>
      <Glass pct={count / water.goal} />
      <View style={{ flex: 1 }}>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6 }}>
          <T style={styles.count}>{count}</T>
          <T style={styles.of}>of {water.goal} glasses</T>
        </View>
        <T style={[styles.sub, behind >= 2 && !done && { color: C.flame }]} numberOfLines={1}>
          {sub}
        </T>
        <View style={styles.drops}>
          {Array.from({ length: Math.min(water.goal, 12) }, (_, i) => (
            <Ionicons key={i} name={i < count ? 'water' : 'water-outline'} size={12} color={i < count ? WATER : 'rgba(255,255,255,0.22)'} />
          ))}
        </View>
      </View>
      <Animated.View style={popSt}>
        <Pressable
          onPress={() => {
            haptic.success();
            pop.value = withSequence(withTiming(1.18, { duration: 110 }), withSpring(1, { damping: 8 }));
            drink(day);
          }}
          style={[styles.add, done && styles.addDone]}
          hitSlop={6}
          accessibilityLabel="I drank a glass of water"
        >
          <Ionicons name="add" size={22} color={done ? WATER : '#05263D'} />
          <T style={[styles.addTxt, done && { color: WATER }]}>glass</T>
        </Pressable>
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 14,
    paddingRight: 12,
    borderRadius: 22,
    backgroundColor: 'rgba(91,192,248,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(91,192,248,0.22)',
  },
  glass: { borderWidth: 2, borderColor: 'rgba(143,216,255,0.55)', borderTopWidth: 0, overflow: 'hidden', justifyContent: 'flex-end', backgroundColor: 'rgba(255,255,255,0.04)' },
  water: { width: '100%', overflow: 'hidden' },
  shine: { position: 'absolute', left: 5, top: 4, bottom: 4, width: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.35)' },
  count: { fontFamily: F.display, fontSize: 26, color: C.text, lineHeight: 30 },
  of: { fontFamily: F.semibold, fontSize: 14, color: C.text },
  sub: { fontFamily: F.medium, fontSize: 12.5, color: C.muted, marginTop: 1 },
  drops: { flexDirection: 'row', gap: 3, marginTop: 6, flexWrap: 'wrap' },
  add: { width: 58, height: 58, borderRadius: 29, backgroundColor: WATER, alignItems: 'center', justifyContent: 'center' },
  addDone: { backgroundColor: 'rgba(91,192,248,0.14)', borderWidth: 1, borderColor: 'rgba(91,192,248,0.4)' },
  addTxt: { fontFamily: F.bold, fontSize: 10.5, color: '#05263D', marginTop: -3 },
});
