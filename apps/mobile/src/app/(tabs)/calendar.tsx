import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { useMemo, useState } from 'react';
import { router } from 'expo-router';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { byTime, dayKey, entryPhotos, minuteLabel, monthGrid, parseDay, type DayKey, type Entry, type Mood } from '@diya/core';

import { Button, Card, Screen, T } from '@/components/ui';
import { moodImg } from '@/lib/assets';
import { DayNotes } from '@/components/day-notes';
import { DiaryPage } from '@/components/diary-page';
import { MoodPicker } from '@/components/mood-picker';
import { VoiceButton } from '@/components/voice-button';
import { haptic } from '@/lib/device';
import { deletePhoto } from '@/lib/photos';
import { PhotoStrip } from '@/components/photo-strip';
import { useToday } from '@/lib/derived';
import { useStore } from '@/lib/store';
import { C, F, MAX_W, moodMeta } from '@/theme';

const WEEK = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

export default function Calendar() {
  const entries = useStore((s) => s.entries);
  const tasks = useStore((s) => s.tasks);
  const t = useToday();
  const [view, setView] = useState<'calendar' | 'moments'>('calendar');
  // every photo is its own moment, newest day first
  const moments = useMemo(
    () =>
      entries
        .flatMap((e) => entryPhotos(e).map((uri, i) => ({ e, uri, key: `${e.id}-${i}` })))
        .sort((a, b) => (a.e.day < b.e.day ? 1 : a.e.day > b.e.day ? -1 : 0)),
    [entries],
  );
  // explicit tile size: percentage widths can collapse to 0 inside a scroll view on Android
  const { width: winW } = useWindowDimensions();
  const tileW = Math.floor((Math.min(winW, MAX_W) - 40 - 12) / 3);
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
        {moments.length ? ` · ${moments.length} ${moments.length === 1 ? 'photo' : 'photos'}` : ''}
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
            {moments.map(({ e, uri, key }) => (
              <Pressable key={key} onPress={() => openDay(e.day)} style={[styles.tile, { width: tileW, height: Math.round(tileW * 1.25) }]} accessibilityLabel={`Open ${e.day}`}>
                <Image source={{ uri }} style={{ width: tileW, height: Math.round(tileW * 1.25) }} contentFit="cover" transition={150} />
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
              Add photos of your day during tonight’s ritual, or on any day here. They stay only on this phone.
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
                      {es && entryPhotos(es[0]).length ? (
                        <Image source={{ uri: entryPhotos(es[0])[0] }} style={styles.cellPhoto} contentFit="cover" />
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
          <PageEditor key={sel} day={sel} today={t.today} entry={selEntries[0]} />
          <View style={{ marginTop: 4, marginBottom: 14 }}>
            <DayNotes day={sel} emptyHint={false} />
          </View>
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

/** A day's diary page: read it, or tap Edit to change the words and mood (any past day, even a missed one). */
function PageEditor({ day, today, entry }: { day: DayKey; today: DayKey; entry?: Entry }) {
  const saveEntry = useStore((s) => s.saveEntry);
  const addEntryPhotos = useStore((s) => s.addEntryPhotos);
  const removeEntryPhoto = useStore((s) => s.removeEntryPhoto);
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(entry?.text ?? '');
  const [mood, setMood] = useState<Mood | null>(entry?.mood ?? null);
  const [partial, setPartial] = useState('');
  const future = day > today;

  if (future) {
    return (
      <Card style={{ alignItems: 'center', paddingVertical: 26 }}>
        <T v="caption">This day hasn’t come yet.</T>
      </Card>
    );
  }
  if (editing || !entry) {
    if (!editing && !entry) {
      return (
        <Card style={{ alignItems: 'center', paddingVertical: 24 }}>
          <T v="body" style={{ color: C.muted, textAlign: 'center' }}>
            {day === today ? 'Today’s page is still blank.' : 'No page for this day yet.'}
          </T>
          <Button
            kind="soft"
            title={day === today ? 'Write today’s page' : 'Write this page now'}
            icon={<Ionicons name="create-outline" size={18} color={C.text} />}
            onPress={() => setEditing(true)}
            style={{ marginTop: 14, alignSelf: 'stretch' }}
          />
        </Card>
      );
    }
    const save = () => {
      haptic.success();
      saveEntry(day, { text, mood: mood ?? 3 });
      setEditing(false);
    };
    return (
      <View style={{ marginBottom: 14 }}>
        <MoodPicker value={mood} onChange={setMood} />
        <View style={{ marginTop: 12 }}>
          <DiaryPage day={day} mood={mood} text={text} photos={entry ? entryPhotos(entry) : []} editable onChangeText={setText} partial={partial} placeholder="What happened? How did it feel?" minLines={6} />
        </View>
        <View style={styles.editBar}>
          <VoiceButton size={44} onPartial={setPartial} onText={(said) => setText((v) => (v.trim() ? `${v.trim()} ${said}` : said))} />
          <View style={{ flex: 1 }} />
          <Button
            kind="ghost"
            title="Cancel"
            onPress={() => {
              setText(entry?.text ?? '');
              setMood(entry?.mood ?? null);
              setEditing(false);
            }}
            style={{ paddingHorizontal: 18 }}
          />
          <Button title="Save page" disabled={!text.trim()} onPress={save} style={{ paddingHorizontal: 22 }} />
        </View>
      </View>
    );
  }
  return (
    <View style={{ marginBottom: 14 }}>
      <DiaryPage day={entry.day} mood={entry.mood} text={entry.text} photos={entryPhotos(entry)} minLines={4} />
      <View style={{ marginTop: 12 }}>
        <PhotoStrip
          photos={entryPhotos(entry)}
          onAdd={(u) => addEntryPhotos(entry.id, u)}
          onRemove={(u) => {
            deletePhoto(u);
            removeEntryPhoto(entry.id, u);
          }}
        />
      </View>
      <View style={styles.pageActions}>
        <Pressable
          onPress={() => {
            haptic.tap();
            setText(entry.text);
            setMood(entry.mood);
            setEditing(true);
          }}
          style={styles.pageBtn}
          hitSlop={6}
        >
          <Ionicons name="create-outline" size={15} color={C.flame} />
          <T style={styles.pageBtnTxt}>Edit page</T>
        </Pressable>
        <Pressable onPress={() => router.push({ pathname: '/print', params: { day: entry.day } })} style={styles.pageBtn} hitSlop={6}>
          <Ionicons name="print-outline" size={15} color={C.flame} />
          <T style={styles.pageBtnTxt}>Print</T>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  editBar: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12 },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, paddingHorizontal: 4 },
  nav: { width: 34, height: 34, borderRadius: 17, backgroundColor: 'rgba(255,255,255,0.06)', alignItems: 'center', justifyContent: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: `${100 / 7}%`, aspectRatio: 1, alignItems: 'center', justifyContent: 'center' },
  day: { width: '88%', height: '88%', borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  daySel: { backgroundColor: 'rgba(255,178,44,0.16)', borderWidth: 1, borderColor: 'rgba(255,178,44,0.6)' },
  dayToday: { borderWidth: 1, borderColor: 'rgba(255,255,255,0.25)' },
  num: { fontFamily: F.medium, fontSize: 14, color: C.muted },
  cellPhoto: { width: '86%', height: '86%', borderRadius: 10 },
  pageActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 10 },
  pageBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, backgroundColor: 'rgba(255,178,44,0.1)' },
  pageBtnTxt: { fontFamily: F.semibold, fontSize: 12.5, color: C.flame },
  bigPhoto: { width: '100%', aspectRatio: 4 / 5, borderRadius: 16, marginBottom: 14 },
  addPhoto: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 10, alignSelf: 'flex-start' },
  seg: { flexDirection: 'row', gap: 6, marginTop: 16, padding: 4, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.05)', alignSelf: 'flex-start' },
  segBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, paddingVertical: 7, borderRadius: 999 },
  segOn: { backgroundColor: C.flame },
  segTxt: { fontFamily: F.semibold, fontSize: 13, color: C.muted },
  wall: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 16 },
  tile: { borderRadius: 14, overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.05)' },
  tileFoot: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 8, paddingVertical: 5, backgroundColor: 'rgba(17,14,36,0.55)' },
  tileTxt: { fontFamily: F.semibold, fontSize: 11.5, color: '#fff' },
});
