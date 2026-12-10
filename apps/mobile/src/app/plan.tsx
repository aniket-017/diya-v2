import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { KeyboardAvoidingView, KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { activeGoals, addDays, MAX_TASKS, MAX_TOP, parseDay, type ParsedTask } from '@diya/core';

import { PlanRow } from '@/components/plan-row';
import { SpeakPlan } from '@/components/speak-plan';
import { Backdrop, Button, T } from '@/components/ui';
import { useToday } from '@/lib/derived';
import { useStore, type PlanInput } from '@/lib/store';
import { C, F, MAX_W } from '@/theme';

/** Edit today's or tomorrow's plan (outside the nightly ritual). */
export default function PlanEditor() {
  const insets = useSafeAreaInsets();
  const { which } = useLocalSearchParams<{ which?: 'today' | 'tomorrow' }>();
  const t = useToday();
  const savePlan = useStore((s) => s.savePlan);
  const goals = activeGoals(useStore((s) => s.goals));
  const day = which === 'today' ? t.today : addDays(t.today, 1);
  const existing = which === 'today' ? t.plan : t.tomorrowPlan;
  const startDefault = which === 'today' ? Math.min(22 * 60, Math.ceil((t.minute + 30) / 30) * 30) : 9 * 60;
  const [plan, setPlan] = useState<PlanInput[]>(
    existing.length
      ? existing.map((x) => ({ id: x.id, title: x.title, startMinute: x.startMinute, durationMin: x.durationMin, carriedFrom: x.carriedFrom, goalId: x.goalId }))
      : [{ title: '', startMinute: startDefault, durationMin: 60 }],
  );
  const [open, setOpen] = useState<number | null>(null);
  const addParsed = (tasks: ParsedTask[]) => {
    const keep = plan.filter((p) => p.title.trim());
    setPlan([...keep, ...tasks.filter((x) => !keep.some((k) => k.title.toLowerCase() === x.title.toLowerCase()))].slice(0, MAX_TASKS));
    setOpen(null);
  };
  const label = which === 'today' ? 'today' : parseDay(day).toLocaleDateString(undefined, { weekday: 'long' });

  return (
    <View style={styles.root}>
      <Backdrop />
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <KeyboardAwareScrollView contentContainerStyle={[styles.body, { paddingTop: insets.top + 10 }]} keyboardShouldPersistTaps="handled" bottomOffset={24}>
          <Pressable onPress={() => router.back()} hitSlop={12} accessibilityLabel="Close">
            <Ionicons name="close" size={26} color={C.muted} />
          </Pressable>
          <T v="title" style={{ marginTop: 16 }}>
            Plan for {label}
          </T>
          <T v="caption" style={{ marginTop: 6 }}>
            Your first {MAX_TOP} are your priorities. Give each task a time and Diya will nudge you when it starts.
          </T>
          <View style={{ marginTop: 18 }}>
            <SpeakPlan onTasks={addParsed} dayStart={startDefault} />
          </View>
          <View style={{ gap: 10, marginTop: 14 }}>
            {plan.map((p, i) => (
              <PlanRow
                goals={goals}
                key={i}
                index={i}
                value={p}
                open={open === i}
                onOpen={() => setOpen(open === i ? null : i)}
                onChange={(v) => setPlan(plan.map((x, k) => (k === i ? v : x)))}
                onRemove={plan.length > 1 ? () => setPlan(plan.filter((_, k) => k !== i)) : undefined}
              />
            ))}
            {plan.length < MAX_TASKS ? (
              <Pressable
                onPress={() => setPlan([...plan, { title: '', startMinute: Math.min(22 * 60, (plan.at(-1)?.startMinute ?? startDefault) + 120), durationMin: 60 }])}
                style={styles.add}
              >
                <Ionicons name="add" size={18} color={C.flame} />
                <T style={{ fontFamily: F.semibold, color: C.flame, fontSize: 14 }}>{plan.length < MAX_TOP ? `Add priority ${plan.length + 1}` : 'Add another task'}</T>
              </Pressable>
            ) : null}
          </View>
        </KeyboardAwareScrollView>
        <View style={[styles.footer, { paddingBottom: insets.bottom + 16 }]}>
          <Button
            title="Save plan"
            disabled={!plan.some((p) => p.title.trim())}
            onPress={() => {
              savePlan(day, plan);
              router.back();
            }}
          />
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.night },
  body: { paddingHorizontal: 20, paddingBottom: 30, width: '100%', maxWidth: MAX_W, alignSelf: 'center' },
  add: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, padding: 14, borderRadius: 18, borderWidth: 1, borderStyle: 'dashed', borderColor: 'rgba(255,178,44,0.4)' },
  footer: { paddingHorizontal: 20, paddingTop: 10, width: '100%', maxWidth: MAX_W, alignSelf: 'center' },
});
