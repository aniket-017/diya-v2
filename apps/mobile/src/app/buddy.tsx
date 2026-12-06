import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable } from 'react-native';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { addDays, parseDay } from '@diya/core';

import { Diya } from '@/components/diya';
import { Button, Card, Pill, Screen, T } from '@/components/ui';
import { api } from '@/lib/api';
import { img } from '@/lib/assets';
import { useBuddy } from '@/lib/derived';
import { useStore } from '@/lib/store';
import { C, F } from '@/theme';

export default function Buddy() {
  const t = useBuddy();
  const pair = useStore((s) => s.pair);
  const demo = useStore((s) => s.demo);
  const useRefill = useStore((s) => s.useRefill);
  const friendLitToday = useStore((s) => s.friendLitToday);
  const [nudged, setNudged] = useState(false);
  const setPair = useStore((s) => s.setPair);

  // Pull the latest buddy status from the server (offline/demo: keep local)
  useEffect(() => {
    if (!api.enabled() || demo) return;
    api
      .fetchPair()
      .then((p) =>
        setPair(p ? { id: p.id, friend: { id: p.friend.id, name: p.friend.name, litDays: p.friendDays }, refills: p.refills, createdAt: Date.now() } : null),
      )
      .catch(() => {});
  }, [demo, setPair]);

  if (!pair) {
    return (
      <Screen>
        <CloseBtn />
        <T v="display">Accountability buddy</T>
        <View style={{ alignItems: 'center', marginTop: 24 }}>
          <Diya source={img.jodi} size={240} />
          <T v="title" style={{ textAlign: 'center', marginTop: 20 }}>
            Optional: a buddy who keeps you honest
          </T>
          <T v="body" style={{ color: C.muted, textAlign: 'center', marginTop: 10, maxWidth: 320 }}>
            You both see only whether the other lit their diya tonight. Never your words, never your plans.
          </T>
        </View>
        <View style={{ gap: 12, marginTop: 28 }}>
          <Button title="Invite my best friend" icon={<Ionicons name="paper-plane" size={18} color="#2A1606" />} onPress={() => router.push('/invite')} />
        </View>
      </Screen>
    );
  }

  // last 7 days, both diyas
  const days = Array.from({ length: 7 }, (_, i) => addDays(t.today, i - 6));
  const nudge = async () => {
    setNudged(true);
    await api.nudge(pair.id).catch(() => {});
    if (demo) setTimeout(friendLitToday, 2500);
  };

  return (
    <Screen>
      <CloseBtn />
      <T v="display">
        You & <T v="display" style={{ fontFamily: F.displayItalic, color: C.flame }}>{pair.friend.name}</T>
      </T>

      <View style={{ alignItems: 'center', marginTop: 12 }}>
        <Diya source={img.jodi} size={220} lit={t.status === 'both'} />
        <T style={styles.big}>{t.streak}</T>
        <T v="caption" style={{ marginTop: -4 }}>
          days kept lit together
        </T>
      </View>

      <Card style={{ marginTop: 22 }}>
        <T v="label" style={{ marginBottom: 12 }}>
          This week
        </T>
        {[
          { who: 'You', set: t.mine },
          { who: pair.friend.name, set: t.theirs },
        ].map((row) => (
          <View key={row.who} style={styles.weekRow}>
            <T style={styles.who} numberOfLines={1}>
              {row.who}
            </T>
            {days.map((d) => {
              const on = row.set.has(d);
              const isToday = d === t.today;
              return (
                <View key={d} style={styles.wcell}>
                  <View style={[styles.dot, on ? styles.dotOn : isToday ? styles.dotToday : null]}>
                    {on ? <Ionicons name="flame" size={13} color="#2A1606" /> : null}
                  </View>
                </View>
              );
            })}
          </View>
        ))}
        <View style={[styles.weekRow, { marginTop: 2 }]}>
          <View style={{ width: 64 }} />
          {days.map((d) => (
            <View key={d} style={styles.wcell}>
              <T v="caption" style={{ fontSize: 11, color: d === t.today ? C.text : C.dim }}>
                {parseDay(d).toLocaleDateString(undefined, { weekday: 'narrow' })}
              </T>
            </View>
          ))}
        </View>
      </Card>

      {t.status === 'you' ? (
        <Card style={styles.action}>
          <View style={{ flex: 1 }}>
            <T v="h2">{pair.friend.name} hasn’t lit up yet</T>
            <T v="caption" style={{ marginTop: 3 }}>
              {nudged ? 'Nudge sent. Fingers crossed! 🤞' : 'Send a gentle nudge.'}
            </T>
          </View>
          {!nudged ? <Button title="Nudge" onPress={nudge} style={{ width: 110 }} /> : null}
        </Card>
      ) : t.status === 'both' ? (
        <View style={{ marginTop: 16 }}>
          <Pill tone="success">Both diyas are lit tonight ✨</Pill>
        </View>
      ) : null}

      <Card style={[styles.action, { marginTop: 12 }]}>
        <View style={styles.oil}>
          <Ionicons name="water" size={20} color={C.flame} />
        </View>
        <View style={{ flex: 1 }}>
          <T v="h2">Oil refill</T>
          <T v="caption" style={{ marginTop: 3 }}>
            {t.refill.ok
              ? 'Missed yesterday? Save your streak (1 per week).'
              : t.refill.reason === 'Refill already used this week.'
                ? 'Used this week. A new one comes on Monday.'
                : 'Saved for a rainy day. You get 1 each week.'}
          </T>
        </View>
        {t.refill.ok ? <Button kind="soft" title="Use" onPress={() => {
              useRefill(t.refill.day);
              api.useRefill(pair.id, t.refill.day).catch(() => {});
            }} style={{ width: 90 }} /> : null}
      </Card>

      <T v="caption" style={{ textAlign: 'center', marginTop: 22 }}>
        🔒 {pair.friend.name} can never read your diary, only see your flame.
      </T>
    </Screen>
  );
}

const styles = StyleSheet.create({
  big: { fontFamily: F.display, fontSize: 56, lineHeight: 62, color: C.flame, marginTop: 8 },
  weekRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 10 },
  who: { width: 64, fontFamily: F.medium, fontSize: 13, color: C.text },
  wcell: { flex: 1, alignItems: 'center' },
  dot: { width: 28, height: 28, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.06)', alignItems: 'center', justifyContent: 'center' },
  dotOn: { backgroundColor: C.flame },
  dotToday: { borderWidth: 1.5, borderStyle: 'dashed', borderColor: 'rgba(255,178,44,0.6)', backgroundColor: 'transparent' },
  action: { marginTop: 16, flexDirection: 'row', alignItems: 'center', gap: 14 },
  oil: { width: 44, height: 44, borderRadius: 14, backgroundColor: 'rgba(255,178,44,0.1)', alignItems: 'center', justifyContent: 'center' },
});

function CloseBtn() {
  return (
    <Pressable onPress={() => router.back()} hitSlop={12} accessibilityLabel="Close" style={{ marginBottom: 12 }}>
      <Ionicons name="close" size={26} color={C.muted} />
    </Pressable>
  );
}
