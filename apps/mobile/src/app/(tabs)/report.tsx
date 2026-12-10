import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator } from 'react-native';
import { Pressable, StyleSheet, View } from 'react-native';
import { addDays, parseDay, weekReport, type Mood } from '@diya/core';

import { GoalStrip } from '@/components/goal-strip';
import { Card, Screen, T } from '@/components/ui';
import { aiOnline, weekInsight } from '@/lib/ai';
import { img, moodImg } from '@/lib/assets';
import { useToday } from '@/lib/derived';
import { useStore } from '@/lib/store';
import { C, F, moodMeta } from '@/theme';

/** The weekly "CEO report": plan vs. reality, kindly told. */
export default function Report() {
  const tasks = useStore((s) => s.tasks);
  const entries = useStore((s) => s.entries);
  const ritualDays = useStore((s) => s.ritualDays);
  const t = useToday();
  const [offset, setOffset] = useState(0);
  const r = useMemo(() => weekReport(tasks, entries, ritualDays, addDays(t.today, offset * 7)), [tasks, entries, ritualDays, t.today, offset]);

  const pct = Math.round(r.rate * 100);
  const fmt = (d: string, o: Intl.DateTimeFormatOptions) => parseDay(d).toLocaleDateString(undefined, o);
  const avgMood = r.avgMood ? (Math.round(r.avgMood) as Mood) : null;
  const verdict =
    r.planned === 0
      ? 'No plans this week yet. Tonight’s ritual starts the streak.'
      : pct >= 80
        ? 'CEO-level week. You did what you said you’d do.'
        : pct >= 50
          ? 'Solid week. More than half of your plans became real.'
          : 'A slow week, and that’s honest data. Plan smaller tomorrow.';
  const maxPlanned = Math.max(3, ...r.days.map((d) => d.planned));
  const [insight, setInsight] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const askInsight = async () => {
    setBusy(true);
    const lines = entries.filter((e) => e.day >= r.start && e.day <= r.end).map((e) => e.text);
    const res = await weekInsight(r, lines);
    setBusy(false);
    if (res) setInsight({ ...insight, [r.week]: res });
  };

  return (
    <Screen>
      <T v="display">Your week</T>
      <View style={styles.weekNav}>
        <Pressable onPress={() => setOffset(offset - 1)} style={styles.nav} hitSlop={8}>
          <Ionicons name="chevron-back" size={18} color={C.text} />
        </Pressable>
        <T v="h2" style={{ fontSize: 15 }}>
          {offset === 0 ? 'This week' : offset === -1 ? 'Last week' : `${fmt(r.start, { day: 'numeric', month: 'short' })} – ${fmt(r.end, { day: 'numeric', month: 'short' })}`}
        </T>
        <Pressable onPress={() => offset < 0 && setOffset(offset + 1)} style={[styles.nav, offset === 0 && { opacity: 0.3 }]} hitSlop={8}>
          <Ionicons name="chevron-forward" size={18} color={C.text} />
        </Pressable>
      </View>

      {/* Headline */}
      <Card style={styles.headline}>
        <View style={{ flex: 1 }}>
          <T v="label">Plans completed</T>
          <T style={styles.pct}>{pct}%</T>
          <T v="caption">
            {r.done} of {r.planned} priorities done · {r.onTime} on time
          </T>
        </View>
        <Image source={pct >= 80 ? img.blazing : pct >= 50 ? img.lit : r.planned ? img.dim : img.unlit} style={{ width: 96, height: 96 }} contentFit="contain" />
      </Card>
      <T v="serif" style={styles.verdict}>
        {verdict}
      </T>

      {/* AI coach */}
      {insight[r.week] ? (
        <Card style={styles.ai}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 }}>
            <Ionicons name="sparkles" size={16} color={C.flame} />
            <T v="label" style={{ color: C.flame }}>
              Your CEO coach
            </T>
          </View>
          <T v="body" style={{ lineHeight: 23 }}>
            {insight[r.week]}
          </T>
        </Card>
      ) : r.planned > 0 ? (
        <Pressable onPress={aiOnline() ? askInsight : () => router.push('/me')} style={styles.ai}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            {busy ? <ActivityIndicator color={C.flame} /> : <Ionicons name="sparkles" size={18} color={C.flame} />}
            <View style={{ flex: 1 }}>
              <T v="h2" style={{ fontSize: 15 }}>
                {busy ? 'Reading your week…' : 'Get my CEO coach insight'}
              </T>
              <T v="caption" style={{ marginTop: 2 }}>
                {aiOnline() ? 'AI reads this week’s numbers and lines' : 'Turn on AI assist in Me to use this'}
              </T>
            </View>
            <Ionicons name="chevron-forward" size={18} color={C.dim} />
          </View>
        </Pressable>
      ) : null}

      {/* Goals */}
      {offset === 0 ? (
        <View style={{ marginBottom: 16 }}>
          <GoalStrip today={t.today} title="Goals" />
        </View>
      ) : null}

      {/* Bars */}
      <Card>
        <T v="label" style={{ marginBottom: 14 }}>
          Day by day
        </T>
        <View style={styles.bars}>
          {r.days.map((d) => {
            const isToday = d.day === t.today;
            return (
              <View key={d.day} style={styles.barCol}>
                <View style={styles.barTrack}>
                  <View style={[styles.barPlanned, { height: `${(d.planned / maxPlanned) * 100}%` }]}>
                    <View style={[styles.barDone, { height: d.planned ? `${(d.done / d.planned) * 100}%` : 0 }]} />
                  </View>
                </View>
                <T style={[styles.barLbl, isToday && { color: C.text }]}>{fmt(d.day, { weekday: 'narrow' })}</T>
                {d.mood ? <Image source={moodImg[d.mood]} style={{ width: 22, height: 22 }} contentFit="contain" /> : <View style={{ height: 22 }} />}
              </View>
            );
          })}
        </View>
        <View style={styles.legend}>
          <View style={[styles.dot, { backgroundColor: C.flame }]} />
          <T v="caption" style={{ fontSize: 12 }}>
            done
          </T>
          <View style={[styles.dot, { backgroundColor: 'rgba(155,140,255,0.35)', marginLeft: 12 }]} />
          <T v="caption" style={{ fontSize: 12 }}>
            planned
          </T>
        </View>
      </Card>

      {/* Stats */}
      <View style={styles.grid}>
        <Card style={styles.stat}>
          <Ionicons name="flame" size={20} color={C.flame} />
          <T style={styles.statNum}>{r.rituals}/7</T>
          <T v="caption">nights lit</T>
        </Card>
        <Card style={styles.stat}>
          {avgMood ? <Image source={moodImg[avgMood]} style={{ width: 24, height: 24 }} contentFit="contain" /> : <Ionicons name="happy-outline" size={20} color={C.dim} />}
          <T style={styles.statNum}>{avgMood ? moodMeta[avgMood].label : '–'}</T>
          <T v="caption">average mood</T>
        </Card>
        <Card style={styles.stat}>
          <Ionicons name="trophy" size={20} color={C.success} />
          <T style={styles.statNum}>{r.bestDay ? fmt(r.bestDay.day, { weekday: 'short' }) : '–'}</T>
          <T v="caption">best day{r.bestDay ? ` (${r.bestDay.done}/${r.bestDay.planned})` : ''}</T>
        </Card>
        <Card style={styles.stat}>
          <Ionicons name="time" size={20} color="#9B8CFF" />
          <T style={styles.statNum}>{r.done ? Math.round((r.onTime / r.done) * 100) : 0}%</T>
          <T v="caption">finished on time</T>
        </Card>
      </View>

      {r.slipping.length ? (
        <Card style={{ marginTop: 12 }}>
          <T v="label" style={{ marginBottom: 8 }}>
            Keeps slipping
          </T>
          {r.slipping.map((s) => (
            <View key={s} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 }}>
              <Ionicons name="alert-circle-outline" size={16} color="#FF9C8A" />
              <T style={{ fontFamily: F.medium, color: C.text, fontSize: 14.5, textTransform: 'capitalize' }}>{s}</T>
            </View>
          ))}
          <T v="caption" style={{ marginTop: 6 }}>
            Try giving it an earlier time slot, or make it smaller.
          </T>
        </Card>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  ai: { marginBottom: 12, padding: 16, borderRadius: 24, borderWidth: 1, borderColor: 'rgba(255,178,44,0.3)', backgroundColor: 'rgba(255,178,44,0.06)' },
  weekNav: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 14, marginBottom: 14 },
  nav: { width: 34, height: 34, borderRadius: 17, backgroundColor: 'rgba(255,255,255,0.06)', alignItems: 'center', justifyContent: 'center' },
  headline: { flexDirection: 'row', alignItems: 'center' },
  pct: { fontFamily: F.display, fontSize: 52, lineHeight: 60, color: C.flame },
  verdict: { marginVertical: 16, fontSize: 17, lineHeight: 25, color: C.text },
  bars: { flexDirection: 'row', justifyContent: 'space-between', height: 150 },
  barCol: { flex: 1, alignItems: 'center', gap: 6 },
  barTrack: { flex: 1, width: 18, justifyContent: 'flex-end' },
  barPlanned: { width: '100%', backgroundColor: 'rgba(155,140,255,0.25)', borderRadius: 6, justifyContent: 'flex-end', overflow: 'hidden' },
  barDone: { width: '100%', backgroundColor: C.flame, borderRadius: 6 },
  barLbl: { fontFamily: F.medium, fontSize: 11.5, color: C.dim },
  legend: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 12 },
  dot: { width: 10, height: 10, borderRadius: 3 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 12 },
  stat: { flexBasis: '47%', flexGrow: 1, gap: 4, padding: 16 },
  statNum: { fontFamily: F.display, fontSize: 24, color: C.text, marginTop: 4 },
});
