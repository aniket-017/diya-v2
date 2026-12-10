import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { Image } from 'expo-image';
import { useMemo, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { FadeInRight } from 'react-native-reanimated';
import { activeGoals, addDays, MAX_TASKS, MAX_TOP, minuteLabel, type EntryTag, type Mood, type ParsedTask } from '@diya/core';

import { MoodPicker } from '@/components/mood-picker';
import { Diya } from '@/components/diya';
import { HoldToLight } from '@/components/hold-to-light';
import { SpeakPlan } from '@/components/speak-plan';
import { Suggestions } from '@/components/suggestions';
import { VoiceButton } from '@/components/voice-button';
import { aiOnline, tidyReflection } from '@/lib/ai';
import { PlanRow } from '@/components/plan-row';
import { Backdrop, Button, T } from '@/components/ui';
import { ActivityIndicator } from 'react-native';
import { useToday } from '@/lib/derived';
import { img, moodImg } from '@/lib/assets';
import { haptic, scheduleTaskAlerts } from '@/lib/device';
import { deletePhoto, pickPhoto } from '@/lib/photos';
import { promptOfDay } from '@/lib/prompts';
import { useStore, type PlanInput } from '@/lib/store';
import { C, F, MAX_W } from '@/theme';

const TAGS: { key: EntryTag; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { key: 'gratitude', label: 'Grateful', icon: 'heart-outline' },
  { key: 'learning', label: 'Learned', icon: 'school-outline' },
  { key: 'idea', label: 'Idea', icon: 'bulb-outline' },
];
const STEPS = ['Reflect', 'Review', 'Plan'];
const DEFAULT_TIMES = [9 * 60, 13 * 60, 18 * 60];

/** The nightly 60-second ritual: Reflect → Review today → Plan tomorrow (top 3 first, more if needed). */
export default function Ritual() {
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ app?: string }>();
  const t = useToday();
  const toggleTask = useStore((s) => s.toggleTask);
  const completeRitual = useStore((s) => s.completeRitual);
  const taskAlerts = useStore((s) => s.taskAlerts);
  const goals = activeGoals(useStore((s) => s.goals));
  // Lau's question from last night becomes tonight's prompt
  const lastQuestion = useStore((s) => s.replies[addDays(t.today, -1)]?.question);

  const [step, setStep] = useState(0);
  const [mood, setMood] = useState<Mood | null>(null);
  const [text, setText] = useState('');
  const [tags, setTags] = useState<EntryTag[]>([]);
  const [carry, setCarry] = useState<string[]>([]);
  const [plan, setPlan] = useState<PlanInput[]>(() =>
    t.tomorrowPlan.length
      ? t.tomorrowPlan.map((x) => ({ title: x.title, startMinute: x.startMinute, durationMin: x.durationMin, goalId: x.goalId }))
      : [{ title: '', startMinute: DEFAULT_TIMES[0], durationMin: 60 }],
  );
  const [openRow, setOpenRow] = useState<number | null>(null);
  const [partial, setPartial] = useState('');
  const [tidying, setTidying] = useState(false);
  const [photo, setPhoto] = useState<string | undefined>();

  const addPhoto = () => {
    const go = async (src: 'camera' | 'library') => {
      const uri = await pickPhoto(src);
      if (uri) {
        haptic.success();
        if (photo) deletePhoto(photo);
        setPhoto(uri);
      }
    };
    if (Platform.OS === 'web') return go('library');
    Alert.alert('Photo of today', 'It stays on your phone, with tonight’s line.', [
      { text: 'Take a photo', onPress: () => go('camera') },
      { text: 'Choose from gallery', onPress: () => go('library') },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  const appendSpoken = (said: string) => setText((prev) => (prev ? `${prev.trimEnd()} ${said}` : said));

  const tidy = async () => {
    setTidying(true);
    const r = await tidyReflection(text);
    setTidying(false);
    if (r) {
      haptic.success();
      setText(r.text);
      if (!mood && r.mood) setMood(r.mood);
    }
  };

  const addParsed = (tasks: ParsedTask[]) => {
    const keep = plan.filter((p) => p.title.trim());
    const merged = [...keep, ...tasks.filter((x) => !keep.some((k) => k.title.toLowerCase() === x.title.toLowerCase()))];
    setPlan(merged.slice(0, MAX_TASKS));
    setOpenRow(null);
  };

  const undone = t.plan.filter((x) => !x.done);
  const tomorrowLabel = new Date(Date.now() + 86400000).toLocaleDateString(undefined, { weekday: 'long' });

  const goPlan = () => {
    // pre-fill carried tasks (keep their times)
    const carried = t.plan
      .filter((x) => carry.includes(x.id))
      .map((x) => ({ title: x.title, startMinute: x.startMinute, durationMin: x.durationMin, carriedFrom: t.today, goalId: x.goalId }));
    if (carried.length) {
      const rest = plan.filter((p) => p.title.trim() && !carried.some((c) => c.title === p.title));
      setPlan([...carried, ...rest].slice(0, MAX_TASKS));
    }
    setStep(2);
  };

  const canNext = step === 0 ? !!mood && text.trim().length > 0 : step === 1 ? true : plan.some((p) => p.title.trim());

  const finish = async () => {
    haptic.success();
    const filled = plan.filter((p) => p.title.trim());
    completeRitual({ text, mood: mood!, tags, plan: filled, photo });
    if (taskAlerts) scheduleTaskAlerts(filled.map((p) => ({ title: p.title, day: addDays(t.today, 1), startMinute: p.startMinute }))).catch(() => {});
    router.replace({ pathname: '/lit', params: params.app ? { app: params.app } : {} });
  };

  const next = () => {
    haptic.tap();
    if (step === 0) setStep(1);
    else if (step === 1) goPlan();
    else finish();
  };

  const sortedPreview = useMemo(() => [...plan].filter((p) => p.title.trim()).sort((a, b) => a.startMinute - b.startMinute), [plan]);

  return (
    <View style={styles.root}>
      <Backdrop />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <View style={[styles.top, { paddingTop: insets.top + 10 }]}>
          <Pressable onPress={() => (step ? setStep(step - 1) : router.back())} hitSlop={12} accessibilityLabel={step ? 'Back' : 'Close'}>
            <Ionicons name={step ? 'chevron-back' : 'close'} size={26} color={C.muted} />
          </Pressable>
          <View style={styles.progress}>
            {STEPS.map((s, i) => (
              <View key={s} style={{ flex: 1, gap: 6 }}>
                <View style={[styles.bar, i <= step && styles.barOn]} />
                <T style={[styles.stepLbl, i === step && { color: C.text }]}>{s}</T>
              </View>
            ))}
          </View>
          <View style={{ width: 26 }} />
        </View>

        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          {step === 0 ? (
            <Animated.View entering={FadeInRight.duration(250)} key="s0">
              <View style={{ alignItems: 'center', marginBottom: 4 }}>
                <Diya source={mood ? moodImg[mood] : img.unlit} lit={!!mood} size={mood ? 120 : 104} />
              </View>
              <T v="title" style={{ textAlign: 'center' }}>
                How was today?
              </T>
              <View style={{ marginTop: 16 }}>
                <MoodPicker value={mood} onChange={setMood} />
              </View>
              <View style={styles.box}>
                <TextInput
                  value={partial ? `${text}${text ? ' ' : ''}${partial}` : text}
                  onChangeText={setText}
                  placeholder={lastQuestion ?? promptOfDay()}
                  placeholderTextColor={C.dim}
                  multiline
                  maxLength={600}
                  style={styles.input}
                />
                <View style={styles.boxFoot}>
                  <T v="caption" style={{ fontSize: 12, flex: 1 }}>
                    {lastQuestion ? 'Lau asked you this last night 🪔' : 'One honest line is enough. Or tap the mic and just talk.'}
                  </T>
                  {aiOnline() && text.trim().length > 40 ? (
                    <Pressable onPress={tidy} disabled={tidying} style={styles.tidy} accessibilityLabel="Tidy with AI">
                      {tidying ? <ActivityIndicator size="small" color={C.flame} /> : <Ionicons name="sparkles" size={14} color={C.flame} />}
                      <T style={styles.tidyTxt}>Tidy</T>
                    </Pressable>
                  ) : null}
                  <VoiceButton onText={appendSpoken} onPartial={setPartial} size={42} />
                </View>
              </View>
              <View style={styles.tags}>
                {TAGS.map((tg) => {
                  const on = tags.includes(tg.key);
                  return (
                    <Pressable
                      key={tg.key}
                      onPress={() => setTags(on ? tags.filter((x) => x !== tg.key) : [...tags, tg.key])}
                      style={[styles.tag, on && styles.tagOn]}
                    >
                      <Ionicons name={tg.icon} size={14} color={on ? C.flame : C.muted} />
                      <T style={[styles.tagTxt, on && { color: C.flame }]}>{tg.label}</T>
                    </Pressable>
                  );
                })}
              </View>
              {photo ? (
                <View style={styles.photoWrap}>
                  <Image source={{ uri: photo }} style={styles.photo} contentFit="cover" />
                  <View style={{ flex: 1, gap: 8 }}>
                    <T v="caption">Today’s moment 📷{'\n'}Saved only on this phone.</T>
                    <View style={{ flexDirection: 'row', gap: 14 }}>
                      <Pressable onPress={addPhoto} hitSlop={8}>
                        <T style={styles.photoAct}>Change</T>
                      </Pressable>
                      <Pressable
                        onPress={() => {
                          deletePhoto(photo);
                          setPhoto(undefined);
                        }}
                        hitSlop={8}
                      >
                        <T style={[styles.photoAct, { color: C.muted }]}>Remove</T>
                      </Pressable>
                    </View>
                  </View>
                </View>
              ) : (
                <Pressable onPress={addPhoto} style={styles.addPhoto} accessibilityLabel="Add a photo of today">
                  <Ionicons name="camera-outline" size={17} color={C.flame} />
                  <T style={{ fontFamily: F.semibold, fontSize: 13.5, color: C.flame }}>Add a photo of today</T>
                  <T v="caption" style={{ fontSize: 12 }}>optional</T>
                </Pressable>
              )}
            </Animated.View>
          ) : step === 1 ? (
            <Animated.View entering={FadeInRight.duration(250)} key="s1">
              <T v="title">Review today’s plan</T>
              <T v="caption" style={{ marginTop: 6 }}>
                Tick what got done. Anything unfinished can move to tomorrow.
              </T>
              {t.plan.length === 0 ? (
                <View style={styles.empty}>
                  <T v="body" style={{ color: C.muted, textAlign: 'center' }}>
                    No plan today, and that’s okay.{'\n'}Tomorrow starts with one.
                  </T>
                </View>
              ) : (
                <View style={{ gap: 10, marginTop: 18 }}>
                  {t.plan.map((x) => {
                    const carried = carry.includes(x.id);
                    return (
                      <View key={x.id} style={[styles.review, x.done && styles.reviewDone]}>
                        <Pressable onPress={() => toggleTask(x.id)} style={styles.reviewMain} accessibilityRole="checkbox" accessibilityState={{ checked: x.done }}>
                          <View style={[styles.check, x.done && styles.checkOn]}>
                            {x.done ? <Ionicons name="checkmark" size={15} color="#1B1230" /> : null}
                          </View>
                          <View style={{ flex: 1 }}>
                            <T style={[styles.reviewTitle, x.done && styles.strike]}>{x.title}</T>
                            <T v="caption" style={{ fontSize: 12 }}>
                              {minuteLabel(x.startMinute)} – {minuteLabel(x.startMinute + x.durationMin)}
                            </T>
                          </View>
                        </Pressable>
                        {!x.done ? (
                          <Pressable
                            onPress={() => setCarry(carried ? carry.filter((c) => c !== x.id) : [...carry, x.id])}
                            style={[styles.carry, carried && styles.carryOn]}
                          >
                            <Ionicons name="arrow-redo" size={13} color={carried ? '#2A1606' : C.muted} />
                            <T style={[styles.carryTxt, carried && { color: '#2A1606' }]}>Tomorrow</T>
                          </Pressable>
                        ) : null}
                      </View>
                    );
                  })}
                  <T v="caption" style={{ textAlign: 'center', marginTop: 6 }}>
                    {t.plan.length - undone.length} of {t.plan.length} done today
                  </T>
                </View>
              )}
            </Animated.View>
          ) : (
            <Animated.View entering={FadeInRight.duration(250)} key="s2">
              <T v="title">Plan {tomorrowLabel}</T>
              <T v="caption" style={{ marginTop: 6 }}>
                Start with your top {MAX_TOP}, each with a time. Add more if you need. CEOs decide the night before.
              </T>
              <View style={{ marginTop: 18, gap: 12 }}>
                <Suggestions
                  today={t.today}
                  planned={plan}
                  goals={goals}
                  entry={text}
                  mood={mood}
                  onAdd={(items) => {
                    const keep = plan.filter((p) => p.title.trim());
                    setPlan([...keep, ...items].slice(0, MAX_TASKS));
                    setOpenRow(null);
                  }}
                />
                <SpeakPlan onTasks={addParsed} />
              </View>
              <View style={{ gap: 10, marginTop: 14 }}>
                {plan.map((p, i) => (
                  <PlanRow
                    key={i}
                    goals={goals}
                    index={i}
                    value={p}
                    open={openRow === i}
                    onOpen={() => setOpenRow(openRow === i ? null : i)}
                    onChange={(v) => setPlan(plan.map((x, k) => (k === i ? v : x)))}
                    onRemove={plan.length > 1 ? () => setPlan(plan.filter((_, k) => k !== i)) : undefined}
                  />
                ))}
                {plan.length < MAX_TASKS ? (
                  <Pressable
                    onPress={() => {
                      setPlan([...plan, { title: '', startMinute: DEFAULT_TIMES[plan.length] ?? Math.min(22 * 60, (plan.at(-1)?.startMinute ?? 17 * 60) + 60), durationMin: 60 }]);
                      setOpenRow(null);
                    }}
                    style={styles.add}
                  >
                    <Ionicons name="add" size={18} color={C.flame} />
                    <T style={{ fontFamily: F.semibold, color: C.flame, fontSize: 14 }}>{plan.length < MAX_TOP ? `Add priority ${plan.length + 1}` : 'Add another task'}</T>
                  </Pressable>
                ) : null}
              </View>
              {sortedPreview.length > 1 ? (
                <T v="caption" style={{ marginTop: 14, textAlign: 'center' }}>
                  Your day starts at {minuteLabel(sortedPreview[0].startMinute)} with “{sortedPreview[0].title}”
                </T>
              ) : null}
            </Animated.View>
          )}
        </ScrollView>

        <View style={[styles.footer, { paddingBottom: insets.bottom + 16 }]}>
          {step === 2 ? (
            <HoldToLight disabled={!canNext} onLit={next} />
          ) : (
            <Button title="Continue" disabled={!canNext} onPress={next} />
          )}
          {step === 0 && !canNext ? (
            <T v="caption" style={{ textAlign: 'center', marginTop: 8 }}>
              Pick a mood and write one line
            </T>
          ) : null}
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.night },
  top: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 20, width: '100%', maxWidth: MAX_W, alignSelf: 'center' },
  progress: { flex: 1, flexDirection: 'row', gap: 8 },
  bar: { height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.1)' },
  barOn: { backgroundColor: C.flame },
  stepLbl: { fontFamily: F.medium, fontSize: 11, color: C.dim, textAlign: 'center' },
  body: { paddingHorizontal: 20, paddingTop: 22, paddingBottom: 30, width: '100%', maxWidth: MAX_W, alignSelf: 'center' },
  box: { marginTop: 18, borderRadius: 24, backgroundColor: 'rgba(255,255,255,0.05)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.09)', padding: 18 },
  input: { minHeight: 110, color: C.text, fontFamily: F.serif, fontSize: 19, lineHeight: 28, textAlignVertical: 'top', outlineStyle: 'none' as never },
  boxFoot: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 8 },
  tidy: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 12, height: 34, borderRadius: 999, borderWidth: 1, borderColor: 'rgba(255,178,44,0.45)' },
  tidyTxt: { fontFamily: F.semibold, fontSize: 13, color: C.flame },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 14 },
  tag: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)' },
  tagOn: { borderColor: 'rgba(255,178,44,0.55)', backgroundColor: 'rgba(255,178,44,0.1)' },
  tagTxt: { fontFamily: F.medium, fontSize: 13, color: C.muted },
  empty: { marginTop: 30, padding: 26, borderRadius: 24, borderWidth: 1, borderStyle: 'dashed', borderColor: 'rgba(255,255,255,0.15)' },
  review: { flexDirection: 'row', alignItems: 'center', borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.045)', borderWidth: 1, borderColor: C.line, padding: 12, gap: 8 },
  reviewDone: { backgroundColor: 'rgba(110,231,183,0.06)', borderColor: 'rgba(110,231,183,0.2)' },
  reviewMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 },
  reviewTitle: { fontFamily: F.semibold, fontSize: 15, color: C.text },
  strike: { textDecorationLine: 'line-through', color: C.muted },
  check: { width: 26, height: 26, borderRadius: 13, borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.35)', alignItems: 'center', justifyContent: 'center' },
  checkOn: { backgroundColor: C.success, borderColor: C.success },
  carry: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 7, borderRadius: 999, borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)' },
  carryOn: { backgroundColor: C.flame, borderColor: C.flame },
  carryTxt: { fontFamily: F.semibold, fontSize: 12, color: C.muted },
  add: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, padding: 14, borderRadius: 18, borderWidth: 1, borderStyle: 'dashed', borderColor: 'rgba(255,178,44,0.4)' },
  addPhoto: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 14, paddingHorizontal: 14, paddingVertical: 12, borderRadius: 16, borderWidth: 1, borderStyle: 'dashed', borderColor: 'rgba(255,178,44,0.4)' },
  photoWrap: { flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 14, padding: 10, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.05)' },
  photo: { width: 72, height: 90, borderRadius: 12 },
  photoAct: { fontFamily: F.semibold, fontSize: 13.5, color: C.flame },
  footer: { paddingHorizontal: 20, paddingTop: 10, width: '100%', maxWidth: MAX_W, alignSelf: 'center' },
});
