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
  guessGoalIcon,
  PART_START,
  stepStatus,
  type DayPart,
  type GoalStep,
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
import { aiOnline, goalSteps, shapeGoal } from '@/lib/ai';
import { VoiceButton } from '@/components/voice-button';
import { useToday } from '@/lib/derived';
import { haptic } from '@/lib/device';
import { uid, useStore } from '@/lib/store';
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

const PART_LABEL: Record<DayPart, string> = { morning: 'morning', afternoon: 'afternoon', evening: 'evening', any: 'any time' };
const durLabel = (m: number) => (m >= 60 ? `${Math.floor(m / 60)} hr${m % 60 ? ` ${m % 60} min` : ''}` : `${m} min`);

function GoalCard({ p, today, onEdit }: { p: GoalProgress; today: string; onEdit: () => void }) {
  const updateGoal = useStore((s) => s.updateGoal);
  const addTasks = useStore((s) => s.addTasks);
  const tasks = useStore((s) => s.tasks);
  const [busy, setBusy] = useState(false);
  const [round, setRound] = useState(0);
  const [ai, setAi] = useState(aiOnline());
  const late = new Date().getHours() >= 21;
  const [dayChoice, setDayChoice] = useState<'today' | 'tomorrow'>('tomorrow');
  const g = p.goal;
  const tomorrow = addDays(today, 1);
  const steps = g.steps ?? [];
  const withState = steps.map((st) => ({ st, ...stepStatus(st, g.id, tasks) }));
  const fresh = withState.filter((x) => x.state === 'new');
  const next = withState.find((x) => x.state === 'planned');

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

  /** fetch steps; keep the ones already planned or done, replace unused ones */
  const askSteps = async (more = false) => {
    haptic.tap();
    setBusy(true);
    const keep = withState.filter((x) => x.state !== 'new').map((x) => x.st).slice(-4);
    const r = await goalSteps(g, steps.map((x) => x.title), more ? round + 1 : 0);
    setBusy(false);
    setAi(r.ai);
    if (more) setRound(round + 1);
    updateGoal(g.id, { steps: [...keep, ...r.steps.map((x) => ({ ...x, id: uid() }))] });
  };
  const place = (st: GoalStep, day: string, planned: { startMinute: number; durationMin: number }[]) => {
    const nowMin = new Date().getHours() * 60 + new Date().getMinutes();
    const from = Math.max(PART_START[st.part], day === today ? Math.ceil((nowMin + 30) / 30) * 30 : 0);
    return freeSlot(planned, from, st.durationMin);
  };
  const addSteps = (list: GoalStep[]) => {
    const day = dayChoice === 'today' && !late ? today : tomorrow;
    const planned: { startMinute: number; durationMin: number }[] = tasks.filter((x) => x.day === day);
    const items = list.map((st) => {
      const startMinute = place(st, day, planned);
      planned.push({ startMinute, durationMin: st.durationMin });
      return { title: st.title, startMinute, durationMin: st.durationMin, goalId: g.id };
    });
    haptic.success();
    addTasks(day, items);
  };
  const dismiss = (id: string) => updateGoal(g.id, { steps: steps.filter((x) => x.id !== id) });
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
  const dayName = (d?: string) => (d === today ? 'today' : d === tomorrow ? 'tomorrow' : d ? parseDay(d).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) : '');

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
        {g.why ? (
          <T v="caption" style={styles.why}>
            “{g.why}”
          </T>
        ) : null}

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
        {next ? (
          <View style={styles.nextBox}>
            <Ionicons name="arrow-forward-circle" size={18} color={C.flame} />
            <T style={{ flex: 1, fontFamily: F.medium, fontSize: 13.5, color: C.text }} numberOfLines={1}>
              Next: {next.st.title}
            </T>
            <T v="caption" style={{ fontSize: 12 }}>
              {dayName(next.day)}
            </T>
          </View>
        ) : null}

        {steps.length ? (
          <View style={styles.steps}>
            <View style={styles.stepsHead}>
              <T v="label">{ai ? 'Next steps from Lau ✨' : 'Next steps'}</T>
              {!late ? (
                <View style={styles.seg}>
                  {(['today', 'tomorrow'] as const).map((d) => (
                    <Pressable key={d} onPress={() => setDayChoice(d)} style={[styles.segBtn, dayChoice === d && styles.segOn]}>
                      <T style={[styles.segTxt, dayChoice === d && { color: '#2A1606' }]}>{d === 'today' ? 'Today' : 'Tomorrow'}</T>
                    </Pressable>
                  ))}
                </View>
              ) : null}
            </View>
            {withState.map(({ st, state, day }) => (
              <Animated.View key={st.id} entering={FadeInDown.duration(220)} layout={LinearTransition} style={styles.stepRow}>
                <View style={{ flex: 1 }}>
                  <T style={[styles.stepTitle, state === 'done' && styles.stepDone]}>{st.title}</T>
                  <T v="caption" style={{ fontSize: 12, marginTop: 2 }}>
                    {durLabel(st.durationMin)} · {PART_LABEL[st.part]}
                  </T>
                </View>
                {state === 'new' ? (
                  <>
                    <Pressable onPress={() => addSteps([st])} style={styles.stepAdd} accessibilityLabel={`Add ${st.title}`}>
                      <Ionicons name="add" size={14} color="#2A1606" />
                      <T style={styles.stepAddTxt}>{dayChoice === 'today' && !late ? 'Today' : 'Tomorrow'}</T>
                    </Pressable>
                    <Pressable onPress={() => dismiss(st.id)} hitSlop={8} accessibilityLabel="Not this one">
                      <Ionicons name="close" size={16} color={C.dim} />
                    </Pressable>
                  </>
                ) : (
                  <View style={[styles.stepAdd, styles.stepAdded]}>
                    <Ionicons name={state === 'done' ? 'checkmark-done' : 'checkmark'} size={14} color={C.success} />
                    <T style={[styles.stepAddTxt, { color: C.success }]}>{state === 'done' ? 'Done' : `Planned ${dayName(day)}`}</T>
                  </View>
                )}
              </Animated.View>
            ))}
            <View style={styles.stepsFoot}>
              {fresh.length > 1 ? (
                <Pressable onPress={() => addSteps(fresh.map((x) => x.st))} style={styles.footBtn}>
                  <Ionicons name="calendar" size={14} color={C.flame} />
                  <T style={styles.actTxt}>Add all {fresh.length}</T>
                </Pressable>
              ) : null}
              <Pressable onPress={() => askSteps(true)} disabled={busy} style={styles.footBtn}>
                {busy ? <Image source={img.thinking} style={{ width: 20, height: 20 }} contentFit="contain" /> : <Ionicons name="refresh" size={14} color={C.flame} />}
                <T style={styles.actTxt}>{busy ? 'Thinking…' : 'More ideas'}</T>
              </Pressable>
            </View>
          </View>
        ) : null}

        <View style={styles.actions}>
          {!steps.length ? (
            <Pressable onPress={() => askSteps(false)} disabled={busy} style={[styles.act, styles.actMain]}>
              {busy ? <Image source={img.thinking} style={{ width: 22, height: 22 }} contentFit="contain" /> : <Ionicons name="sparkles" size={15} color="#2A1606" />}
              <T style={[styles.actTxt, { color: '#2A1606' }]}>{busy ? 'Thinking…' : 'Plan next steps'}</T>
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
  const [why, setWhy] = useState(goal?.why ?? '');
  const [icon, setIcon] = useState<GoalIcon>(goal ? goalIcon(goal) : 'target');
  const [iconTouched, setIconTouched] = useState(!!goal);
  const [target, setTarget] = useState<number | null | 'keep'>(goal ? 'keep' : 30);
  const [shaping, setShaping] = useState(false);
  const [idea, setIdea] = useState<{ title: string; days: number; icon: GoalIcon; why?: string } | null>(null);
  const horizonFor = (days: number | null): GoalHorizon => GOAL_TARGETS.find((x) => x.days === days)?.horizon ?? 'long';

  const changeTitle = (v: string) => {
    setTitle(v);
    setIdea(null);
    if (!iconTouched) setIcon(guessGoalIcon(v)); // the picture follows the words until you pick one
  };
  const shape = async () => {
    haptic.tap();
    setShaping(true);
    const r = await shapeGoal(title, why);
    setShaping(false);
    if (r) setIdea(r);
    else Alert.alert('Couldn’t reach Lau', 'Check your internet and try again.');
  };
  const useIdea = () => {
    if (!idea) return;
    haptic.success();
    setTitle(idea.title);
    setIcon(idea.icon);
    setIconTouched(true);
    setTarget(idea.days);
    if (!why.trim() && idea.why) setWhy(idea.why);
    setIdea(null);
  };
  const save = () => {
    if (!title.trim()) return;
    haptic.success();
    const targetDay = target === 'keep' ? (goal?.targetDay ?? null) : target === null ? null : addDays(t.today, target);
    const horizon = target === 'keep' ? (goal?.horizon ?? 'long') : horizonFor(target);
    if (goal) updateGoal(goal.id, { title: title.trim(), icon, targetDay, horizon, why: why.trim() || undefined });
    else addGoal({ title, icon, targetDay, horizon, why });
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
  const daysLabel = (d: number) => GOAL_TARGETS.find((x) => x.days === d)?.label ?? `${d} days`;

  return (
    <Card style={{ borderWidth: 1, borderColor: 'rgba(255,178,44,0.35)' }}>
      <T v="label" style={{ marginBottom: 10 }}>
        {goal ? 'Edit goal' : 'New goal'}
      </T>
      <View style={styles.inputRow}>
        <TextInput
          value={title}
          onChangeText={changeTitle}
          placeholder="e.g. Run a 10K, Learn Spanish, Save ₹50,000"
          placeholderTextColor={C.dim}
          maxLength={60}
          autoFocus={!goal}
          style={[styles.input, { flex: 1 }]}
        />
        <VoiceButton size={44} onText={(said) => changeTitle(title.trim() ? `${title.trim()} ${said}` : said.replace(/[.]+$/, ''))} />
      </View>

      {aiOnline() && title.trim().length > 2 ? (
        <Pressable onPress={shape} disabled={shaping} style={styles.shape}>
          {shaping ? <Image source={img.thinking} style={{ width: 22, height: 22 }} contentFit="contain" /> : <Ionicons name="sparkles" size={15} color={C.flame} />}
          <T style={styles.actTxt}>{shaping ? 'Lau is thinking…' : 'Make it clear with Lau'}</T>
        </Pressable>
      ) : null}
      {idea ? (
        <Animated.View entering={FadeInDown.duration(220)} style={styles.idea}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Image source={goalImg[idea.icon]} style={{ width: 40, height: 40 }} contentFit="contain" />
            <View style={{ flex: 1 }}>
              <T style={{ fontFamily: F.semibold, fontSize: 15, color: C.text }}>{idea.title}</T>
              <T v="caption" style={{ fontSize: 12, marginTop: 2 }}>
                in {daysLabel(idea.days)}
                {idea.why && !why.trim() ? ` · “${idea.why}”` : ''}
              </T>
            </View>
          </View>
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
            <Button kind="ghost" title="Keep mine" onPress={() => setIdea(null)} style={{ flex: 1 }} />
            <Button title="Use this" onPress={useIdea} style={{ flex: 1 }} />
          </View>
        </Animated.View>
      ) : null}

      <T v="caption" style={{ marginTop: 14, marginBottom: 8 }}>
        Why does it matter? <T v="caption" style={{ color: C.dim }}>(optional, it keeps you going)</T>
      </T>
      <View style={styles.inputRow}>
        <TextInput
          value={why}
          onChangeText={setWhy}
          placeholder="So I can play with my kids without getting tired"
          placeholderTextColor={C.dim}
          maxLength={140}
          multiline
          style={[styles.input, styles.whyInput, { flex: 1 }]}
        />
        <VoiceButton size={40} onText={(said) => setWhy((w) => (w.trim() ? `${w.trim()} ${said}` : said))} />
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, marginTop: 14 }}>
        {GOAL_ICONS.map((ic) => (
          <Pressable
            key={ic}
            onPress={() => {
              setIcon(ic);
              setIconTouched(true);
            }}
            style={[styles.emojiPick, icon === ic && styles.emojiOn]}
            accessibilityLabel={GOAL_ICON_LABEL[ic]}
          >
            <Image source={goalImg[ic]} style={{ width: 40, height: 40 }} contentFit="contain" />
          </Pressable>
        ))}
      </ScrollView>
      <T v="caption" style={{ marginTop: 6, fontSize: 12, color: C.flame }}>
        {GOAL_ICON_LABEL[icon]}
        {!iconTouched && icon !== 'target' ? ' · picked from your words' : ''}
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
  stepRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 9 },
  stepsHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 },
  stepTitle: { fontFamily: F.medium, fontSize: 14.5, color: C.text },
  stepDone: { color: C.muted, textDecorationLine: 'line-through' },
  stepsFoot: { flexDirection: 'row', gap: 8, marginTop: 8 },
  footBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, height: 34, borderRadius: 999, backgroundColor: 'rgba(255,178,44,0.1)' },
  seg: { flexDirection: 'row', padding: 3, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.06)' },
  segBtn: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
  segOn: { backgroundColor: C.flame },
  segTxt: { fontFamily: F.semibold, fontSize: 12, color: C.muted },
  why: { fontStyle: 'italic', marginTop: 10, lineHeight: 19 },
  nextBox: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12, padding: 10, borderRadius: 14, backgroundColor: 'rgba(255,178,44,0.08)' },
  actMain: { backgroundColor: C.flame, borderColor: C.flame },
  inputRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  whyInput: { fontFamily: F.regular, fontSize: 15, minHeight: 48 },
  shape: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', marginTop: 10, paddingHorizontal: 12, height: 34, borderRadius: 999, backgroundColor: 'rgba(255,178,44,0.1)' },
  idea: { marginTop: 12, padding: 14, borderRadius: 16, backgroundColor: 'rgba(255,178,44,0.07)', borderWidth: 1, borderColor: 'rgba(255,178,44,0.3)' },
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
