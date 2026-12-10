import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useRef, useState } from 'react';
import { Image } from 'expo-image';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { durationLabel, minuteLabel, type DayKey, type Goal, type Mood, type PlanSuggestion } from '@diya/core';

import { GoalIconImg } from '@/components/goal-icon';
import { suggestTomorrow } from '@/lib/ai';
import { img } from '@/lib/assets';
import { haptic } from '@/lib/device';
import type { PlanInput } from '@/lib/store';
import { C, F } from '@/theme';

/**
 * "Suggested for tomorrow": from your goals, habits and recent days (AI when it's on).
 * One tap adds a task; nothing is added on its own.
 */
export function Suggestions({
  today,
  planned,
  goals,
  entry,
  mood,
  onAdd,
}: {
  today: DayKey;
  planned: PlanInput[];
  goals: Goal[];
  entry?: string;
  mood?: Mood | null;
  onAdd: (items: PlanInput[]) => void;
}) {
  const [items, setItems] = useState<PlanSuggestion[] | null>(null);
  const [ai, setAi] = useState(false);
  const plannedRef = useRef(planned);
  plannedRef.current = planned;

  useEffect(() => {
    let alive = true;
    suggestTomorrow({ today, planned: plannedRef.current.filter((p) => p.title.trim()), entry, mood }).then((r) => {
      if (!alive) return;
      setItems(r.items);
      setAi(r.ai);
    });
    return () => {
      alive = false;
    };
    // load once when the Plan step opens
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // hide anything the user has since typed in themselves
  const titles = new Set(planned.map((p) => p.title.trim().toLowerCase()));
  const shown = (items ?? []).filter((s) => !titles.has(s.title.toLowerCase()));

  if (items === null)
    return (
      <View style={[styles.card, styles.loading]}>
        <Image source={img.thinking} style={{ width: 34, height: 34 }} contentFit="contain" />
        <Text style={styles.sub}>Lau is looking at your goals…</Text>
      </View>
    );
  if (!shown.length) return null;

  const take = (list: PlanSuggestion[]) => {
    haptic.success();
    onAdd(list.map(({ title, startMinute, durationMin, goalId }) => ({ title, startMinute, durationMin, goalId })));
    setItems((cur) => (cur ?? []).filter((x) => !list.includes(x)));
  };

  return (
    <Animated.View entering={FadeIn.duration(300)} exiting={FadeOut} style={styles.card}>
      <View style={styles.head}>
        <Ionicons name={ai ? 'sparkles' : 'bulb-outline'} size={16} color={C.flame} />
        <Text style={styles.title}>Suggested for tomorrow</Text>
        {shown.length > 1 ? (
          <Pressable onPress={() => take(shown)} hitSlop={8}>
            <Text style={styles.all}>Add all</Text>
          </Pressable>
        ) : null}
      </View>
      {shown.map((s) => {
        const g = goals.find((x) => x.id === s.goalId);
        return (
          <Pressable key={s.title} onPress={() => take([s])} style={styles.row} accessibilityLabel={`Add ${s.title}`}>
            {g ? <GoalIconImg goal={g} size={30} /> : null}
            <View style={{ flex: 1 }}>
              <Text style={styles.rowTitle} numberOfLines={1}>
                {s.title}
              </Text>
              <Text style={styles.rowSub} numberOfLines={1}>
                {minuteLabel(s.startMinute)} · {durationLabel(s.durationMin)}
                {s.reason ? ` · ${s.reason}` : ''}
              </Text>
            </View>
            <View style={styles.plus}>
              <Ionicons name="add" size={18} color="#2A1606" />
            </View>
          </Pressable>
        );
      })}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 22, padding: 14, backgroundColor: 'rgba(155,140,255,0.08)', borderWidth: 1, borderColor: 'rgba(155,140,255,0.25)' },
  loading: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 },
  title: { flex: 1, fontFamily: F.semibold, fontSize: 14.5, color: C.text },
  all: { fontFamily: F.semibold, fontSize: 13, color: C.flame },
  sub: { fontFamily: F.regular, fontSize: 13, color: C.muted },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 9 },
  rowTitle: { fontFamily: F.semibold, fontSize: 14.5, color: C.text },
  rowSub: { fontFamily: F.regular, fontSize: 12, color: C.muted, marginTop: 2 },
  plus: { width: 30, height: 30, borderRadius: 15, backgroundColor: C.flame, alignItems: 'center', justifyContent: 'center' },
});
