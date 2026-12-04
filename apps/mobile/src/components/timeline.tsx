import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { durationLabel, minuteLabel, type Task } from '@diya/core';

import { haptic } from '@/lib/device';
import { C, F } from '@/theme';

const HOUR_H = 46;
const hourLabel = (h: number) => minuteLabel(h * 60).replace(':00', '');

/**
 * Hour-by-hour view of today's plan: blocks sit at their planned time,
 * a glowing line marks "now". Tap a block to tick it off.
 */
export function DayTimeline({ tasks, minute, onToggle }: { tasks: Task[]; minute: number; onToggle: (id: string) => void }) {
  const first = tasks.length ? Math.min(...tasks.map((t) => t.startMinute)) : 8 * 60;
  const last = tasks.length ? Math.max(...tasks.map((t) => t.startMinute + t.durationMin)) : 20 * 60;
  const startH = Math.max(0, Math.floor(first / 60) - 1);
  const endH = Math.min(24, Math.ceil(last / 60) + 1);
  const hours = Array.from({ length: endH - startH }, (_, i) => startH + i);
  const y = (min: number) => ((min - startH * 60) / 60) * HOUR_H;
  const height = hours.length * HOUR_H;

  return (
    <View style={{ height: height + 8 }}>
      {hours.map((h) => (
        <View key={h} style={[styles.hourRow, { top: (h - startH) * HOUR_H }]}>
          <Text style={styles.hour}>{hourLabel(h)}</Text>
          <View style={styles.hourLine} />
        </View>
      ))}

      {tasks.map((t) => {
        const top = y(t.startMinute);
        const h = Math.max((t.durationMin / 60) * HOUR_H - 4, 40);
        const live = !t.done && minute >= t.startMinute && minute < t.startMinute + t.durationMin;
        const late = !t.done && minute >= t.startMinute + t.durationMin;
        return (
          <Pressable
            key={t.id}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: t.done }}
            onPress={() => {
              haptic.tap();
              onToggle(t.id);
            }}
            style={[styles.block, { top: top + 2, height: h }, t.done && styles.blockDone, live && styles.blockLive, late && styles.blockLate]}
          >
            <View style={[styles.check, t.done && styles.checkOn]}>{t.done ? <Ionicons name="checkmark" size={15} color="#1B1230" /> : null}</View>
            <View style={{ flex: 1 }}>
              <Text numberOfLines={h > 50 ? 2 : 1} style={[styles.title, t.done && styles.titleDone]}>
                {t.title}
              </Text>
              <Text style={[styles.time, live && { color: C.flame }]}>
                {minuteLabel(t.startMinute)} – {minuteLabel(t.startMinute + t.durationMin)}
                {live ? '  ·  now' : late ? '  ·  overdue' : `  ·  ${durationLabel(t.durationMin)}`}
              </Text>
            </View>
          </Pressable>
        );
      })}

      {minute >= startH * 60 && minute <= endH * 60 ? (
        <View style={[styles.now, { top: y(minute) }]} pointerEvents="none">
          <View style={styles.nowDot} />
          <View style={styles.nowLine} />
        </View>
      ) : null}
    </View>
  );
}

const LEFT = 52;
const styles = StyleSheet.create({
  hourRow: { position: 'absolute', left: 0, right: 0, flexDirection: 'row', alignItems: 'flex-start', height: HOUR_H },
  hour: { width: LEFT, fontFamily: F.medium, fontSize: 11, color: C.dim, marginTop: -7 },
  hourLine: { flex: 1, height: 1, backgroundColor: 'rgba(255,255,255,0.06)' },
  block: {
    position: 'absolute',
    left: LEFT + 4,
    right: 0,
    borderRadius: 16,
    backgroundColor: 'rgba(155,140,255,0.14)',
    borderWidth: 1,
    borderColor: 'rgba(155,140,255,0.3)',
    paddingHorizontal: 12,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  blockLive: { backgroundColor: 'rgba(255,178,44,0.16)', borderColor: 'rgba(255,178,44,0.7)' },
  blockLate: { borderColor: 'rgba(255,140,120,0.45)' },
  blockDone: { backgroundColor: 'rgba(110,231,183,0.08)', borderColor: 'rgba(110,231,183,0.25)' },
  check: { width: 24, height: 24, borderRadius: 12, borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.35)', alignItems: 'center', justifyContent: 'center' },
  checkOn: { backgroundColor: C.success, borderColor: C.success },
  title: { fontFamily: F.semibold, fontSize: 14.5, color: C.text },
  titleDone: { textDecorationLine: 'line-through', color: C.muted },
  time: { fontFamily: F.regular, fontSize: 12, color: C.muted, marginTop: 2 },
  now: { position: 'absolute', left: LEFT - 6, right: 0, flexDirection: 'row', alignItems: 'center', marginTop: -5 },
  nowDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: C.flame },
  nowLine: { flex: 1, height: 2, backgroundColor: C.flame, opacity: 0.8 },
});
