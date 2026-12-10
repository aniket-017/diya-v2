import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { Share, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { MILESTONES, minuteLabel } from '@diya/core';

import { Diya } from '@/components/diya';
import { Embers } from '@/components/sky';
import { Backdrop, Button, Card, T } from '@/components/ui';
import { img } from '@/lib/assets';
import { useToday } from '@/lib/derived';
import { lauReply } from '@/lib/ai';
import { native } from '@/lib/lock';
import { useStore } from '@/lib/store';
import { C, F, MAX_W } from '@/theme';

/** The reward moment after the nightly ritual. */
export default function Lit() {
  const insets = useSafeAreaInsets();
  const { app } = useLocalSearchParams<{ app?: string }>();
  const t = useToday();
  const lock = useStore((s) => s.lock);
  const appLabel = lock.apps.find((a) => a.package === app)?.label;
  const milestone = (MILESTONES as readonly number[]).includes(t.streak);
  const first = t.tomorrowPlan[0];
  const name = useStore((s) => s.name);
  const reply = useStore((s) => s.replies[t.today]);
  const setReply = useStore((s) => s.setReply);

  // Lau writes back once per night (AI when on, kind offline reply otherwise)
  useEffect(() => {
    const entry = t.todaysEntries[0];
    if (reply || !entry) return;
    lauReply({
      name,
      entry: entry.text,
      mood: entry.mood,
      done: t.doneCount,
      planned: t.plan.length,
      tomorrow: t.tomorrowPlan.map((x) => x.title),
    }).then((r) => setReply(t.today, { reply: r.reply, question: r.question }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const share = () =>
    Share.share({
      message: `🪔 ${t.streak} nights in a row: I reflect, review and plan tomorrow before I scroll. My apps stay locked until I do. Try Diya: https://diya.jasdigitaltechnologies.com`,
    }).catch(() => {});

  return (
    <View style={styles.root}>
      <Backdrop />
      <View style={[styles.wrap, { paddingTop: insets.top + 30, paddingBottom: insets.bottom + 20 }]}>
        <View style={styles.center}>
          <View style={{ alignItems: 'center', justifyContent: 'flex-end' }}>
            <Embers width={reply ? 220 : 280} height={reply ? 220 : 300} />
            <Diya source={milestone || t.streak >= 30 ? img.blazing : img.celebrate} size={reply ? 160 : 220} pop />
          </View>
          <Animated.View entering={FadeInDown.delay(350).duration(500)} style={{ alignItems: 'center' }}>
            <T v="label" style={{ color: C.flame, marginTop: 18 }}>
              Your diya is lit
            </T>
            <T style={styles.big}>
              {t.streak} {t.streak === 1 ? 'night' : 'nights'}
            </T>
            <T v="body" style={{ color: C.muted, textAlign: 'center' }}>
              {lock.enabled ? 'Your apps are unlocked. ' : ''}
              {milestone ? 'A milestone. Look at that glow!' : 'Tomorrow is already decided.'}
            </T>
          </Animated.View>
          {reply ? (
            <Animated.View entering={FadeInDown.duration(500)} style={{ alignSelf: 'stretch' }}>
              <Card style={styles.reply}>
                <View style={{ flexDirection: 'row', gap: 12 }}>
                  <Diya source={img.content} size={40} lit={false} />
                  <View style={{ flex: 1 }}>
                    <T style={styles.lau}>Lau</T>
                    <T v="body" style={{ marginTop: 2, fontSize: 14.5, lineHeight: 21 }}>
                      {reply.reply}
                    </T>
                    <T v="caption" style={{ marginTop: 8, color: C.flame }}>
                      Tomorrow night: {reply.question}
                    </T>
                  </View>
                </View>
              </Card>
            </Animated.View>
          ) : null}
          {t.tomorrowPlan.length ? (
            <Animated.View entering={FadeInDown.delay(550).duration(500)} style={{ alignSelf: 'stretch' }}>
              <Card style={{ marginTop: 12 }}>
                <T v="label" style={{ marginBottom: 8 }}>
                  Tomorrow
                </T>
                {t.tomorrowPlan.map((x) => (
                  <View key={x.id} style={styles.row}>
                    <T style={styles.time}>{minuteLabel(x.startMinute)}</T>
                    <T style={styles.title} numberOfLines={1}>
                      {x.title}
                    </T>
                  </View>
                ))}
                {first ? (
                  <T v="caption" style={{ marginTop: 8 }}>
                    You’ll get a gentle nudge at {minuteLabel(first.startMinute)}.
                  </T>
                ) : null}
              </Card>
            </Animated.View>
          ) : null}
        </View>

        <Animated.View entering={FadeInDown.delay(700).duration(500)} style={{ gap: 12 }}>
          {app && appLabel ? (
            <Button title={`Open ${appLabel}`} onPress={() => native?.openApp(app) || router.dismissTo('/')} />
          ) : (
            <Button title="Done" onPress={() => router.dismissTo('/')} />
          )}
          <Button kind="soft" title="Share my streak" icon={<Ionicons name="share-social" size={18} color={C.text} />} onPress={share} />
        </Animated.View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.night },
  wrap: { flex: 1, width: '100%', maxWidth: MAX_W, alignSelf: 'center', paddingHorizontal: 24 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  big: { fontFamily: F.display, fontSize: 42, lineHeight: 50, color: C.text, marginVertical: 2 },
  row: { flexDirection: 'row', gap: 14, paddingVertical: 6 },
  reply: { marginTop: 18, padding: 14, borderColor: 'rgba(255,178,44,0.25)', backgroundColor: 'rgba(255,178,44,0.06)' },
  lau: { fontFamily: F.bold, fontSize: 13, color: C.flame },
  time: { fontFamily: F.semibold, fontSize: 14, color: C.flame, width: 72 },
  title: { fontFamily: F.medium, fontSize: 15, color: C.text, flex: 1 },
});
