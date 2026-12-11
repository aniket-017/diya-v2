import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Alert, Platform, Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { addDays, dayKey, entryPhotos, parseDay, type DayKey } from '@diya/core';

import { DiaryPage } from '@/components/diary-page';
import { Backdrop, Button, Card, T } from '@/components/ui';
import { useToday } from '@/lib/derived';
import { haptic } from '@/lib/device';
import { diaryBounds, printableDays, printDiary, printDirect } from '@/lib/print';
import { useStore } from '@/lib/store';
import { C, F, MAX_W } from '@/theme';

type Mode = 'page' | 'week' | 'month30' | 'thisMonth' | 'all' | 'custom';

/** Print or save the diary: one page, a range, or everything, as a beautiful PDF made on the phone. */
export default function PrintScreen() {
  const insets = useSafeAreaInsets();
  const { day } = useLocalSearchParams<{ day?: string }>();
  const t = useToday();
  const entries = useStore((s) => s.entries);
  const { first, last } = useMemo(() => diaryBounds(), [entries]);
  const [mode, setMode] = useState<Mode>(day ? 'page' : 'month30');
  const [from, setFrom] = useState<DayKey>(first ?? t.today);
  const [to, setTo] = useState<DayKey>(t.today);
  const [photos, setPhotos] = useState(true);
  const [plans, setPlans] = useState(true);
  const [busy, setBusy] = useState<null | 'pdf' | 'print'>(null);

  const range = useMemo((): { from: DayKey; to: DayKey } => {
    const today = t.today;
    switch (mode) {
      case 'page':
        return { from: day as DayKey, to: day as DayKey };
      case 'week':
        return { from: addDays(today, -6), to: today };
      case 'month30':
        return { from: addDays(today, -29), to: today };
      case 'thisMonth': {
        const d = parseDay(today);
        return { from: dayKey(new Date(d.getFullYear(), d.getMonth(), 1)), to: today };
      }
      case 'all':
        return { from: first ?? today, to: last ?? today };
      default:
        return from <= to ? { from, to } : { from: to, to: from };
    }
  }, [mode, day, from, to, first, last, t.today]);

  const days = useMemo(() => printableDays(range.from, range.to), [range, entries]);
  const preview = useMemo(() => {
    const d = days[0];
    if (!d) return null;
    const es = entries.filter((e) => e.day === d).sort((a, b) => a.createdAt - b.createdAt);
    return { day: d, mood: es[0].mood, text: es.map((e) => e.text).join('\n\n'), photos: photos ? es.flatMap(entryPhotos) : [] };
  }, [days, entries, photos]);

  const run = async (kind: 'pdf' | 'print') => {
    haptic.tap();
    setBusy(kind);
    const opts = { ...range, photos, plans };
    const r = kind === 'pdf' ? await printDiary(opts) : await printDirect(opts);
    setBusy(null);
    if (r === 'failed') {
      const msg = 'Couldn’t create the PDF. Please try again.';
      Platform.OS === 'web' ? window.alert(msg) : Alert.alert('Something went wrong', msg);
    } else haptic.success();
  };

  const modes: { key: Mode; label: string }[] = [
    ...(day ? [{ key: 'page' as Mode, label: 'This page' }] : []),
    { key: 'week', label: 'Last 7 days' },
    { key: 'month30', label: 'Last 30 days' },
    { key: 'thisMonth', label: 'This month' },
    { key: 'all', label: 'Whole diary' },
    { key: 'custom', label: 'Pick dates' },
  ];
  const fmt = (d: DayKey) => parseDay(d).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

  return (
    <View style={styles.root}>
      <Backdrop />
      <KeyboardAwareScrollView bottomOffset={24} contentContainerStyle={[styles.body, { paddingTop: insets.top + 10, paddingBottom: insets.bottom + 30 }]}>
        <Pressable onPress={() => router.back()} hitSlop={12} accessibilityLabel="Close">
          <Ionicons name="close" size={26} color={C.muted} />
        </Pressable>
        <T v="display" style={{ marginTop: 12 }}>
          Print your diary
        </T>
        <T v="body" style={{ color: C.muted, marginTop: 6 }}>
          A real keepsake: every night on its own page, with your photos. Made on your phone, never uploaded.
        </T>

        <View style={styles.chips}>
          {modes.map((m) => (
            <Pressable key={m.key} onPress={() => setMode(m.key)} style={[styles.chip, mode === m.key && styles.chipOn]}>
              <T style={[styles.chipTxt, mode === m.key && styles.chipTxtOn]}>{m.label}</T>
            </Pressable>
          ))}
        </View>

        {mode === 'custom' ? (
          <Card style={{ marginTop: 14, gap: 12 }}>
            <DateStepper label="From" value={from} onChange={setFrom} />
            <DateStepper label="To" value={to} onChange={setTo} max={t.today} />
          </Card>
        ) : null}

        <Card style={{ marginTop: 14, paddingVertical: 6 }}>
          <View style={styles.toggle}>
            <Ionicons name="image-outline" size={19} color={C.flame} />
            <T style={styles.toggleTxt}>Include photos</T>
            <Switch value={photos} onValueChange={setPhotos} trackColor={{ true: C.flame, false: 'rgba(255,255,255,0.15)' }} thumbColor="#fff" />
          </View>
          <View style={styles.toggle}>
            <Ionicons name="list-outline" size={19} color={C.flame} />
            <T style={styles.toggleTxt}>Include each day’s plan</T>
            <Switch value={plans} onValueChange={setPlans} trackColor={{ true: C.flame, false: 'rgba(255,255,255,0.15)' }} thumbColor="#fff" />
          </View>
        </Card>

        <T v="label" style={{ marginTop: 22, marginBottom: 10 }}>
          {days.length ? `${days.length} ${days.length === 1 ? 'page' : 'pages'} + cover · ${fmt(range.from)} – ${fmt(range.to)}` : 'Preview'}
        </T>
        {preview ? (
          <View pointerEvents="none">
            <DiaryPage day={preview.day} mood={preview.mood} text={preview.text} photos={preview.photos} minLines={4} />
          </View>
        ) : (
          <Card style={{ alignItems: 'center', paddingVertical: 28 }}>
            <T v="caption">No diary pages in these dates yet.</T>
          </Card>
        )}

        <View style={{ gap: 12, marginTop: 22 }}>
          <Button
            title={Platform.OS === 'web' ? 'Print or save as PDF' : 'Save or share PDF'}
            icon={<Ionicons name="document-text" size={19} color="#2A1606" />}
            loading={busy === 'pdf'}
            disabled={!days.length || !!busy}
            onPress={() => run('pdf')}
          />
          {Platform.OS !== 'web' ? (
            <Button kind="ghost" title="Print" icon={<Ionicons name="print-outline" size={19} color={C.text} />} loading={busy === 'print'} disabled={!days.length || !!busy} onPress={() => run('print')} />
          ) : null}
        </View>
      </KeyboardAwareScrollView>
    </View>
  );
}

function DateStepper({ label, value, onChange, max }: { label: string; value: DayKey; onChange: (d: DayKey) => void; max?: DayKey }) {
  const step = (n: number) => {
    const d = addDays(value, n);
    onChange(max && d > max ? max : d);
  };
  const month = (n: number) => {
    const d = parseDay(value);
    const k = dayKey(new Date(d.getFullYear(), d.getMonth() + n, Math.min(d.getDate(), 28)));
    onChange(max && k > max ? max : k);
  };
  return (
    <View style={styles.stepper}>
      <T v="caption" style={{ width: 44 }}>
        {label}
      </T>
      <Pressable onPress={() => month(-1)} hitSlop={6} style={styles.stepBtn} accessibilityLabel={`${label}: previous month`}>
        <Ionicons name="play-back" size={14} color={C.muted} />
      </Pressable>
      <Pressable onPress={() => step(-1)} hitSlop={6} style={styles.stepBtn} accessibilityLabel={`${label}: previous day`}>
        <Ionicons name="chevron-back" size={17} color={C.text} />
      </Pressable>
      <T style={styles.stepVal}>{parseDay(value).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}</T>
      <Pressable onPress={() => step(1)} hitSlop={6} style={styles.stepBtn} accessibilityLabel={`${label}: next day`}>
        <Ionicons name="chevron-forward" size={17} color={C.text} />
      </Pressable>
      <Pressable onPress={() => month(1)} hitSlop={6} style={styles.stepBtn} accessibilityLabel={`${label}: next month`}>
        <Ionicons name="play-forward" size={14} color={C.muted} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.night },
  body: { paddingHorizontal: 20, width: '100%', maxWidth: MAX_W, alignSelf: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 20 },
  chip: { paddingHorizontal: 14, paddingVertical: 9, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.06)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)' },
  chipOn: { backgroundColor: C.flame, borderColor: C.flame },
  chipTxt: { fontFamily: F.semibold, fontSize: 13.5, color: C.muted },
  chipTxtOn: { color: '#2A1606' },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  toggleTxt: { flex: 1, fontFamily: F.medium, fontSize: 15, color: C.text },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  stepBtn: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.06)' },
  stepVal: { flex: 1, textAlign: 'center', fontFamily: F.semibold, fontSize: 14.5, color: C.text },
});
