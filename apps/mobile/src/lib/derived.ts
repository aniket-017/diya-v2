import { useEffect, useMemo, useState } from 'react';
import { addDays, byTime, canUseRefill, dayKey, diyaState, flameLevel, nextMilestone, pairStreak, ritualDay, soloStreak, todayStatus, type DayKey } from '@diya/core';

import { useStore } from './store';

/** Re-render every minute so the "now" line and lock status stay fresh. */
export function useNow(intervalMs = 60000) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

/** Everything the Today screen needs. */
export function useToday() {
  const entries = useStore((s) => s.entries);
  const tasks = useStore((s) => s.tasks);
  const ritualDays = useStore((s) => s.ritualDays);
  const lock = useStore((s) => s.lock);
  const now = useNow();

  return useMemo(() => {
    const today: DayKey = ritualDay(now, lock.dayStartMinute);
    const done = new Set(ritualDays);
    const ritualDone = done.has(today);
    const plan = tasks.filter((t) => t.day === today).sort(byTime);
    const tomorrowPlan = tasks.filter((t) => t.day === addDays(today, 1)).sort(byTime);
    const minute = now.getHours() * 60 + now.getMinutes();
    const current = plan.find((t) => !t.done && minute >= t.startMinute && minute < t.startMinute + t.durationMin);
    const next = plan.find((t) => !t.done && t.startMinute > minute);
    const streak = soloStreak(done, today);
    const lastEntry = entries.find((e) => e.day === addDays(today, -1)) ?? entries[0];
    return {
      now,
      minute,
      today,
      ritualDone,
      plan,
      tomorrowPlan,
      doneCount: plan.filter((t) => t.done).length,
      current,
      next,
      streak,
      level: flameLevel(streak),
      nextMilestone: nextMilestone(streak),
      todaysEntries: entries.filter((e) => e.day === today),
      lastEntry,
      totalDays: done.size,
    };
  }, [entries, tasks, ritualDays, lock.dayStartMinute, now]);
}

/** Optional accountability buddy: shared streak, never shared words. */
export function useBuddy() {
  const ritualDays = useStore((s) => s.ritualDays);
  const pair = useStore((s) => s.pair);
  const today = dayKey();
  return useMemo(() => {
    const mine = new Set(ritualDays);
    const theirs = new Set(pair?.friend.litDays ?? []);
    const refills = new Set(pair?.refills ?? []);
    const streak = pairStreak(mine, theirs, refills, today);
    return {
      today,
      mine,
      theirs,
      streak,
      status: todayStatus(mine, theirs, today),
      friendState: diyaState(theirs, today),
      refill: canUseRefill(mine, theirs, refills, today),
    };
  }, [ritualDays, pair, today]);
}
