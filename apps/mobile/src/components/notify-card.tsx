import Ionicons from '@expo/vector-icons/Ionicons';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform, Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';

import { Button, T } from '@/components/ui';
import { haptic, notifyState, syncNotifications, turnOnNotifications, type NotifyState } from '@/lib/device';
import { useStore } from '@/lib/store';
import { C, F } from '@/theme';

/** Web preview only: ?notify=ask|blocked|muted */
function webPreview(): NotifyState {
  const k = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('notify') : null;
  if (k === 'ask' || k === 'blocked') return { kind: k };
  if (k === 'muted') return { kind: 'muted', channel: 'water', name: 'Water reminders' };
  return { kind: 'on' };
}

/** Live notification state; re-checked whenever the user comes back to Diya (e.g. from Settings). */
export function useNotifyState() {
  const [state, setState] = useState<NotifyState | null>(Platform.OS === 'web' ? webPreview() : null);
  const refresh = useCallback(() => notifyState().then(setState).catch(() => {}), []);
  useEffect(() => {
    if (Platform.OS === 'web') return;
    refresh();
    const sub = AppState.addEventListener('change', (s) => s === 'active' && refresh());
    return () => sub.remove();
  }, [refresh]);
  return { state, refresh };
}

const WHY = [
  { icon: 'water' as const, txt: 'Water', color: '#5BC0F8' },
  { icon: 'alarm' as const, txt: 'Your plan', color: '#C4B5FD' },
  { icon: 'flame' as const, txt: 'Tonight’s diya', color: C.flame },
];

/**
 * Shown on Today while reminders are off: explains what you miss, one button to turn them on
 * (Android's dialog if it still asks, otherwise straight to Diya's notification settings).
 * "Not now" hides it for a few days, so it never nags.
 */
export function NotifyCard() {
  const { state, refresh } = useNotifyState();
  const snooze = useStore((s) => s.notifySnooze);
  const snoozeCard = useStore((s) => s.snoozeNotifyCard);
  const [justOn, setJustOn] = useState(false);
  const wasOff = useRef(false);

  useEffect(() => {
    if (!state) return;
    if (state.kind !== 'on') wasOff.current = true;
    else if (wasOff.current) {
      // came back from Settings with reminders on
      wasOff.current = false;
      haptic.success();
      syncNotifications().catch(() => {});
      setJustOn(true);
      const t = setTimeout(() => setJustOn(false), 3500);
      return () => clearTimeout(t);
    }
  }, [state]);

  if (justOn)
    return (
      <Animated.View entering={FadeIn} exiting={FadeOut} style={[styles.card, styles.ok]}>
        <Ionicons name="checkmark-circle" size={22} color={C.success} />
        <T style={styles.okTxt}>Reminders are on. Diya’s got your back.</T>
      </Animated.View>
    );
  if (!state || state.kind === 'on' || Date.now() < snooze.until) return null;

  const muted = state.kind === 'muted';
  return (
    <Animated.View entering={FadeIn.duration(300)} exiting={FadeOut} style={styles.card}>
      <View style={styles.head}>
        <View style={styles.bell}>
          <Ionicons name="notifications-off" size={20} color={C.flame} />
        </View>
        <View style={{ flex: 1 }}>
          <T style={styles.title}>{muted ? `“${state.name}” are muted` : 'Your reminders are off'}</T>
          <T style={styles.body}>{muted ? 'Diya can’t ping you for this one.' : 'So Diya can’t nudge you when it matters:'}</T>
        </View>
      </View>
      {!muted ? (
        <View style={styles.why}>
          {WHY.map((w) => (
            <View key={w.txt} style={styles.chip}>
              <Ionicons name={w.icon} size={13} color={w.color} />
              <T style={styles.chipTxt}>{w.txt}</T>
            </View>
          ))}
        </View>
      ) : null}
      <Button
        title={muted ? 'Turn it back on' : 'Turn on reminders'}
        icon={<Ionicons name="notifications" size={17} color="#2A1606" />}
        onPress={async () => {
          haptic.tap();
          const ok = await turnOnNotifications();
          refresh();
          if (ok) setJustOn(true);
        }}
        style={{ marginTop: 14 }}
      />
      {state.kind === 'blocked' || muted ? (
        <View style={styles.steps}>
          <T style={styles.stepTxt}>
            Opens Diya’s settings. Switch on <T style={styles.stepB}>{muted ? state.name : 'Allow notifications'}</T>, then come back.
          </T>
        </View>
      ) : null}
      <View style={styles.foot}>
        <Ionicons name="shield-checkmark-outline" size={13} color={C.muted} />
        <T style={styles.footTxt}>Only what you choose. No ads, ever. Mute any type in Me.</T>
        <Pressable
          onPress={() => {
            haptic.tap();
            snoozeCard();
          }}
          hitSlop={10}
        >
          <T style={styles.later}>Not now</T>
        </Pressable>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: 16,
    borderRadius: 22,
    backgroundColor: 'rgba(255,178,44,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255,178,44,0.28)',
  },
  ok: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: 'rgba(110,231,183,0.08)', borderColor: 'rgba(110,231,183,0.3)' },
  okTxt: { fontFamily: F.semibold, fontSize: 14, color: C.text, flex: 1 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  bell: { width: 42, height: 42, borderRadius: 21, backgroundColor: 'rgba(255,178,44,0.16)', alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: F.semibold, fontSize: 15.5, color: C.text },
  body: { fontFamily: F.regular, fontSize: 13, color: C.muted, marginTop: 2 },
  why: { flexDirection: 'row', gap: 6, marginTop: 12, flexWrap: 'wrap' },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.06)' },
  chipTxt: { fontFamily: F.medium, fontSize: 12.5, color: C.text },
  steps: { marginTop: 10, paddingHorizontal: 4 },
  stepTxt: { fontFamily: F.regular, fontSize: 12.5, color: C.muted, textAlign: 'center', lineHeight: 18 },
  stepB: { fontFamily: F.semibold, fontSize: 12.5, color: C.text },
  foot: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 12 },
  footTxt: { fontFamily: F.regular, fontSize: 11.5, color: C.muted, flex: 1 },
  later: { fontFamily: F.semibold, fontSize: 12.5, color: C.flame },
});
