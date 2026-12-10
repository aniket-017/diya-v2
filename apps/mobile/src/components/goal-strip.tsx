import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { activeGoals, addDays, goalProgress, type DayKey } from '@diya/core';

import { GoalIconImg } from '@/components/goal-icon';
import { Card } from '@/components/ui';
import { useStore } from '@/lib/store';
import { C, F } from '@/theme';

/** Compact goal cards: icon, title and the last 7 days. Tap → Goals screen. */
export function GoalStrip({ today, title = 'Your goals' }: { today: DayKey; title?: string }) {
  const goals = useStore((s) => s.goals);
  const tasks = useStore((s) => s.tasks);
  const list = useMemo(() => activeGoals(goals).map((g) => goalProgress(g, tasks, today)), [goals, tasks, today]);
  const week = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));

  if (!list.length)
    return (
      <Pressable onPress={() => router.push('/goals')}>
        <Card style={styles.empty}>
          <View style={styles.icon}>
            <Ionicons name="flag" size={19} color={C.flame} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.emptyTitle}>Set a goal</Text>
            <Text style={styles.sub}>Give your daily plan a why. Diya suggests the next step.</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={C.dim} />
        </Card>
      </Pressable>
    );

  return (
    <View>
      <View style={styles.head}>
        <Text style={styles.headTxt}>{title}</Text>
        <Pressable onPress={() => router.push('/goals')} hitSlop={8}>
          <Text style={styles.link}>See all</Text>
        </Pressable>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
        {list.map((p) => {
          const doneDays = new Set(tasks.filter((t) => t.goalId === p.goal.id && t.done).map((t) => t.day));
          return (
            <Pressable key={p.goal.id} onPress={() => router.push('/goals')} style={[styles.card, list.length === 1 && { width: 300 }]}>
              <GoalIconImg goal={p.goal} size={38} />
              <Text style={styles.title} numberOfLines={2}>
                {p.goal.title}
              </Text>
              <View style={styles.dots}>
                {week.map((d) => (
                  <View key={d} style={[styles.dot, doneDays.has(d) && styles.dotOn]} />
                ))}
              </View>
              <Text style={[styles.sub, { color: p.status === 'slipping' ? C.flame : C.muted }]} numberOfLines={1}>
                {p.status === 'slipping' ? (p.daysSinceDone ? `Quiet ${p.daysSinceDone} days` : 'Not started') : `${p.done7} done this week`}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 10 },
  headTxt: { fontFamily: F.display, fontSize: 22, color: C.text },
  link: { fontFamily: F.semibold, fontSize: 13, color: C.flame },
  card: { width: 168, borderRadius: 20, padding: 14, backgroundColor: 'rgba(255,255,255,0.045)', borderWidth: 1, borderColor: C.line, gap: 6 },
  title: { fontFamily: F.semibold, fontSize: 14, color: C.text, minHeight: 36 },
  dots: { flexDirection: 'row', gap: 4, marginTop: 2 },
  dot: { width: 11, height: 11, borderRadius: 6, backgroundColor: 'rgba(255,255,255,0.08)' },
  dotOn: { backgroundColor: C.flame },
  sub: { fontFamily: F.regular, fontSize: 12, color: C.muted },
  empty: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  icon: { width: 42, height: 42, borderRadius: 14, backgroundColor: 'rgba(255,178,44,0.1)', alignItems: 'center', justifyContent: 'center' },
  emptyTitle: { fontFamily: F.semibold, fontSize: 15, color: C.text },
});
