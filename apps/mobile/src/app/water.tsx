import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { addDays, minuteLabel, nextSip, parseDay, waterSlots } from '@diya/core';

import { useNotifyState } from '@/components/notify-card';
import { Backdrop, T } from '@/components/ui';
import { Glass, WATER, WATER_DEEP } from '@/components/water-card';
import { useToday } from '@/lib/derived';
import { haptic, turnOnNotifications } from '@/lib/device';
import { useStore } from '@/lib/store';
import { C, F, MAX_W } from '@/theme';

const EVERY = [60, 90, 120, 180];
const SIZES = [200, 250, 300, 500];
const litres = (ml: number) => (ml >= 1000 ? `${Math.round(ml / 100) / 10} L` : `${ml} ml`);
const everyLabel = (m: number) => (m % 60 ? `${Math.floor(m / 60)}½ h` : `${m / 60} h`);

/** Today's water, the week, and when Diya should remind you. */
export default function Water() {
  const insets = useSafeAreaInsets();
  const t = useToday();
  const water = useStore((s) => s.water);
  const log = useStore((s) => s.waterLog);
  const drink = useStore((s) => s.drinkWater);
  const undo = useStore((s) => s.undoWater);
  const setWater = useStore((s) => s.setWater);
  const { state: notify, refresh } = useNotifyState();
  const glasses = log[t.today] ?? [];
  const count = glasses.length;
  const done = count >= water.goal;
  const next = nextSip(water, glasses, Date.now());
  const week = Array.from({ length: 7 }, (_, i) => addDays(t.today, i - 6));
  const perDay = Math.max(1, Math.ceil(waterSlots(water).length));
  const off = notify && notify.kind !== 'on';

  return (
    <View style={styles.root}>
      <Backdrop />
      <ScrollView contentContainerStyle={[styles.body, { paddingTop: insets.top + 10, paddingBottom: insets.bottom + 40 }]}>
        <Pressable onPress={() => router.back()} hitSlop={12} accessibilityLabel="Close">
          <Ionicons name="close" size={26} color={C.muted} />
        </Pressable>
        <T v="title" style={{ marginTop: 14 }}>
          Water
        </T>
        <T v="caption" style={{ marginTop: 4 }}>
          Small sips, all day. Your body runs on it.
        </T>

        {/* today */}
        <View style={styles.hero}>
          <Glass pct={count / water.goal} w={92} h={124} />
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: 'row', alignItems: 'baseline' }}>
              <T style={styles.big}>{count}</T>
              <T style={styles.goal}> / {water.goal}</T>
            </View>
            <T style={styles.ml}>
              {litres(count * water.glassMl)} of {litres(water.goal * water.glassMl)}
            </T>
            <T style={[styles.ml, { color: done ? C.success : C.muted, marginTop: 6 }]}>
              {done ? 'Goal reached today 🎉' : next !== null ? `Next sip around ${minuteLabel(next)}` : `${water.goal - count} to go`}
            </T>
          </View>
        </View>
        <View style={styles.actions}>
          <Pressable
            onPress={() => {
              haptic.tap();
              undo(t.today);
            }}
            disabled={!count}
            style={[styles.minus, !count && { opacity: 0.35 }]}
            accessibilityLabel="Remove last glass"
          >
            <Ionicons name="remove" size={22} color={C.text} />
          </Pressable>
          <Pressable
            onPress={() => {
              haptic.success();
              drink(t.today);
            }}
            style={styles.drink}
            accessibilityLabel="I drank a glass of water"
          >
            <Ionicons name="water" size={18} color="#05263D" />
            <T style={styles.drinkTxt}>I drank a glass · {water.glassMl} ml</T>
          </Pressable>
        </View>

        {/* week */}
        <T v="label" style={styles.section}>
          Last 7 days
        </T>
        <View style={styles.week}>
          {week.map((d) => {
            const n = log[d]?.length ?? 0;
            const pct = Math.min(1, n / water.goal);
            return (
              <View key={d} style={styles.wCol}>
                <T style={styles.wNum}>{n || ''}</T>
                <View style={styles.wTrack}>
                  <View style={[styles.wFill, { height: `${Math.max(pct * 100, n ? 6 : 0)}%`, backgroundColor: pct >= 1 ? WATER : WATER_DEEP }]} />
                </View>
                <T style={[styles.wDay, d === t.today && { color: C.text, fontFamily: F.bold }]}>{parseDay(d).toLocaleDateString(undefined, { weekday: 'narrow' })}</T>
              </View>
            );
          })}
        </View>

        {/* reminders */}
        <T v="label" style={styles.section}>
          Reminders
        </T>
        <View style={styles.group}>
          {off && water.on ? (
            <Pressable
              onPress={async () => {
                await turnOnNotifications();
                refresh();
              }}
              style={styles.offRow}
            >
              <Ionicons name="notifications-off" size={17} color={C.flame} />
              <T style={styles.offTxt}>Notifications are off, so these can’t reach you.</T>
              <T style={styles.offBtn}>Turn on</T>
            </Pressable>
          ) : null}
          <View style={styles.row}>
            <View style={{ flex: 1 }}>
              <T style={styles.rowTitle}>Remind me to drink water</T>
              <T v="caption" style={{ marginTop: 2 }}>
                {water.on ? `${perDay} gentle nudges a day, ${minuteLabel(water.from)} – ${minuteLabel(water.to)}` : 'Off'}
              </T>
            </View>
            <Switch
              value={water.on}
              onValueChange={async (on) => {
                haptic.tap();
                setWater({ on });
                if (on) {
                  await turnOnNotifications();
                  refresh();
                }
              }}
              trackColor={{ true: WATER, false: 'rgba(255,255,255,0.15)' }}
              thumbColor="#fff"
            />
          </View>
          {water.on ? (
            <>
              <T style={styles.sub}>Every</T>
              <View style={styles.chips}>
                {EVERY.map((m) => (
                  <Chip key={m} on={water.every === m} label={everyLabel(m)} onPress={() => setWater({ every: m })} />
                ))}
              </View>
              <Stepper label="From" value={minuteLabel(water.from)} onMinus={() => setWater({ from: Math.max(5 * 60, water.from - 30) })} onPlus={() => setWater({ from: Math.min(water.to, water.from + 30) })} />
              <Stepper label="Until" value={minuteLabel(water.to)} onMinus={() => setWater({ to: Math.max(water.from, water.to - 30) })} onPlus={() => setWater({ to: Math.min(23 * 60, water.to + 30) })} />
            </>
          ) : null}
        </View>

        <T v="label" style={styles.section}>
          Your goal
        </T>
        <View style={styles.group}>
          <Stepper label="Glasses a day" value={String(water.goal)} onMinus={() => setWater({ goal: water.goal - 1 })} onPlus={() => setWater({ goal: water.goal + 1 })} />
          <T style={styles.sub}>Glass size</T>
          <View style={styles.chips}>
            {SIZES.map((ml) => (
              <Chip key={ml} on={water.glassMl === ml} label={`${ml} ml`} onPress={() => setWater({ glassMl: ml })} />
            ))}
          </View>
          <T v="caption" style={{ marginTop: 12 }}>
            That’s {litres(water.goal * water.glassMl)} a day. Most adults need about 2–3 L, more when it’s hot or you exercise.
          </T>
        </View>

        <View style={styles.smart}>
          <Ionicons name="sparkles" size={15} color={WATER} />
          <T style={styles.smartTxt}>Diya skips a reminder right after you’ve had a glass, and goes quiet for the day once you reach your goal. Tap “Drank a glass” on the notification to log it.</T>
        </View>
      </ScrollView>
    </View>
  );
}

function Chip({ on, label, onPress }: { on: boolean; label: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={() => {
        haptic.tap();
        onPress();
      }}
      style={[styles.chip, on && styles.chipOn]}
    >
      <T style={[styles.chipTxt, on && { color: '#05263D' }]}>{label}</T>
    </Pressable>
  );
}

function Stepper({ label, value, onMinus, onPlus }: { label: string; value: string; onMinus: () => void; onPlus: () => void }) {
  return (
    <View style={styles.stepRow}>
      <T style={styles.rowTitle}>{label}</T>
      <View style={styles.stepper}>
        <Pressable
          onPress={() => {
            haptic.tap();
            onMinus();
          }}
          hitSlop={6}
          style={styles.stepBtn}
          accessibilityLabel={`Less ${label}`}
        >
          <Ionicons name="remove" size={18} color={C.text} />
        </Pressable>
        <T style={styles.stepVal}>{value}</T>
        <Pressable
          onPress={() => {
            haptic.tap();
            onPlus();
          }}
          hitSlop={6}
          style={styles.stepBtn}
          accessibilityLabel={`More ${label}`}
        >
          <Ionicons name="add" size={18} color={C.text} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.night },
  body: { paddingHorizontal: 20, width: '100%', maxWidth: MAX_W, alignSelf: 'center' },
  hero: { flexDirection: 'row', alignItems: 'center', gap: 22, marginTop: 22, padding: 20, borderRadius: 26, backgroundColor: 'rgba(91,192,248,0.08)', borderWidth: 1, borderColor: 'rgba(91,192,248,0.22)' },
  big: { fontFamily: F.display, fontSize: 56, color: C.text, lineHeight: 62 },
  goal: { fontFamily: F.display, fontSize: 26, color: C.muted },
  ml: { fontFamily: F.medium, fontSize: 14, color: C.text },
  actions: { flexDirection: 'row', gap: 10, marginTop: 14, alignItems: 'center' },
  drink: { flex: 1, height: 54, borderRadius: 27, backgroundColor: WATER, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  drinkTxt: { fontFamily: F.bold, fontSize: 15.5, color: '#05263D' },
  minus: { width: 54, height: 54, borderRadius: 27, backgroundColor: 'rgba(255,255,255,0.07)', alignItems: 'center', justifyContent: 'center' },
  section: { marginTop: 26, marginBottom: 10 },
  week: { flexDirection: 'row', justifyContent: 'space-between', padding: 16, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.05)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)' },
  wCol: { alignItems: 'center', flex: 1 },
  wNum: { fontFamily: F.semibold, fontSize: 11, color: C.muted, height: 15 },
  wTrack: { width: 16, height: 74, borderRadius: 8, backgroundColor: 'rgba(255,255,255,0.06)', justifyContent: 'flex-end', overflow: 'hidden', marginTop: 4 },
  wFill: { width: '100%', borderRadius: 8 },
  wDay: { fontFamily: F.medium, fontSize: 11.5, color: C.muted, marginTop: 6 },
  group: { padding: 16, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.05)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)' },
  offRow: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10, borderRadius: 14, backgroundColor: 'rgba(255,178,44,0.1)', marginBottom: 12 },
  offTxt: { flex: 1, fontFamily: F.medium, fontSize: 12.5, color: C.text },
  offBtn: { fontFamily: F.bold, fontSize: 12.5, color: C.flame },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  rowTitle: { fontFamily: F.semibold, fontSize: 15, color: C.text },
  sub: { fontFamily: F.semibold, fontSize: 12.5, color: C.muted, marginTop: 16, marginBottom: 8 },
  chips: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  chip: { paddingHorizontal: 14, paddingVertical: 9, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.07)' },
  chipOn: { backgroundColor: WATER },
  chipTxt: { fontFamily: F.semibold, fontSize: 13.5, color: C.text },
  stepRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 14 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: 'rgba(255,255,255,0.06)', borderRadius: 999, padding: 4 },
  stepBtn: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.07)' },
  stepVal: { fontFamily: F.semibold, fontSize: 14.5, color: C.text, minWidth: 74, textAlign: 'center' },
  smart: { flexDirection: 'row', gap: 10, marginTop: 20, padding: 14, borderRadius: 18, backgroundColor: 'rgba(91,192,248,0.06)' },
  smartTxt: { flex: 1, fontFamily: F.regular, fontSize: 12.5, color: C.muted, lineHeight: 18 },
});
