import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { expensesOn, minuteLabel, sumAmount, type DayKey, type Note } from '@diya/core';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, LinearTransition } from 'react-native-reanimated';

import { Card, T } from '@/components/ui';
import { cancelNoteReminder, haptic } from '@/lib/device';
import { useMoney } from '@/lib/money';
import { useStore } from '@/lib/store';
import { C, F } from '@/theme';

/** The "write anything, anytime" bar on Today: tap to type, mic to speak, wallet for an expense. */
export function QuickBar() {
  return (
    <View style={styles.bar}>
      <Pressable onPress={() => router.push('/capture')} style={styles.barMain} accessibilityLabel="Jot a thought, reminder or expense">
        <Ionicons name="create-outline" size={19} color={C.flame} />
        <T style={styles.barTxt} numberOfLines={1}>
          Jot a thought, reminder or expense…
        </T>
      </Pressable>
      <Pressable onPress={() => router.push({ pathname: '/capture', params: { voice: '1' } })} style={styles.barBtn} accessibilityLabel="Speak it">
        <Ionicons name="mic" size={19} color="#2A1606" />
      </Pressable>
    </View>
  );
}

const timeOf = (n: Note) => {
  const d = new Date(n.createdAt);
  return minuteLabel(d.getHours() * 60 + d.getMinutes());
};

/** A day's jotted thoughts & reminders (+ what was spent). Tap to edit, tick reminders. */
export function DayNotes({ day, compact, emptyHint = true }: { day: DayKey; compact?: boolean; emptyHint?: boolean }) {
  const notes = useStore((s) => s.notes).filter((n) => n.day === day).sort((a, b) => a.createdAt - b.createdAt);
  const spent = useStore((s) => s.expenses);
  const updateNote = useStore((s) => s.updateNote);
  const { fmt } = useMoney();
  const dayExp = expensesOn(spent, day);
  const total = sumAmount(dayExp);

  if (!notes.length && !dayExp.length && !emptyHint) return null;
  return (
    <Card style={{ paddingVertical: 14 }}>
      {notes.length ? (
        notes.map((n) => (
          <Animated.View key={n.id} entering={FadeInDown.duration(220)} layout={LinearTransition}>
            <Pressable onPress={() => router.push({ pathname: '/capture', params: { id: n.id } })} style={styles.note}>
              {n.kind === 'reminder' ? (
                <Pressable
                  onPress={() => {
                    haptic.tap();
                    updateNote(n.id, { done: !n.done });
                    if (!n.done) cancelNoteReminder(n.id).catch(() => {});
                  }}
                  hitSlop={8}
                  style={[styles.check, n.done && styles.checkOn]}
                  accessibilityLabel={n.done ? 'Mark not done' : 'Mark done'}
                >
                  {n.done ? <Ionicons name="checkmark" size={13} color="#0E2A1F" /> : null}
                </Pressable>
              ) : (
                <View style={styles.dot} />
              )}
              <View style={{ flex: 1 }}>
                <T style={[styles.noteTxt, n.done && styles.done]} numberOfLines={compact ? 2 : undefined}>
                  {n.text}
                </T>
                <T v="caption" style={{ fontSize: 11.5, marginTop: 2 }}>
                  {n.kind === 'reminder' && n.remindMinute !== undefined ? `⏰ ${minuteLabel(n.remindMinute)}` : timeOf(n)}
                </T>
              </View>
            </Pressable>
          </Animated.View>
        ))
      ) : emptyHint ? (
        <T v="caption" style={{ paddingHorizontal: 4, lineHeight: 19 }}>
          Nothing jotted yet. Thoughts, reminders and expenses you add during the day show up here and on tonight’s page.
        </T>
      ) : null}
      {dayExp.length ? (
        <Pressable onPress={() => router.push('/money')} style={[styles.spent, notes.length || emptyHint ? styles.spentSep : null]}>
          <Ionicons name="wallet-outline" size={17} color={C.flame} />
          <T style={styles.spentTxt}>
            Spent {fmt(total)} · {dayExp.length} {dayExp.length === 1 ? 'expense' : 'expenses'}
          </T>
          <Ionicons name="chevron-forward" size={16} color={C.dim} />
        </Pressable>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 22 },
  barMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, height: 52, paddingHorizontal: 16, borderRadius: 26, backgroundColor: 'rgba(255,255,255,0.06)', borderWidth: 1, borderColor: 'rgba(255,178,44,0.25)' },
  barTxt: { flex: 1, fontFamily: F.medium, fontSize: 14.5, color: C.muted },
  barBtn: { width: 52, height: 52, borderRadius: 26, backgroundColor: C.flame, alignItems: 'center', justifyContent: 'center' },
  note: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingVertical: 8, paddingHorizontal: 4 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: C.flame, marginTop: 7, marginHorizontal: 5 },
  check: { width: 18, height: 18, borderRadius: 6, borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.35)', alignItems: 'center', justifyContent: 'center', marginTop: 2 },
  checkOn: { backgroundColor: C.success, borderColor: C.success },
  noteTxt: { fontFamily: F.regular, fontSize: 15, lineHeight: 21, color: C.text },
  done: { color: C.muted, textDecorationLine: 'line-through' },
  spent: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, paddingHorizontal: 4 },
  spentSep: { marginTop: 6, paddingTop: 12, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.07)' },
  spentTxt: { flex: 1, fontFamily: F.semibold, fontSize: 14, color: C.text },
});
