import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { greeting, minuteLabel, parseDay } from '@diya/core';

import { Diya } from '@/components/diya';
import { DayNotes, QuickBar } from '@/components/day-notes';
import { GoalStrip } from '@/components/goal-strip';
import { NotifyCard } from '@/components/notify-card';
import { WaterCard } from '@/components/water-card';
import { LockNudge } from '@/components/lock-nudge';
import { LockProgress, LockSteps } from '@/components/lock-steps';
import { DayTimeline } from '@/components/timeline';
import { Button, Card, Screen, T } from '@/components/ui';
import { img } from '@/lib/assets';
import { useToday } from '@/lib/derived';
import { currentLockReason } from '@/lib/lock';
import { useStore } from '@/lib/store';
import { useLockHealth } from '@/lib/use-lock-health';
import { C, F } from '@/theme';

export default function Today() {
  const name = useStore((s) => s.name);
  const lock = useStore((s) => s.lock);
  const toggleTask = useStore((s) => s.toggleTask);
  const loadSample = useStore((s) => s.loadSample);
  const hasHistory = useStore((s) => s.entries.length > 0);
  const t = useToday();
  const date = parseDay(t.today).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
  const locked = currentLockReason();
  const health = useLockHealth();
  // On the Android app the lock only counts when all 3 steps are done (permission, apps, switch).
  const lockOn = health.supported ? health.ready : lock.enabled && lock.apps.length > 0;

  const head = t.ritualDone
    ? { title: 'Tonight’s diya is lit', sub: t.tomorrowPlan.length ? `Tomorrow’s plan is set (${t.tomorrowPlan.length} ${t.tomorrowPlan.length === 1 ? 'task' : 'tasks'}) · apps unlocked` : 'Apps unlocked. Rest well.' }
    : locked === 'night'
      ? { title: 'Your apps are resting', sub: 'Light your diya to unlock them (60 sec)' }
      : lockOn
        ? { title: `Apps lock at ${minuteLabel(lock.nightMinute)}`, sub: 'Reflect, review and plan tomorrow to keep them open' }
        : { title: 'Tonight: a 60-second ritual', sub: 'Reflect on today, plan tomorrow' };

  // tap the lamp → Lau says something (a little moment of company)
  const [bubble, setBubble] = useState<string | null>(null);
  const bubbleTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const lines = t.ritualDone ? LINES_LIT : LINES_UNLIT;
  const pet = () => {
    const next = lines[Math.floor(Math.random() * lines.length)];
    setBubble(next === bubble ? lines[(lines.indexOf(next) + 1) % lines.length] : next);
    clearTimeout(bubbleTimer.current);
    bubbleTimer.current = setTimeout(() => setBubble(null), 3200);
  };
  const lamp = t.ritualDone ? (t.streak >= 30 ? img.blazing : img.content) : locked === 'night' ? img.dim : img.unlit;

  return (
    <Screen>
      <View style={styles.topRow}>
        <T v="caption">{date}</T>
        {t.streak > 0 ? (
          <View style={styles.streak}>
            <Ionicons name="flame" size={14} color={C.flame} />
            <T style={styles.streakTxt}>{t.streak}</T>
          </View>
        ) : null}
      </View>
      <T v="display" style={{ marginTop: 4 }}>
        {greeting(t.now)},{'\n'}
        <T v="display" style={{ fontFamily: F.displayItalic, color: C.flame }}>
          {name}
        </T>
      </T>

      {/* Tonight: the lamp is the hero */}
      <View style={styles.stage}>
        {bubble ? (
          <Animated.View entering={FadeIn.duration(200)} exiting={FadeOut.duration(250)} style={styles.bubble}>
            <T style={styles.bubbleTxt}>{bubble}</T>
            <View style={styles.bubbleTail} />
          </Animated.View>
        ) : null}
        <Diya source={lamp} lit={t.ritualDone} size={210} onPress={pet} />
      </View>
      <T v="title" style={{ textAlign: 'center' }}>
        {head.title}
      </T>
      <T v="body" style={{ textAlign: 'center', color: C.muted, marginTop: 6, paddingHorizontal: 12 }}>
        {head.sub}
      </T>
      {!t.ritualDone ? (
        <Button
          title="Light tonight’s diya"
          icon={<Ionicons name="flame" size={19} color="#2A1606" />}
          onPress={() => router.push('/ritual')}
          style={{ marginTop: 20 }}
        />
      ) : (
        <Pressable onPress={() => router.push({ pathname: '/plan', params: { which: 'tomorrow' } })} style={styles.link}>
          <T style={styles.linkTxt}>Edit tomorrow’s plan</T>
          <Ionicons name="arrow-forward" size={15} color={C.flame} />
        </Pressable>
      )}

      <QuickBar />

      <View style={{ marginTop: 12, gap: 12 }}>
        <NotifyCard />
        <WaterCard day={t.today} />
      </View>

      {/* Today's page: what you jotted during the day */}
      <View style={styles.sectionHead}>
        <T v="title" style={{ fontSize: 22 }}>
          Today’s page
        </T>
        <Pressable onPress={() => router.push('/calendar')} style={styles.edit} accessibilityLabel="Open your diary">
          <Ionicons name="book-outline" size={15} color={C.flame} />
          <T style={styles.editTxt}>Diary</T>
        </Pressable>
      </View>
      <DayNotes day={t.today} />

      {/* Today's plan */}
      <View style={styles.sectionHead}>
        <T v="title" style={{ fontSize: 22 }}>
          Today’s plan
        </T>
        {t.plan.length ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <T v="caption">
              {t.doneCount} of {t.plan.length} done
            </T>
            <Pressable
              onPress={() => router.push({ pathname: '/plan', params: { which: 'today' } })}
              style={styles.edit}
              accessibilityRole="button"
              accessibilityLabel="Edit today’s plan"
            >
              <Ionicons name="create-outline" size={15} color={C.flame} />
              <T style={styles.editTxt}>Edit</T>
            </Pressable>
          </View>
        ) : null}
      </View>

      {t.plan.length ? (
        <>
          {t.current || t.next ? (
            <View style={styles.nextChip}>
              <Ionicons name={t.current ? 'radio-button-on' : 'time-outline'} size={14} color={C.flame} />
              <T style={styles.nextTxt} numberOfLines={1}>
                {t.current ? `Now: ${t.current.title}` : `Next: ${t.next!.title} at ${minuteLabel(t.next!.startMinute)}`}
              </T>
            </View>
          ) : t.doneCount === t.plan.length ? (
            <View style={[styles.nextChip, { backgroundColor: 'rgba(110,231,183,0.1)' }]}>
              <Ionicons name="trophy" size={14} color={C.success} />
              <T style={[styles.nextTxt, { color: C.success }]}>All done. CEO day! 🎉</T>
            </View>
          ) : null}
          <Card style={{ paddingVertical: 16, paddingRight: 14, paddingLeft: 12 }}>
            <DayTimeline
              tasks={t.plan}
              minute={t.minute}
              onToggle={toggleTask}
              onEdit={() => router.push({ pathname: '/plan', params: { which: 'today' } })}
            />
          </Card>
          <T v="caption" style={{ textAlign: 'center', marginTop: 8, fontSize: 12 }}>
            Tap to tick off · long-press to edit
          </T>
        </>
      ) : (
        <Card style={{ alignItems: 'center', paddingVertical: 24 }}>
          <T v="body" style={{ textAlign: 'center', color: C.muted }}>
            No plan for today yet.{'\n'}Tonight you’ll plan tomorrow.
          </T>
          <Button
            kind="soft"
            title="Plan today now"
            icon={<Ionicons name="add" size={19} color={C.text} />}
            onPress={() => router.push({ pathname: '/plan', params: { which: 'today' } })}
            style={{ marginTop: 14, alignSelf: 'stretch' }}
          />
        </Card>
      )}

      <Pressable onPress={() => router.push({ pathname: '/plan', params: { which: 'tomorrow' } })} style={styles.tomorrow} accessibilityLabel="Plan or edit tomorrow">
        <View style={styles.tmIcon}>
          <Ionicons name="moon" size={16} color={C.flame} />
        </View>
        <View style={{ flex: 1 }}>
          <T style={{ fontFamily: F.semibold, fontSize: 14.5, color: C.text }}>Tomorrow</T>
          <T v="caption" style={{ fontSize: 12.5, marginTop: 1 }} numberOfLines={1}>
            {t.tomorrowPlan.length ? `${t.tomorrowPlan.length} planned · first: ${t.tomorrowPlan[0].title} at ${minuteLabel(t.tomorrowPlan[0].startMinute)}` : 'Nothing planned yet. Add something now'}
          </T>
        </View>
        <T style={styles.editTxt}>{t.tomorrowPlan.length ? 'Edit' : 'Plan'}</T>
        <Ionicons name="chevron-forward" size={16} color={C.flame} />
      </Pressable>

      <View style={{ marginTop: 28 }}>
        <GoalStrip today={t.today} />
      </View>

      {!lockOn && health.supported ? (
        <Card style={styles.lockCard}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={styles.setupIcon}>
              <Ionicons name="lock-open" size={20} color={C.flame} />
            </View>
            <View style={{ flex: 1 }}>
              <T v="h2" style={{ fontSize: 16 }}>
                Your apps aren’t locked yet
              </T>
              <T v="caption" style={{ marginTop: 2 }}>
                Finish Diya Lock so they rest until you light your diya
              </T>
            </View>
          </View>
          <View style={{ marginTop: 14 }}>
            <LockProgress health={health} />
          </View>
          <View style={{ marginTop: 12 }}>
            <LockSteps health={health} compact />
          </View>
          <Button
            kind="soft"
            title={health.doneCount ? 'Continue setup' : 'Set up Diya Lock'}
            icon={<Ionicons name="arrow-forward" size={17} color={C.text} />}
            onPress={() => router.push('/lock-setup')}
            style={{ marginTop: 14 }}
          />
        </Card>
      ) : !lockOn ? (
        <Pressable onPress={() => router.push('/lock-setup')}>
          <Card style={styles.setup}>
            <View style={styles.setupIcon}>
              <Ionicons name="lock-closed" size={20} color={C.flame} />
            </View>
            <View style={{ flex: 1 }}>
              <T v="h2" style={{ fontSize: 15 }}>
                Set up Diya Lock
              </T>
              <T v="caption" style={{ marginTop: 2 }}>
                Choose apps that stay dark until you light your diya
              </T>
            </View>
            <Ionicons name="chevron-forward" size={18} color={C.dim} />
          </Card>
        </Pressable>
      ) : null}

      {!hasHistory ? (
        <Pressable onPress={loadSample} style={{ alignSelf: 'center', padding: 12, marginTop: 6 }}>
          <T v="caption" style={{ color: C.flame }}>
            Just exploring? Load a sample week →
          </T>
        </Pressable>
      ) : null}
      <LockNudge />
    </Screen>
  );
}

const LINES_UNLIT = [
  'I’m ready when you are 🌙',
  '60 seconds. Just you and me.',
  'Tell me about today?',
  'Let’s decide tomorrow tonight.',
  'I glow better with your words ✨',
];
const LINES_LIT = ['Proud of you.', 'Tomorrow’s already decided. Sleep well.', 'That glow? You did that. 🔥', 'See you tomorrow night.', 'You showed up again.'];

const styles = StyleSheet.create({
  tomorrow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 14, padding: 14, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.05)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)' },
  tmIcon: { width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(255,178,44,0.12)', alignItems: 'center', justifyContent: 'center' },
  lockCard: { marginTop: 22, borderWidth: 1, borderColor: 'rgba(255,178,44,0.3)' },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  streak: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 11, paddingVertical: 5, borderRadius: 999, backgroundColor: 'rgba(255,178,44,0.14)', borderWidth: 1, borderColor: 'rgba(255,178,44,0.3)' },
  streakTxt: { fontFamily: F.bold, fontSize: 14, color: C.flame },
  stage: { alignItems: 'center', justifyContent: 'flex-end', height: 290, marginTop: 4 },
  bubble: { position: 'absolute', top: 0, maxWidth: 260, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 18, backgroundColor: '#FFF6E5', zIndex: 2 },
  bubbleTxt: { fontFamily: F.semibold, fontSize: 14.5, color: '#2A1606', textAlign: 'center' },
  bubbleTail: { position: 'absolute', bottom: -6, alignSelf: 'center', width: 14, height: 14, backgroundColor: '#FFF6E5', transform: [{ rotate: '45deg' }] },
  link: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 16, alignSelf: 'center', paddingHorizontal: 16, paddingVertical: 10, borderRadius: 999, backgroundColor: 'rgba(255,178,44,0.12)' },
  linkTxt: { fontFamily: F.semibold, fontSize: 14, color: C.flame },
  sectionHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginTop: 28, marginBottom: 10 },
  nextChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(255,178,44,0.1)',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    marginBottom: 10,
    maxWidth: '100%',
  },
  nextTxt: { fontFamily: F.semibold, fontSize: 13, color: C.flame, flexShrink: 1 },
  edit: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, backgroundColor: 'rgba(255,178,44,0.1)' },
  editTxt: { fontFamily: F.semibold, fontSize: 13, color: C.flame },
  setup: { marginTop: 16, flexDirection: 'row', alignItems: 'center', gap: 12 },
  setupIcon: { width: 42, height: 42, borderRadius: 14, backgroundColor: 'rgba(255,178,44,0.1)', alignItems: 'center', justifyContent: 'center' },
});
