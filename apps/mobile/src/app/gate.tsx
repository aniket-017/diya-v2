import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useMemo } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { minuteLabel, parseDay } from '@diya/core';

import { Diya } from '@/components/diya';
import { Backdrop, Button, Card, T } from '@/components/ui';
import { img, moodImg } from '@/lib/assets';
import { useToday } from '@/lib/derived';
import { emergencyLeft, native } from '@/lib/lock';
import { useStore } from '@/lib/store';
import { C, F, MAX_W } from '@/theme';

/**
 * Opened by the native lock service when a locked app is launched.
 *  - reason=night   → "Instagram is resting. Light your diya to unlock."
 *  - reason=morning → "A note from last night's you" → "I'm on it" unlocks.
 */
export default function Gate() {
  const insets = useSafeAreaInsets();
  const { reason = 'night', app } = useLocalSearchParams<{ reason?: 'night' | 'morning' | 'test'; app?: string }>();
  const apps = useStore((s) => s.lock.apps);
  const useEmergency = useStore((s) => s.useEmergency);
  const ackMorning = useStore((s) => s.ackMorning);
  const endLockTest = useStore((s) => s.endLockTest);
  const t = useToday();
  const label = apps.find((a) => a.package === app)?.label ?? 'This app';
  const left = emergencyLeft();
  // a different cheeky line each time: the screen people screen-record
  const line = useMemo(() => NIGHT_LINES[Math.floor(Math.random() * NIGHT_LINES.length)](label), [label]);

  const leaveTo = () => {
    if (app && native?.openApp(app)) return;
    router.dismissTo('/');
  };

  if (reason === 'test') {
    return (
      <View style={styles.root}>
        <Backdrop />
        <View style={[styles.wrap, { paddingTop: insets.top + 40, paddingBottom: insets.bottom + 20 }]}>
          <View style={{ alignItems: 'center' }}>
            <Diya source={img.unlit} size={190} lit={false} />
            <T v="label" style={{ color: C.success, marginTop: 18 }}>
              Test · Diya Lock works ✓
            </T>
            <T v="title" style={{ textAlign: 'center', marginTop: 8 }}>
              {label} is resting 🌙
            </T>
            <T v="body" style={{ textAlign: 'center', color: C.muted, marginTop: 8, maxWidth: 320 }}>
              This is what you’ll see at night until you light your diya. The test ends by itself in 2 minutes.
            </T>
          </View>
          <View style={{ flex: 1 }} />
          <Button
            title="End test"
            icon={<Ionicons name="checkmark" size={19} color="#2A1606" />}
            onPress={() => {
              endLockTest();
              setTimeout(() => router.dismissTo('/lock-setup'), 150);
            }}
          />
        </View>
      </View>
    );
  }

  if (reason === 'morning') {
    const note = t.lastEntry;
    return (
      <View style={styles.root}>
        <Backdrop scene="dawn" />
        <View style={[styles.wrap, { paddingTop: insets.top + 30, paddingBottom: insets.bottom + 20 }]}>
          <Animated.View entering={FadeInDown.duration(500)}>
            <T v="label" style={{ color: C.flame }}>
              Good morning
            </T>
            <T v="display" style={{ marginTop: 6 }}>
              A note from{'\n'}
              <T v="display" style={{ fontFamily: F.displayItalic, color: C.flame }}>
                last night’s you
              </T>
            </T>
          </Animated.View>

          {note ? (
            <Animated.View entering={FadeInDown.delay(150).duration(500)}>
              <Card style={styles.note}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <Diya source={moodImg[note.mood]} size={36} lit={false} />
                  <T v="caption">{parseDay(note.day).toLocaleDateString(undefined, { weekday: 'long' })} night</T>
                </View>
                <T v="serif" style={{ marginTop: 10 }}>
                  “{note.text}”
                </T>
              </Card>
            </Animated.View>
          ) : null}

          <Animated.View entering={FadeInDown.delay(300).duration(500)} style={{ marginTop: 18 }}>
            <T v="label" style={{ marginBottom: 10 }}>
              {t.plan.length <= 3 ? `Your top ${t.plan.length} today` : `Your ${t.plan.length} tasks today`}
            </T>
            {t.plan.map((x, i) => (
              <View key={x.id} style={styles.task}>
                <T style={styles.taskNum}>{i + 1}</T>
                <View style={{ flex: 1 }}>
                  <T style={styles.taskTitle}>{x.title}</T>
                  <T v="caption" style={{ fontSize: 12.5 }}>
                    {minuteLabel(x.startMinute)} – {minuteLabel(x.startMinute + x.durationMin)}
                  </T>
                </View>
                {x.done ? <Ionicons name="checkmark-circle" size={20} color={C.success} /> : null}
              </View>
            ))}
          </Animated.View>

          <View style={{ flex: 1 }} />
          <Button
            title="I’m on it"
            icon={<Ionicons name="sunny" size={19} color="#2A1606" />}
            onPress={() => {
              ackMorning();
              setTimeout(leaveTo, 150);
            }}
          />
        </View>
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <Image source={img.onboardNight} style={styles.scene} contentFit="cover" contentPosition="bottom" />
      <LinearGradient colors={['rgba(14,11,31,0.9)', 'rgba(14,11,31,0.15)', 'rgba(14,11,31,0)', C.night]} locations={[0, 0.38, 0.6, 0.8]} style={StyleSheet.absoluteFill} />
      <View style={[styles.wrap, { paddingTop: insets.top + 56, paddingBottom: insets.bottom + 20 }]}>
        <Animated.View entering={FadeInDown.duration(500)} style={{ alignItems: 'center' }}>
          <T v="label" style={{ color: C.flame }}>
            Diya Lock · after {minuteLabel(useStore.getState().lock.nightMinute)}
          </T>
          <T style={styles.night}>{line.title}</T>
          <T v="body" style={{ textAlign: 'center', color: '#D9D2F5', marginTop: 10, maxWidth: 320, fontSize: 16, lineHeight: 24 }}>
            {line.sub}
          </T>
        </Animated.View>
        <View style={{ flex: 1 }} />
        <View style={{ gap: 12 }}>
          <Button
            title="Light my diya"
            icon={<Ionicons name="flame" size={19} color="#2A1606" />}
            onPress={() => router.replace({ pathname: '/ritual', params: app ? { app } : {} })}
          />
          <Button
            kind="ghost"
            title={left ? `Emergency: 15 min (${left} left this week)` : 'No emergency unlocks left this week'}
            disabled={!left}
            onPress={() => {
              useEmergency();
              setTimeout(leaveTo, 150);
            }}
          />
        </View>
      </View>
    </View>
  );
}

const NIGHT_LINES: ((app: string) => { title: string; sub: string })[] = [
  (a) => ({ title: `${a} is asleep. 😴`, sub: 'Shh, it had a long day too. Light your diya and it wakes up.' }),
  (a) => ({ title: `${a} can wait.`, sub: 'You come first tonight. 60 seconds: today, tomorrow, done.' }),
  () => ({ title: 'Not so fast. 🔥', sub: 'Light your diya, then scroll all you want.' }),
  (a) => ({ title: `${a} is resting 🌙`, sub: 'One line about today and tomorrow’s top 3. Then it’s all yours.' }),
  () => ({ title: 'Plot twist: you first.', sub: 'Your diya is waiting. It takes about a minute.' }),
];

const styles = StyleSheet.create({
  scene: { position: 'absolute', top: 0, left: 0, right: 0, height: '80%' },
  night: { fontFamily: F.display, fontSize: 38, lineHeight: 44, color: C.text, textAlign: 'center', marginTop: 12, letterSpacing: -0.6 },
  root: { flex: 1, backgroundColor: C.night },
  wrap: { flex: 1, width: '100%', maxWidth: MAX_W, alignSelf: 'center', paddingHorizontal: 22 },
  note: { marginTop: 22, padding: 18 },
  task: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: C.line },
  taskNum: { fontFamily: F.display, fontSize: 22, color: C.flame, width: 22 },
  taskTitle: { fontFamily: F.semibold, fontSize: 16, color: C.text },
});
