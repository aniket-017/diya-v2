import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withRepeat, withTiming, cancelAnimation } from 'react-native-reanimated';

import { haptic } from '@/lib/device';
import { useVoice } from '@/lib/voice';
import { C, F } from '@/theme';

/** Round mic button with a pulsing ring while listening. Calls `onText` with each finished phrase. */
export function VoiceButton({
  onText,
  onPartial,
  size = 44,
  label,
  autoStart,
}: {
  onText: (t: string) => void;
  onPartial?: (t: string) => void;
  size?: number;
  label?: string;
  /** start listening as soon as it appears (e.g. opened from a mic shortcut) */
  autoStart?: boolean;
}) {
  const v = useVoice(onText);
  useEffect(() => {
    if (!autoStart) return;
    const t = setTimeout(() => v.start(), 450);
    return () => clearTimeout(t);
  }, [autoStart]); // eslint-disable-line react-hooks/exhaustive-deps
  const pulse = useSharedValue(0);

  useEffect(() => {
    onPartial?.(v.partial);
  }, [v.partial, onPartial]);

  useEffect(() => {
    if (v.listening) pulse.value = withRepeat(withTiming(1, { duration: 900 }), -1, true);
    else {
      cancelAnimation(pulse);
      pulse.value = 0;
    }
  }, [v.listening, pulse]);

  const ring = useAnimatedStyle(() => ({ opacity: 0.15 + pulse.value * 0.35, transform: [{ scale: 1 + pulse.value * 0.35 }] }));

  return (
    <View style={{ alignItems: 'center' }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={v.listening ? 'Stop voice typing' : 'Start voice typing'}
        disabled={v.busy}
        onPress={() => {
          haptic.tap();
          v.toggle();
        }}
        style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}
      >
        <Animated.View style={[StyleSheet.absoluteFill, { borderRadius: size / 2, backgroundColor: C.flame }, ring]} />
        <View style={[styles.btn, { width: size, height: size, borderRadius: size / 2 }, v.listening && { backgroundColor: C.flame }]}>
          <Ionicons name={v.busy ? 'ellipsis-horizontal' : v.listening ? 'stop' : 'mic'} size={size * 0.45} color={v.listening ? '#2A1606' : C.flame} />
        </View>
      </Pressable>
      {label || v.busy ? <Text style={styles.label}>{v.busy ? 'Writing…' : v.listening ? 'Listening…' : label}</Text> : null}
      {v.micBlocked ? (
        <Pressable onPress={() => v.fixMic()} style={styles.allow} accessibilityRole="button">
          <Ionicons name="mic" size={13} color="#2A1606" />
          <Text style={styles.allowTxt}>Allow microphone</Text>
        </Pressable>
      ) : v.error ? (
        <Text style={styles.err}>{v.error}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  btn: { backgroundColor: 'rgba(255,178,44,0.14)', borderWidth: 1, borderColor: 'rgba(255,178,44,0.45)', alignItems: 'center', justifyContent: 'center' },
  label: { fontFamily: F.medium, fontSize: 11.5, color: C.muted, marginTop: 6 },
  allow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 6, paddingHorizontal: 11, paddingVertical: 6, borderRadius: 14, backgroundColor: C.flame },
  allowTxt: { fontFamily: F.semibold, fontSize: 12, color: '#2A1606' },
  err: { fontFamily: F.regular, fontSize: 11.5, color: C.muted, marginTop: 4, textAlign: 'center', maxWidth: 220 },
});
