import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { useMemo, useState } from 'react';
import { Alert, Platform, Pressable, StyleSheet, View } from 'react-native';
import { byTime, dayKey, minuteLabel, monthGrid, parseDay, type DayKey } from '@diya/core';

import { Card, Screen, T } from '@/components/ui';
import { moodImg } from '@/lib/assets';
import { haptic } from '@/lib/device';
import { deletePhoto, pickPhoto } from '@/lib/photos';
import { useToday } from '@/lib/derived';
import { useStore } from '@/lib/store';
import { C, F, moodMeta } from '@/theme';

const WEEK = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

export default function Calendar() {
  const entries = useStore((s) => s.entries);
  const tasks = useStore((s) => s.tasks);
  const setEntryPhoto = useStore((s) => s.setEntryPhoto);
  const t = useToday();
  const [view, setView] = useState<'calendar' | 'moments'>('calendar');
  const moments = useMemo(() => entries.filter((e) => e.photo).sort((a, b) => (a.day < b.day ? 1 : -1)), [entries]);
  const photoFor = (entryId: string, old?: string) => {
    const go = async (src: 'camera' | 'library') => {
      const uri = await pickPhoto(src);
      if (!uri) return;
      haptic.success();
      deletePhoto(old);
      setEntryPhoto(entryId, uri);
    };
    if (Platform.OS === 'web') return go('library');
    Alert.alert(old ? 'Change photo' : 'Add a photo', 'Photos stay on this phone.', [
      { text: 'Take a photo', onPress: () => go('camera') },
      { text: 'Choose from gallery', onPress: () => go('library') },
      ...(old
        ? [
            {
              text: 'Remove photo',
              style: 'destructive' as const,
              onPress: () => {
                deletePhoto(old);
                setEntryPhoto(entryId, undefined);
              },
            },
          ]
        : []),
      { text: 'Cancel', style: 'cancel' as const },
    ]);
  };
  const openDay = (d: DayKey) => {
    const dt = parseDay(d);
    setYm({ y: dt.getFullYear(), m: dt.getMonth() });
    setSel(d);
    setView('calendar');
  };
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
        {moments.length ? ` · ${moments.length} ${moments.length === 1 ? 'moment' : 'moments'}` : ''}
      </T>

      <View style={styles.seg}>
        {(['calendar', 'moments'] as const).map((v) => (
          <Pressable
            key={v}
            onPress={() => {
              haptic.tap();
              setView(v);
            }}
            style={[styles.segBtn, view === v && styles.segOn]}
          >
            <Ionicons name={v === 'calendar' ? 'calendar-outline' : 'images-outline'} size={15} color={view === v ? '#2A1606' : C.muted} />
            <T style={[styles.segTxt, view === v && { color: '#2A1606' }]}>{v === 'calendar' ? 'Calendar' : 'Moments'}</T>
          </Pressable>
        ))}
      </View>

      {view === 'moments' ? (
        moments.length ? (
          <View style={styles.wall}>
            {moments.map((e) => (
              <Pressable key={e.id} onPress={() => openDay(e.day)} style={styles.tile} accessibilityLabel={`Open ${e.day}`}>
                <Image source={{ uri: e.photo }} style={StyleSheet.absoluteFill} contentFit="cover" />
                <View style={styles.tileFoot}>
                  <T style={styles.tileTxt}>{parseDay(e.day).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</T>
                </View>
              </Pressable>
            ))}
          </View>
        ) : (
          <Card style={{ alignItems: 'center', paddingVertical: 30, marginTop: 16 }}>
            <Ionicons name="images-outline" size={30} color={C.flame} />
            <T v="h2" style={{ marginTop: 10, fontSize: 16 }}>
              Your moments live here
            </T>
            <T v="caption" style={{ textAlign: 'center', marginTop: 4, maxWidth: 260 }}>
              Add a photo of your day during tonight’s ritual. It stays only on this phone.
            </T>
          </Card>
        )
      ) : (
        <>
          <Card style={{ marginTop: 16, padding: 14 }}>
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
                      {es?.[0].photo ? (
                        <Image source={{ uri: es[0].photo }} style={styles.cellPhoto} contentFit="cover" />
                      ) : es ? (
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
              <Card key={e.id} style={{ marginBottom: 10 }}>
                {e.photo ? (
                  <Pressable onPress={() => photoFor(e.id, e.photo)} accessibilityLabel="Change photo">
                    <Image source={{ uri: e.photo }} style={styles.bigPhoto} contentFit="cover" />
                  </Pressable>
                ) : null}
                <View style={{ flexDirection: 'row', gap: 14 }}>
                  <Image source={moodImg[e.mood]} style={{ width: 40, height: 40 }} contentFit="contain" />
                  <View style={{ flex: 1 }}>
                    <T v="serif" style={{ fontSize: 17, lineHeight: 25 }}>
                      {e.text}
                    </T>
                    <T v="caption" style={{ marginTop: 6, color: moodMeta[e.mood].color }}>
                      {moodMeta[e.mood].label} · {new Date(e.createdAt).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}
                    </T>
                    {!e.photo ? (
                      <Pressable onPress={() => photoFor(e.id)} style={styles.addPhoto} hitSlop={6}>
                        <Ionicons name="camera-outline" size={14} color={C.flame} />
                        <T style={{ fontFamily: F.semibold, fontSize: 12.5, color: C.flame }}>Add a photo</T>
                      </Pressable>
                    ) : null}
                  </View>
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
                  <T
                    style={{
                      fontFamily: F.medium,
                      fontSize: 14.5,
                      color: x.done ? C.muted : C.text,
                      flex: 1,
                      textDecorationLine: x.done ? 'line-through' : 'none',
                    }}
                  >
                    {x.title}
                  </T>
                  <T v="caption" style={{ fontSize: 12 }}>
                    {minuteLabel(x.startMinute)}
                  </T>
                </View>
              ))}
            </Card>
          ) : null}
        </>
      )}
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
  cellPhoto: { width: '86%', height: '86%', borderRadius: 10 },
  bigPhoto: { width: '100%', aspectRatio: 4 / 5, borderRadius: 16, marginBottom: 14 },
  addPhoto: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 10, alignSelf: 'flex-start' },
  seg: { flexDirection: 'row', gap: 6, marginTop: 16, padding: 4, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.05)', alignSelf: 'flex-start' },
  segBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, paddingVertical: 7, borderRadius: 999 },
  segOn: { backgroundColor: C.flame },
  segTxt: { fontFamily: F.semibold, fontSize: 13, color: C.muted },
  wall: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 16 },
  tile: { width: '32%', aspectRatio: 4 / 5, borderRadius: 14, overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.05)' },
  tileFoot: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 8, paddingVertical: 5, backgroundColor: 'rgba(17,14,36,0.55)' },
  tileTxt: { fontFamily: F.semibold, fontSize: 11.5, color: '#fff' },
});
