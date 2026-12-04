import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { byTime, dayKey, minuteLabel, monthGrid, parseDay, type DayKey } from '@diya/core';

import { Card, Screen, T } from '@/components/ui';
import { moodImg } from '@/lib/assets';
import { haptic } from '@/lib/device';
import { useToday } from '@/lib/derived';
import { useStore } from '@/lib/store';
import { C, F, moodMeta } from '@/theme';

const WEEK = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

export default function Calendar() {
  const entries = useStore((s) => s.entries);
  const tasks = useStore((s) => s.tasks);
  const t = useToday();
  const now = new Date();
  const [ym, setYm] = useState({ y: now.getFullYear(), m: now.getMonth() });
  const [sel, setSel] = useState<DayKey>(t.today);

  const byDay = useMemo(() => {
    const m = new Map<DayKey, typeof entries>();
    for (const e of entries) m.set(e.day, [...(m.get(e.day) ?? []), e]);
    return m;
  }, [entries]);

  const cells = monthGrid(ym.y, ym.m);
  const litThisMonth = cells.filter((d) => d && byDay.has(d)).length;
  const title = new Date(ym.y, ym.m, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
  const shift = (n: number) => {
    haptic.tap();
    const d = new Date(ym.y, ym.m + n, 1);
    setYm({ y: d.getFullYear(), m: d.getMonth() });
  };
  const selEntries = byDay.get(sel) ?? [];
  const selTasks = tasks.filter((x) => x.day === sel).sort(byTime);

  return (
    <Screen>
      <T v="display">Your days</T>
      <T v="caption" style={{ marginTop: 4 }}>
        {t.totalDays} {t.totalDays === 1 ? 'night' : 'nights'} lit so far
      </T>

      <Card style={{ marginTop: 20, padding: 14 }}>
        <View style={styles.head}>
          <Pressable onPress={() => shift(-1)} hitSlop={10} style={styles.nav}>
            <Ionicons name="chevron-back" size={18} color={C.text} />
          </Pressable>
          <View style={{ alignItems: 'center' }}>
            <T v="h2">{title}</T>
            <T v="caption" style={{ fontSize: 12 }}>
              {litThisMonth} lit
            </T>
          </View>
          <Pressable onPress={() => shift(1)} hitSlop={10} style={styles.nav}>
            <Ionicons name="chevron-forward" size={18} color={C.text} />
          </Pressable>
        </View>

        <View style={styles.grid}>
          {WEEK.map((w, i) => (
            <View key={i} style={styles.cell}>
              <T v="caption" style={{ fontSize: 11, color: C.dim }}>
                {w}
              </T>
            </View>
          ))}
          {cells.map((d, i) => {
            if (!d) return <View key={i} style={styles.cell} />;
            const es = byDay.get(d);
            const isToday = d === t.today;
            const isSel = d === sel;
            const future = d > dayKey();
            return (
              <Pressable
                key={i}
                onPress={() => {
                  haptic.tap();
                  setSel(d);
                }}
                style={styles.cell}
              >
                <View style={[styles.day, isSel && styles.daySel, isToday && !isSel && styles.dayToday]}>
                  {es ? (
                    <Image source={moodImg[es[0].mood]} style={{ width: 30, height: 30 }} contentFit="contain" />
                  ) : (
                    <T style={[styles.num, future && { color: 'rgba(255,255,255,0.18)' }]}>{parseDay(d).getDate()}</T>
                  )}
                </View>
              </Pressable>
            );
          })}
        </View>
      </Card>

      <T v="label" style={{ marginTop: 24, marginBottom: 10 }}>
        {parseDay(sel).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'short' })}
      </T>
      {selEntries.length ? (
        selEntries.map((e) => (
          <Card key={e.id} style={{ marginBottom: 10, flexDirection: 'row', gap: 14 }}>
            <Image source={moodImg[e.mood]} style={{ width: 40, height: 40 }} contentFit="contain" />
            <View style={{ flex: 1 }}>
              <T v="serif" style={{ fontSize: 17, lineHeight: 25 }}>
                {e.text}
              </T>
              <T v="caption" style={{ marginTop: 6, color: moodMeta[e.mood].color }}>
                {moodMeta[e.mood].label} · {new Date(e.createdAt).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}
              </T>
            </View>
          </Card>
        ))
      ) : (
        <Card style={{ alignItems: 'center', paddingVertical: 26 }}>
          <T v="caption">{sel > t.today ? 'This day hasn’t come yet.' : 'No line on this day.'}</T>
        </Card>
      )}
      {selTasks.length ? (
        <Card style={{ marginTop: 2 }}>
          <T v="label" style={{ marginBottom: 6 }}>
            Plan · {selTasks.filter((x) => x.done).length}/{selTasks.length} done
          </T>
          {selTasks.map((x) => (
            <View key={x.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 }}>
              <Ionicons name={x.done ? 'checkmark-circle' : 'ellipse-outline'} size={19} color={x.done ? C.success : C.dim} />
              <T style={{ fontFamily: F.medium, fontSize: 14.5, color: x.done ? C.muted : C.text, flex: 1, textDecorationLine: x.done ? 'line-through' : 'none' }}>
                {x.title}
              </T>
              <T v="caption" style={{ fontSize: 12 }}>
                {minuteLabel(x.startMinute)}
              </T>
            </View>
          ))}
        </Card>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, paddingHorizontal: 4 },
  nav: { width: 34, height: 34, borderRadius: 17, backgroundColor: 'rgba(255,255,255,0.06)', alignItems: 'center', justifyContent: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: `${100 / 7}%`, aspectRatio: 1, alignItems: 'center', justifyContent: 'center' },
  day: { width: '88%', height: '88%', borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  daySel: { backgroundColor: 'rgba(255,178,44,0.16)', borderWidth: 1, borderColor: 'rgba(255,178,44,0.6)' },
  dayToday: { borderWidth: 1, borderColor: 'rgba(255,255,255,0.25)' },
  num: { fontFamily: F.medium, fontSize: 14, color: C.muted },
});
