import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { router, useIsFocused } from 'expo-router';
import { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, SlideInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LockProgress, LockSteps } from '@/components/lock-steps';
import { Button, T } from '@/components/ui';
import { img } from '@/lib/assets';
import { haptic } from '@/lib/device';
import { useStore } from '@/lib/store';
import { previewLock, useLockHealth } from '@/lib/use-lock-health';
import { useUpdateUi } from '@/lib/updates';
import { C, F } from '@/theme';

/** Show again this long after "Later". */
const SNOOZE_MS = 4 * 60 * 60 * 1000;


/**
 * When the app opens and Diya Lock still isn't protecting any apps, a friendly sheet shows
 * what's left (live checklist) and goes straight to setup. "Later" snoozes it for a few hours.
 */
export function LockNudge() {
  const insets = useSafeAreaInsets();
  const focused = useIsFocused();
  const health = useLockHealth();
  const nudgeAt = useStore((s) => s.lockNudgeAt);
  const snooze = useStore((s) => s.snoozeLockNudge);
  const name = useStore((s) => s.name);
  const [hidden, setHidden] = useState(false);
  const updateOpen = useUpdateUi((s) => !!s.offer); // the update popup goes first
  const [armed, setArmed] = useState(false);

  // wait a moment after the app opens so it doesn't fight the home screen's entrance
  useEffect(() => {
    const t = setTimeout(() => setArmed(true), 900);
    return () => clearTimeout(t);
  }, []);

  const due = Date.now() - nudgeAt > SNOOZE_MS;
  const show = armed && focused && !hidden && !updateOpen && !health.ready && health.supported && (due || previewLock);

  const later = () => {
    haptic.tap();
    snooze();
    setHidden(true);
  };
  const go = () => {
    haptic.tap();
    snooze();
    setHidden(true);
    router.push('/lock-setup');
  };

  if (!show) return null;
  const apps = useStore.getState().lock.apps;
  const left = 3 - health.doneCount;

  return (
    <Modal transparent visible animationType="none" statusBarTranslucent navigationBarTranslucent onRequestClose={later}>
      <Animated.View entering={FadeIn.duration(220)} style={styles.scrim}>
        <Pressable style={StyleSheet.absoluteFill} onPress={later} accessibilityLabel="Remind me later" />
      </Animated.View>
      <Animated.View entering={SlideInDown.springify().damping(18)} style={[styles.sheet, { paddingBottom: insets.bottom + 18 }]}>
        <View style={styles.grab} />
        <View style={styles.head}>
          <Image source={img.dim} style={styles.lamp} contentFit="contain" />
          <View style={{ flex: 1 }}>
            <T style={styles.kicker}>DIYA LOCK</T>
            <T v="title" style={styles.title}>
              {apps.length ? `${apps[0].label}${apps.length > 1 ? ` +${apps.length - 1}` : ''} won’t lock tonight` : 'Your apps aren’t locked yet'}
            </T>
          </View>
        </View>
        <T v="body" style={styles.sub}>
          {name ? `${name}, ` : ''}
          {left === 1 ? 'just one step left' : `${left} quick steps left`}. It takes about a minute, and Diya walks you through it.
        </T>
        <View style={{ marginTop: 16 }}>
          <LockProgress health={health} />
        </View>
        <View style={{ marginTop: 14 }}>
          <LockSteps health={health} compact />
        </View>
        <Button title="Finish setup now" icon={<Ionicons name="lock-closed" size={18} color="#2A1606" />} onPress={go} style={{ marginTop: 20 }} />
        <Pressable onPress={later} style={styles.later} hitSlop={8}>
          <T style={styles.laterTxt}>Remind me later</T>
        </Pressable>
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrim: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(6,4,16,0.72)' },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    alignSelf: 'center',
    width: '100%',
    maxWidth: 520,
    paddingHorizontal: 22,
    paddingTop: 10,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    backgroundColor: C.night2,
    borderWidth: 1,
    borderBottomWidth: 0,
    borderColor: 'rgba(255,178,44,0.22)',
  },
  grab: { alignSelf: 'center', width: 42, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.18)', marginBottom: 14 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  lamp: { width: 76, height: 76 },
  kicker: { fontFamily: F.bold, fontSize: 11.5, letterSpacing: 1.6, color: C.flame },
  title: { fontSize: 23, lineHeight: 28, marginTop: 2 },
  sub: { color: C.muted, marginTop: 12, lineHeight: 22 },
  later: { alignSelf: 'center', paddingVertical: 14, paddingHorizontal: 20, marginTop: 2 },
  laterTxt: { fontFamily: F.semibold, fontSize: 14.5, color: C.muted },
});
