import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Alert, Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { KeyboardAvoidingView, KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import Animated, { FadeIn, FadeInDown, LinearTransition } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { addDays, CATEGORY_LABEL, minuteLabel, parseCapture, type ExpenseCategory } from '@diya/core';

import { ExpenseFields } from '@/components/expense-fields';
import { Backdrop, Button, T } from '@/components/ui';
import { VoiceButton } from '@/components/voice-button';
import { useToday } from '@/lib/derived';
import { cancelNoteReminder, haptic, scheduleNoteReminder, turnOnNotifications } from '@/lib/device';
import { useMoney } from '@/lib/money';
import { useStore } from '@/lib/store';
import { C, F, MAX_W } from '@/theme';

type Mode = 'note' | 'reminder' | 'expense';
const MODES: { key: Mode; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { key: 'note', label: 'Thought', icon: 'create-outline' },
  { key: 'reminder', label: 'Reminder', icon: 'alarm-outline' },
  { key: 'expense', label: 'Expense', icon: 'wallet-outline' },
];
const PLACEHOLDER: Record<Mode, string> = {
  note: 'A thought, an idea, how you feel right now…',
  reminder: 'Remind me to call the bank at 4',
  expense: 'Spent 250 on lunch',
};

/**
 * Jot anything during the day, in one place: a thought for today's page, a reminder with a time,
 * or an expense. Type or speak; Diya figures out which it is (you can switch).
 */
export default function Capture() {
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ mode?: Mode; voice?: string; id?: string }>();
  const t = useToday();
  const { fmt } = useMoney();
  const notes = useStore((s) => s.notes);
  const editing = params.id ? notes.find((n) => n.id === params.id) : undefined;
  const addNote = useStore((s) => s.addNote);
  const updateNote = useStore((s) => s.updateNote);
  const deleteNote = useStore((s) => s.deleteNote);
  const addExpense = useStore((s) => s.addExpense);

  const [text, setText] = useState(editing?.text ?? '');
  const [picked, setPicked] = useState<Mode | null>(editing ? editing.kind : (params.mode ?? null));
  // fields the user changed by hand stop following the text
  const [amount, setAmount] = useState('');
  const [amountTouched, setAmountTouched] = useState(false);
  const [category, setCategory] = useState<ExpenseCategory>('other');
  const [catTouched, setCatTouched] = useState(false);
  const [xDay, setXDay] = useState(t.today);
  const [rMinute, setRMinute] = useState<number | null>(editing?.remindMinute ?? null);
  const [rDay, setRDay] = useState(editing?.day ?? t.today);
  const [rTouched, setRTouched] = useState(!!editing);

  const parsed = useMemo(() => parseCapture(text, t.today, t.minute), [text, t.today, t.minute]);
  const mode: Mode = picked ?? (text.trim() ? parsed.kind : 'note');

  // follow the words until the user takes over a field
  const amountShown = amountTouched ? amount : parsed.kind === 'expense' ? String(parsed.amount) : amount;
  const categoryShown = catTouched ? category : parsed.kind === 'expense' ? parsed.category : category;
  const defaultMinute = Math.min(23 * 60, Math.ceil((t.minute + 60) / 15) * 15);
  const minuteShown = rTouched ? (rMinute ?? defaultMinute) : parsed.kind === 'reminder' ? parsed.minute : defaultMinute;
  const dayShown = rTouched ? rDay : parsed.kind === 'reminder' ? parsed.day : rDay;
  const titleFor = () => {
    if (mode === 'reminder' && parsed.kind === 'reminder' && !editing) return parsed.text;
    if (mode === 'expense' && parsed.kind === 'expense') return parsed.note;
    return text.trim();
  };
  const amt = parseFloat(amountShown) || 0;

  // Saved a reminder while notifications are off: say so at the moment it matters, with a one-tap fix.
  const warnIfOff = (r: 'ok' | 'off' | 'skip') => {
    if (r !== 'off') return;
    Alert.alert('Turn on reminders?', `Notifications are off for Diya, so it can’t remind you at ${minuteLabel(minuteShown)}. Your reminder is saved on today’s page either way.`, [
      { text: 'Not now', style: 'cancel' },
      { text: 'Turn on', onPress: () => turnOnNotifications().catch(() => {}) },
    ]);
  };
  const canSave = mode === 'expense' ? amt > 0 : titleFor().length > 0;
  const save = () => {
    if (!canSave) return;
    haptic.success();
    if (mode === 'expense') {
      addExpense({ amount: amt, category: categoryShown, note: titleFor() || CATEGORY_LABEL[categoryShown], day: amountTouched || parsed.kind !== 'expense' ? xDay : xDay === t.today ? parsed.day : xDay });
    } else if (editing) {
      updateNote(editing.id, { text: titleFor(), kind: mode, day: mode === 'reminder' ? dayShown : editing.day, remindMinute: mode === 'reminder' ? minuteShown : undefined });
      if (mode === 'reminder') scheduleNoteReminder({ id: editing.id, text: titleFor(), day: dayShown, remindMinute: minuteShown }).then(warnIfOff).catch(() => {});
      else cancelNoteReminder(editing.id).catch(() => {});
    } else {
      const n = addNote({ text: titleFor(), day: mode === 'reminder' ? dayShown : t.today, kind: mode, remindMinute: mode === 'reminder' ? minuteShown : undefined });
      if (mode === 'reminder') scheduleNoteReminder(n).then(warnIfOff).catch(() => {});
    }
    router.back();
  };
  const remove = () => {
    if (!editing) return;
    const go = () => {
      cancelNoteReminder(editing.id).catch(() => {});
      deleteNote(editing.id);
      router.back();
    };
    if (Platform.OS === 'web') return go();
    Alert.alert('Delete this?', 'It’s removed from your page.', [
      { text: 'Keep', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: go },
    ]);
  };
  const stepTime = (d: number) => {
    haptic.tap();
    setRTouched(true);
    setRDay(dayShown);
    setRMinute(Math.max(0, Math.min(23 * 60 + 45, minuteShown + d)));
  };

  return (
    <View style={styles.root}>
      <Backdrop />
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <KeyboardAwareScrollView contentContainerStyle={[styles.body, { paddingTop: insets.top + 10 }]} keyboardShouldPersistTaps="handled" bottomOffset={24}>
          <View style={styles.top}>
            <Pressable onPress={() => router.back()} hitSlop={12} accessibilityLabel="Close">
              <Ionicons name="close" size={26} color={C.muted} />
            </Pressable>
            {editing ? (
              <Pressable onPress={remove} hitSlop={10} accessibilityLabel="Delete">
                <Ionicons name="trash-outline" size={21} color={C.muted} />
              </Pressable>
            ) : null}
          </View>
          <T v="title" style={{ marginTop: 14 }}>
            {editing ? 'Edit' : 'Jot it down'}
          </T>
          <T v="caption" style={{ marginTop: 4 }}>
            Write or say it now, so nothing slips. It all lands on today’s page.
          </T>

          <View style={styles.modes}>
            {MODES.filter((m) => !editing || m.key !== 'expense').map((m) => {
              const on = mode === m.key;
              return (
                <Pressable
                  key={m.key}
                  onPress={() => {
                    haptic.tap();
                    setPicked(m.key);
                  }}
                  style={[styles.mode, on && styles.modeOn]}
                  accessibilityState={{ selected: on }}
                >
                  <Ionicons name={m.icon} size={16} color={on ? '#2A1606' : C.muted} />
                  <T style={[styles.modeTxt, on && { color: '#2A1606' }]}>{m.label}</T>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.inputCard}>
            <TextInput
              value={text}
              onChangeText={setText}
              placeholder={PLACEHOLDER[mode]}
              placeholderTextColor={C.dim}
              multiline
              autoFocus={!params.voice && mode !== 'expense'}
              style={styles.input}
              maxLength={500}
              textAlignVertical="top"
            />
            <View style={styles.inputFoot}>
              <T v="caption" style={{ fontSize: 12, flex: 1 }}>
                {!picked && text.trim() ? `Looks like ${mode === 'note' ? 'a thought' : mode === 'reminder' ? 'a reminder' : 'an expense'}` : ' '}
              </T>
              <VoiceButton size={44} autoStart={params.voice === '1'} onText={(said) => setText((v) => (v.trim() ? `${v.trim()} ${said}` : said))} />
            </View>
          </View>

          {/* what will be saved */}
          <Animated.View layout={LinearTransition} entering={FadeInDown.duration(220)} key={mode} style={styles.preview}>
            {mode === 'note' ? (
              <View style={styles.pvRow}>
                <Ionicons name="book-outline" size={18} color={C.flame} />
                <T style={styles.pvTxt}>
                  Goes on today’s diary page · {minuteLabel(t.minute)}
                </T>
              </View>
            ) : mode === 'reminder' ? (
              <View>
                <View style={styles.pvRow}>
                  <Ionicons name="notifications-outline" size={18} color={C.flame} />
                  <T style={styles.pvTxt} numberOfLines={2}>
                    {titleFor() || 'What should Diya remind you about?'}
                  </T>
                </View>
                <View style={styles.timeRow}>
                  <View style={styles.dayPick}>
                    {[
                      [t.today, 'Today'],
                      [addDays(t.today, 1), 'Tomorrow'],
                    ].map(([d, l]) => (
                      <Pressable
                        key={d}
                        onPress={() => {
                          setRTouched(true);
                          setRMinute(minuteShown);
                          setRDay(d);
                        }}
                        style={[styles.dayBtn, dayShown === d && styles.dayBtnOn]}
                      >
                        <T style={[styles.dayBtnTxt, dayShown === d && { color: '#2A1606' }]}>{l}</T>
                      </Pressable>
                    ))}
                  </View>
                  <View style={styles.stepper}>
                    <Pressable onPress={() => stepTime(-15)} hitSlop={8} style={styles.stepBtn} accessibilityLabel="15 minutes earlier">
                      <Ionicons name="remove" size={18} color={C.text} />
                    </Pressable>
                    <T style={styles.time}>{minuteLabel(minuteShown)}</T>
                    <Pressable onPress={() => stepTime(15)} hitSlop={8} style={styles.stepBtn} accessibilityLabel="15 minutes later">
                      <Ionicons name="add" size={18} color={C.text} />
                    </Pressable>
                  </View>
                </View>
              </View>
            ) : (
              <Animated.View entering={FadeIn.duration(200)}>
                <ExpenseFields
                  amount={amountShown}
                  onAmount={(v) => {
                    setAmountTouched(true);
                    setAmount(v);
                  }}
                  category={categoryShown}
                  onCategory={(c) => {
                    setCatTouched(true);
                    setCategory(c);
                  }}
                  day={amountTouched || parsed.kind !== 'expense' ? xDay : xDay === t.today ? parsed.day : xDay}
                  onDay={setXDay}
                  today={t.today}
                />
              </Animated.View>
            )}
          </Animated.View>

          <Button
            title={mode === 'expense' ? (amt > 0 ? `Add ${fmt(amt)}` : 'Add expense') : mode === 'reminder' ? `Remind me at ${minuteLabel(minuteShown)}` : editing ? 'Save' : 'Save to today’s page'}
            icon={<Ionicons name={mode === 'expense' ? 'wallet' : mode === 'reminder' ? 'alarm' : 'checkmark'} size={18} color="#2A1606" />}
            disabled={!canSave}
            onPress={save}
            style={{ marginTop: 18 }}
          />
          {mode === 'expense' ? (
            <Pressable onPress={() => router.replace('/money')} style={styles.link} hitSlop={6}>
              <T style={styles.linkTxt}>See this month’s spending</T>
              <Ionicons name="arrow-forward" size={14} color={C.flame} />
            </Pressable>
          ) : null}
        </KeyboardAwareScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.night },
  body: { paddingHorizontal: 20, paddingBottom: 40, width: '100%', maxWidth: MAX_W, alignSelf: 'center' },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  modes: { flexDirection: 'row', gap: 8, marginTop: 18 },
  mode: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, height: 42, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.06)' },
  modeOn: { backgroundColor: C.flame },
  modeTxt: { fontFamily: F.semibold, fontSize: 13.5, color: C.muted },
  inputCard: { marginTop: 14, padding: 14, paddingBottom: 10, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.05)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)' },
  input: { minHeight: 96, fontFamily: F.regular, fontSize: 18, lineHeight: 26, color: C.text, outlineStyle: 'none' as never },
  inputFoot: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  preview: { marginTop: 14, padding: 16, borderRadius: 20, backgroundColor: 'rgba(255,178,44,0.06)', borderWidth: 1, borderColor: 'rgba(255,178,44,0.2)' },
  pvRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  pvTxt: { flex: 1, fontFamily: F.medium, fontSize: 14.5, color: C.text },
  timeRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 14, gap: 10 },
  dayPick: { flexDirection: 'row', padding: 3, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.06)' },
  dayBtn: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999 },
  dayBtnOn: { backgroundColor: C.flame },
  dayBtnTxt: { fontFamily: F.semibold, fontSize: 12.5, color: C.muted },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  stepBtn: { width: 32, height: 32, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.08)', alignItems: 'center', justifyContent: 'center' },
  time: { fontFamily: F.bold, fontSize: 17, color: C.text, minWidth: 82, textAlign: 'center' },
  link: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'center', marginTop: 14, padding: 4 },
  linkTxt: { fontFamily: F.semibold, fontSize: 13.5, color: C.flame },
});
