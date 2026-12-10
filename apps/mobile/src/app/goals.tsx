import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Alert, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { KeyboardAvoidingView, KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { FadeInDown, LinearTransition } from 'react-native-reanimated';
import {
  addDays,
  freeSlot,
  GOAL_ICON_LABEL,
  GOAL_ICONS,
  goalIcon,
  type GoalIcon,
  GOAL_TARGETS,
  goalProgress,
  MAX_ACTIVE_GOALS,
  parseDay,
  type Goal,
  type GoalHorizon,
  type GoalProgress,
} from '@diya/core';

import { Image } from 'expo-image';

import { GoalIconImg } from '@/components/goal-icon';
import { Backdrop, Button, Card, T } from '@/components/ui';
import { goalImg, img } from '@/lib/assets';
import { aiOnline, goalSteps } from '@/lib/ai';
import { useToday } from '@/lib/derived';
import { haptic } from '@/lib/device';
import { useStore } from '@/lib/store';
import { C, F, MAX_W } from '@/theme';

/** Goals: short-term and long-term, max 3 active. Daily tasks link to them; Lau can break them into next steps. */
export default function Goals() {
  const insets = useSafeAreaInsets();
  const goals = useStore((s) => s.goals);
  const tasks = useStore((s) => s.tasks);
  const t = useToday();
  const active = goals.filter((g) => !g.doneAt);
  const achieved = goals.filter((g) => g.doneAt).sort((a, b) => (b.doneAt ?? 0) - (a.doneAt ?? 0));
  const progress = useMemo(() => active.map((g) => goalProgress(g, tasks, t.today)), [active, tasks, t.today]);
  const [editing, setEditing] = useState<Goal | 'new' | null>(active.length ? null : 'new');

  return (
    <View style={styles.root}>
      <Backdrop />
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <KeyboardAwareScrollView contentContainerStyle={[styles.body, { paddingTop: insets.top + 10, paddingBottom: insets.bottom + 40 }]} keyboardShouldPersistTaps="handled" bottomOffset={24}>
          <Pressable onPress={() => router.back()} hitSlop={12} accessibilityLabel="Close">
            <Ionicons name="close" size={26} color={C.muted} />
          </Pressable>
          <T v="display" style={{ marginTop: 12 }}>
            Your goals
          </T>
          <T v="body" style={{ color: C.muted, marginTop: 6 }}>
            Up to {MAX_ACTIVE_GOALS} at a time. Link tomorrow’s tasks to them and watch them move.
          </T>

          <View style={{ gap: 14, marginTop: 22 }}>
            {progress.map((p) =>
              editing !== 'new' && editing?.id === p.goal.id ? (
                <GoalForm key={p.goal.id} goal={p.goal} onDone={() => setEditing(null)} />
              ) : (
                <GoalCard key={p.goal.id} p={p} today={t.today} onEdit={() => setEditing(p.goal)} />
              ),
            )}
          </View>

          {editing === 'new' ? (
            <View style={{ marginTop: 14 }}>
              <GoalForm onDone={() => setEditing(null)} />
            </View>
          ) : active.length < MAX_ACTIVE_GOALS ? (
            <Pressable onPress={() => setEditing('new')} style={styles.add}>
              <Ionicons name="add" size={18} color={C.flame} />
              <T style={{ fontFamily: F.semibold, color: C.flame, fontSize: 14.5 }}>{active.length ? 'Add another goal' : 'Add your first goal'}</T>
            </Pressable>
          ) : (
            <T v="caption" style={{ textAlign: 'center', marginTop: 16 }}>
              3 goals is the sweet spot. Finish one to add another.
            </T>
          )}

          {achieved.length ? (
            <>
              <T v="label" style={{ marginTop: 30, marginBottom: 10 }}>
                Achieved 🏆
              </T>
              <Card style={{ paddingVertical: 6 }}>
                {achieved.map((g) => (
                  <View key={g.id} style={styles.doneRow}>
                    <GoalIconImg goal={g} size={34} />
                    <View style={{ flex: 1 }}>
                      <T style={{ fontFamily: F.semibold, fontSize: 14.5, color: C.text }}>{g.title}</T>
                      <T v="caption" style={{ fontSize: 12 }}>
                        {new Date(g.doneAt!).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}
                      </T>
                    </View>
                  </View>
                ))}
              </Card>
            </>
          ) : null}
        </KeyboardAwareScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

/* ------------------------------------------------------------------ card */

function GoalCard({ p, today, onEdit }: { p: GoalProgress; today: string; onEdit: () => void }) {
  const updateGoal = useStore((s) => s.updateGoal);
  const addTasks = useStore((s) => s.addTasks);
  const tasks = useStore((s) => s.tasks);
  const [steps, setSteps] = useState<string[] | null>(null);
  const [added, setAdded] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const g = p.goal;
  const tomorrow = addDays(today, 1);

  const status =
    p.status === 'new'
      ? { text: 'Just started', color: C.muted }
      : p.status === 'on-track'
        ? { text: 'On track', color: C.success }
        : { text: p.daysSinceDone ? `Quiet for ${p.daysSinceDone} days` : 'Not started yet', color: C.flame };
  const left =
    p.daysLeft === null ? null : p.daysLeft < 0 ? `${-p.daysLeft} days over` : p.daysLeft === 0 ? 'Due today' : p.daysLeft < 60 ? `${p.daysLeft} days left` : `${Math.round(p.daysLeft / 30)} months left`;

  // last 7 days: did a linked task get done that day?
  const week = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));
  const doneDays = new Set(tasks.filter((x) => x.goalId === g.id && x.done).map((x) => x.day));

  const askSteps = async () => {
    setBusy(true);
    const r = await goalSteps(g);
    setBusy(false);
    setSteps(r.steps);
  };
  const toTomorrow = (title: string) => {
    haptic.success();
    const planned = tasks.filter((x) => x.day === tomorrow);
    addTasks(tomorrow, [{ title, startMinute: freeSlot(planned, 18 * 60, 30), durationMin: 30, goalId: g.id }]);
    setAdded([...added, title]);
  };
  const achieve = () => {
    const go = () => {
      haptic.success();
      updateGoal(g.id, { doneAt: Date.now() });
    };
    if (Platform.OS === 'web') return go();
    Alert.alert('Goal achieved? 🏆', `Mark “${g.title}” as done. It moves to your Achieved list.`, [
      { text: 'Not yet', style: 'cancel' },
      { text: 'Yes, achieved!', onPress: go },
    ]);
  };

  return (
    <Animated.View entering={FadeInDown.duration(300)} layout={LinearTransition}>
      <Card>
        <Pressable onPress={onEdit} style={styles.cardHead} accessibilityLabel={`Edit ${g.title}`}>
          <View style={styles.emoji}>
            <GoalIconImg goal={g} size={44} />
          </View>
          <View style={{ flex: 1 }}>
            <T v="h2" style={{ fontSize: 16.5 }}>
              {g.title}
            </T>
            <T v="caption" style={{ fontSize: 12.5, marginTop: 2 }}>
              {g.horizon === 'short' ? 'Short-term' : 'Long-term'}
              {left ? ` · ${left}` : ''}
              {g.targetDay ? ` · ${parseDay(g.targetDay).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}` : ''}
            </T>
          </View>
          <Ionicons name="create-outline" size={18} color={C.dim} />
        </Pressable>

        <View style={styles.stats}>
          <View style={styles.dots}>
            {week.map((d) => (
              <View key={d} style={[styles.dot, doneDays.has(d) && styles.dotOn]} />
            ))}
          </View>
          <T style={[styles.status, { color: status.color }]}>{status.text}</T>
        </View>
        <T v="caption" style={{ fontSize: 12.5 }}>
          {p.done7} done this week · {p.done} in total
        </T>

        {steps ? (
          <View style={styles.steps}>
            <T v="label" style={{ marginBottom: 6 }}>
              {aiOnline() ? 'Next steps from Lau ✨' : 'Next steps'}
            </T>
            {steps.map((st) => {
              const on = added.includes(st);
              return (
                <View key={st} style={styles.stepRow}>
                  <T style={{ flex: 1, fontFamily: F.medium, fontSize: 14, color: C.text }}>{st}</T>
                  <Pressable onPress={() => !on && toTomorrow(st)} disabled={on} style={[styles.stepAdd, on && styles.stepAdded]}>
                    <Ionicons name={on ? 'checkmark' : 'add'} size={14} color={on ? C.success : '#2A1606'} />
                    <T style={[styles.stepAddTxt, on && { color: C.success }]}>{on ? 'Added' : 'Tomorrow'}</T>
                  </Pressable>
                </View>
              );
            })}
          </View>
        ) : null}

        <View style={styles.actions}>
          {!steps ? (
            <Pressable onPress={askSteps} disabled={busy} style={styles.act}>
              {busy ? <Image source={img.thinking} style={{ width: 22, height: 22 }} contentFit="contain" /> : <Ionicons name="sparkles" size={15} color={C.flame} />}
              <T style={styles.actTxt}>{busy ? 'Thinking…' : 'Plan next steps'}</T>
            </Pressable>
          ) : (
            <View style={{ flex: 1 }} />
          )}
          <Pressable onPress={achieve} style={styles.act}>
            <Ionicons name="trophy-outline" size={15} color={C.muted} />
            <T style={[styles.actTxt, { color: C.muted }]}>Achieved</T>
          </Pressable>
        </View>
      </Card>
    </Animated.View>
  );
}

/* ------------------------------------------------------------------ form */

function GoalForm({ goal, onDone }: { goal?: Goal; onDone: () => void }) {
  const addGoal = useStore((s) => s.addGoal);
  const updateGoal = useStore((s) => s.updateGoal);
  const deleteGoal = useStore((s) => s.deleteGoal);
  const t = useToday();
  const [title, setTitle] = useState(goal?.title ?? '');
  const [icon, setIcon] = useState<GoalIcon>(goal ? goalIcon(goal) : 'target');
  const [target, setTarget] = useState<number | null | 'keep'>(goal ? 'keep' : 30);
  const horizonFor = (days: number | null): GoalHorizon => GOAL_TARGETS.find((x) => x.days === days)?.horizon ?? 'long';

  const save = () => {
    if (!title.trim()) return;
    haptic.success();
    const targetDay = target === 'keep' ? (goal?.targetDay ?? null) : target === null ? null : addDays(t.today, target);
    const horizon = target === 'keep' ? (goal?.horizon ?? 'long') : horizonFor(target);
    if (goal) updateGoal(goal.id, { title: title.trim(), icon, targetDay, horizon });
    else addGoal({ title, icon, targetDay, horizon });
    onDone();
  };
  const remove = () => {
    if (!goal) return onDone();
    const go = () => {
      deleteGoal(goal.id);
      onDone();
    };
    if (Platform.OS === 'web') return go();
    Alert.alert('Delete this goal?', 'Your tasks stay; they just won’t be linked to it any more.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: go },
    ]);
  };

  return (
    <Card style={{ borderWidth: 1, borderColor: 'rgba(255,178,44,0.35)' }}>
      <T v="label" style={{ marginBottom: 10 }}>
        {goal ? 'Edit goal' : 'New goal'}
      </T>
      <TextInput
        value={title}
        onChangeText={setTitle}
        placeholder="e.g. Run a 10K, Learn Spanish, Save ₹50,000"
        placeholderTextColor={C.dim}
        maxLength={60}
        autoFocus={!goal}
        style={styles.input}
      />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, marginTop: 12 }}>
        {GOAL_ICONS.map((ic) => (
          <Pressable key={ic} onPress={() => setIcon(ic)} style={[styles.emojiPick, icon === ic && styles.emojiOn]} accessibilityLabel={GOAL_ICON_LABEL[ic]}>
            <Image source={goalImg[ic]} style={{ width: 40, height: 40 }} contentFit="contain" />
          </Pressable>
        ))}
      </ScrollView>
      <T v="caption" style={{ marginTop: 6, fontSize: 12, color: C.flame }}>
        {GOAL_ICON_LABEL[icon]}
      </T>
      <T v="caption" style={{ marginTop: 12, marginBottom: 8 }}>
        By when?
      </T>
      <View style={styles.targets}>
        {GOAL_TARGETS.map((x) => {
          const on = target === x.days;
          return (
            <Pressable key={x.label} onPress={() => setTarget(x.days)} style={[styles.chip, on && styles.chipOn]}>
              <T style={[styles.chipTxt, on && styles.chipTxtOn]}>{x.label}</T>
            </Pressable>
          );
        })}
      </View>
      <T v="caption" style={{ fontSize: 12, marginTop: 8 }}>
        {target === 'keep'
          ? goal?.targetDay
            ? `Currently ${parseDay(goal.targetDay).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })}`
            : 'No date'
          : horizonFor(target) === 'short'
            ? 'Short-term goal'
            : 'Long-term goal'}
      </T>
      <View style={{ flexDirection: 'row', gap: 10, marginTop: 16 }}>
        <Button kind="ghost" title={goal ? 'Delete' : 'Cancel'} onPress={remove} style={{ flex: 1 }} />
        <Button title={goal ? 'Save' : 'Add goal'} disabled={!title.trim()} onPress={save} style={{ flex: 1.4 }} />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.night },
  body: { paddingHorizontal: 20, width: '100%', maxWidth: MAX_W, alignSelf: 'center' },
  add: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, padding: 16, marginTop: 14, borderRadius: 20, borderWidth: 1, borderStyle: 'dashed', borderColor: 'rgba(255,178,44,0.4)' },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  emoji: { width: 56, height: 56, borderRadius: 18, backgroundColor: 'rgba(255,178,44,0.1)', alignItems: 'center', justifyContent: 'center' },
  stats: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 16, marginBottom: 6 },
  dots: { flexDirection: 'row', gap: 6 },
  dot: { width: 14, height: 14, borderRadius: 7, backgroundColor: 'rgba(255,255,255,0.08)' },
  dotOn: { backgroundColor: C.flame },
  status: { fontFamily: F.semibold, fontSize: 12.5 },
  steps: { marginTop: 14, paddingTop: 12, borderTopWidth: 1, borderTopColor: C.line },
  stepRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 7 },
  stepAdd: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, height: 30, borderRadius: 999, backgroundColor: C.flame },
  stepAdded: { backgroundColor: 'rgba(110,231,183,0.12)' },
  stepAddTxt: { fontFamily: F.semibold, fontSize: 12, color: '#2A1606' },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 14 },
  act: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, height: 36, borderRadius: 999, borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)' },
  actTxt: { fontFamily: F.semibold, fontSize: 13, color: C.flame },
  doneRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  input: { color: C.text, fontFamily: F.semibold, fontSize: 17, paddingVertical: 10, paddingHorizontal: 14, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.06)', outlineStyle: 'none' as never },
  emojiPick: { width: 54, height: 54, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.05)' },
  emojiOn: { backgroundColor: 'rgba(255,178,44,0.2)', borderWidth: 1, borderColor: C.flame },
  targets: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingHorizontal: 13, paddingVertical: 8, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.06)' },
  chipOn: { backgroundColor: C.flame },
  chipTxt: { fontFamily: F.medium, fontSize: 13, color: C.muted },
  chipTxtOn: { color: '#2A1606', fontFamily: F.bold },
});
