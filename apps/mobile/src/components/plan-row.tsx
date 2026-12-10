import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useRef } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View, type ScrollViewInstance } from 'react-native';
import { DURATIONS, durationLabel, minuteLabel, type Goal } from '@diya/core';

import { GoalIconImg } from '@/components/goal-icon';
import { haptic } from '@/lib/device';
import type { PlanInput } from '@/lib/store';
import { C, F } from '@/theme';

const SLOTS = Array.from({ length: (23 - 5) * 2 + 1 }, (_, i) => 5 * 60 + i * 30); // 5:00 am … 11:00 pm

/** One planned task: what + when + how long. The first 3 are the day's priorities. */
export function PlanRow({
  index,
  value,
  onChange,
  onRemove,
  open,
  onOpen,
  goals = [],
}: {
  goals?: Goal[];
  index: number;
  value: PlanInput;
  onChange: (v: PlanInput) => void;
  onRemove?: () => void;
  open: boolean;
  onOpen: () => void;
}) {
  const scroller = useRef<ScrollViewInstance>(null);
  useEffect(() => {
    if (open) {
      const i = SLOTS.indexOf(value.startMinute);
      setTimeout(() => scroller.current?.scrollTo({ x: Math.max(0, i * 86 - 100), animated: false }), 30);
    }
  }, [open, value.startMinute]);

  const goal = goals.find((g) => g.id === value.goalId);

  return (
    <View style={[styles.card, open && styles.cardOpen]}>
      <View style={styles.row}>
        <View style={[styles.num, index >= 3 && styles.numExtra]}>
          <Text style={[styles.numTxt, index >= 3 && { color: C.muted }]}>{index + 1}</Text>
        </View>
        <TextInput
          value={value.title}
          onChangeText={(title) => onChange({ ...value, title })}
          placeholder={['Most important thing', 'Second priority', 'One more win'][index] ?? 'Another task'}
          placeholderTextColor={C.dim}
          maxLength={60}
          style={styles.input}
        />
        {onRemove ? (
          <Pressable onPress={onRemove} hitSlop={10} accessibilityLabel="Remove">
            <Ionicons name="close-circle" size={20} color={C.dim} />
          </Pressable>
        ) : null}
      </View>
      {value.carriedFrom ? <Text style={styles.carried}>↪ carried from today</Text> : null}
      {goal && !open ? (
        <Pressable onPress={onOpen} style={styles.goalTag}>
          <GoalIconImg goal={goal} size={18} />
          <Text style={styles.goalTagTxt} numberOfLines={1}>
            {goal.title}
          </Text>
        </Pressable>
      ) : null}

      <Pressable onPress={onOpen} style={styles.when}>
        <Ionicons name="time-outline" size={15} color={C.flame} />
        <Text style={styles.whenTxt}>
          {minuteLabel(value.startMinute)} – {minuteLabel(value.startMinute + value.durationMin)}
        </Text>
        <Text style={styles.whenDur}>· {durationLabel(value.durationMin)}</Text>
        <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={15} color={C.dim} style={{ marginLeft: 'auto' }} />
      </Pressable>

      {open ? (
        <View style={{ marginTop: 10, gap: 10 }}>
          <ScrollView ref={scroller} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
            {SLOTS.map((m) => {
              const on = m === value.startMinute;
              return (
                <Pressable
                  key={m}
                  onPress={() => {
                    haptic.tap();
                    onChange({ ...value, startMinute: m });
                  }}
                  style={[styles.chip, on && styles.chipOn]}
                >
                  <Text style={[styles.chipTxt, on && styles.chipTxtOn]}>{minuteLabel(m)}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {DURATIONS.map((d) => {
              const on = d === value.durationMin;
              return (
                <Pressable
                  key={d}
                  onPress={() => {
                    haptic.tap();
                    onChange({ ...value, durationMin: d });
                  }}
                  style={[styles.chip, { flex: 1, alignItems: 'center' }, on && styles.chipOn]}
                >
                  <Text style={[styles.chipTxt, on && styles.chipTxtOn]}>{durationLabel(d)}</Text>
                </Pressable>
              );
            })}
          </View>
          {goals.length ? (
            <View>
              <Text style={styles.goalLbl}>For which goal?</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                {[null, ...goals].map((g) => {
                  const on = (g?.id ?? undefined) === value.goalId;
                  return (
                    <Pressable
                      key={g?.id ?? 'none'}
                      onPress={() => {
                        haptic.tap();
                        onChange({ ...value, goalId: g?.id });
                      }}
                      style={[styles.chip, { minWidth: 0, maxWidth: 200, flexDirection: 'row', alignItems: 'center', gap: 6 }, on && styles.chipOn]}
                    >
                      {g ? <GoalIconImg goal={g} size={18} /> : null}
                      <Text style={[styles.chipTxt, on && styles.chipTxtOn]} numberOfLines={1}>
                        {g ? g.title : 'No goal'}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.045)', borderWidth: 1, borderColor: C.line, padding: 14 },
  cardOpen: { borderColor: 'rgba(255,178,44,0.4)' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  num: { width: 26, height: 26, borderRadius: 13, backgroundColor: 'rgba(255,178,44,0.15)', alignItems: 'center', justifyContent: 'center' },
  numExtra: { backgroundColor: 'rgba(255,255,255,0.08)' },
  numTxt: { fontFamily: F.bold, fontSize: 13, color: C.flame },
  input: { flex: 1, minWidth: 0, fontFamily: F.semibold, fontSize: 16, color: C.text, paddingVertical: 4, outlineStyle: 'none' as never },
  carried: { fontFamily: F.regular, fontSize: 11.5, color: C.dim, marginLeft: 36, marginTop: 2 },
  when: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10, marginLeft: 36 },
  whenTxt: { fontFamily: F.semibold, fontSize: 13.5, color: C.text },
  whenDur: { fontFamily: F.regular, fontSize: 13, color: C.muted },
  chip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.06)', minWidth: 80, alignItems: 'center' },
  chipOn: { backgroundColor: C.flame },
  chipTxt: { fontFamily: F.medium, fontSize: 12.5, color: C.muted },
  chipTxtOn: { color: '#2A1606', fontFamily: F.bold },
  goalTag: { flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start', marginLeft: 36, marginTop: 8, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: 'rgba(155,140,255,0.14)', maxWidth: '85%' },
  goalTagTxt: { fontFamily: F.medium, fontSize: 12, color: '#C9C0FF', flexShrink: 1 },
  goalLbl: { fontFamily: F.medium, fontSize: 12, color: C.muted, marginBottom: 6 },
});
