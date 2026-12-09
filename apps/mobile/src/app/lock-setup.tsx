import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AppState, Platform, Pressable, ScrollView, StyleSheet, Switch, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { EMERGENCY_PER_WEEK, minuteLabel } from '@diya/core';

import { Backdrop, Button, Card, T } from '@/components/ui';
import { haptic } from '@/lib/device';
import { lockStatus, lockSupported, native } from '@/lib/lock';
import { useStore, type LockedApp } from '@/lib/store';
import { C, F, MAX_W } from '@/theme';

const POPULAR = ['com.instagram.android', 'com.google.android.youtube', 'com.facebook.katana', 'com.twitter.android', 'com.snapchat.android', 'com.reddit.frontpage', 'com.zhiliaoapp.musically', 'in.mohalla.sharechat'];
const NIGHT_TIMES = [21 * 60, 21 * 60 + 30, 22 * 60, 22 * 60 + 30, 23 * 60];

// Shown in previews (web / Expo Go) so the screen can be designed and reviewed.
const PREVIEW_APPS: LockedApp[] = [
  { package: 'com.instagram.android', label: 'Instagram' },
  { package: 'com.google.android.youtube', label: 'YouTube' },
  { package: 'com.facebook.katana', label: 'Facebook' },
  { package: 'com.twitter.android', label: 'X' },
  { package: 'com.snapchat.android', label: 'Snapchat' },
  { package: 'com.whatsapp', label: 'WhatsApp' },
  { package: 'com.netflix.mediaclient', label: 'Netflix' },
];

export default function LockSetup() {
  const insets = useSafeAreaInsets();
  const lock = useStore((s) => s.lock);
  const setLock = useStore((s) => s.setLock);
  const [serviceOn, setServiceOn] = useState(false);
  const [apps, setApps] = useState<LockedApp[]>(lockSupported ? [] : PREVIEW_APPS);
  const [q, setQ] = useState('');
  const testUntil = useStore((s) => s.lockTestUntil);
  const startLockTest = useStore((s) => s.startLockTest);
  const endLockTest = useStore((s) => s.endLockTest);
  const [, tick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 5000);
    return () => clearInterval(id);
  }, []);
  const testing = Date.now() < testUntil;

  const refresh = useCallback(() => {
    if (lockSupported) setServiceOn(!!native?.isServiceEnabled());
  }, []);
  useFocusEffect(refresh);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => s === 'active' && refresh());
    return () => sub.remove();
  }, [refresh]);
  useEffect(() => {
    if (!lockSupported) return;
    native!
      .getInstalledApps()
      .then((list) => {
        const sorted = [...list].sort((a, b) => Number(POPULAR.includes(b.package)) - Number(POPULAR.includes(a.package)));
        setApps(sorted);
      })
      .catch(() => {});
  }, []);

  const chosen = useMemo(() => new Set(lock.apps.map((a) => a.package)), [lock.apps]);
  const shown = apps.filter((a) => a.label.toLowerCase().includes(q.toLowerCase()));
  const toggleApp = (a: LockedApp) => {
    haptic.tap();
    setLock({ apps: chosen.has(a.package) ? lock.apps.filter((x) => x.package !== a.package) : [...lock.apps, { package: a.package, label: a.label }] });
  };

  const ready = (lockSupported ? serviceOn : true) && lock.apps.length > 0;
  const status = lockStatus(serviceOn);
  const canTest = lockSupported && serviceOn && lock.apps.length > 0;

  return (
    <View style={styles.root}>
      <Backdrop />
      <ScrollView contentContainerStyle={[styles.body, { paddingTop: insets.top + 10, paddingBottom: insets.bottom + 30 }]} keyboardShouldPersistTaps="handled">
        <Pressable onPress={() => router.back()} hitSlop={12} accessibilityLabel="Close">
          <Ionicons name="close" size={26} color={C.muted} />
        </Pressable>
        <T v="display" style={{ marginTop: 12 }}>
          Diya Lock
        </T>
        <T v="body" style={{ color: C.muted, marginTop: 6 }}>
          Your chosen apps rest at night until you light your diya, and each morning until you read your plan.
        </T>

        {Platform.OS === 'android' ? (
          <Card style={[styles.note, { borderWidth: 1, borderColor: status.ok ? 'rgba(110,231,183,0.35)' : 'rgba(255,178,44,0.35)' }]}>
            <Ionicons name={status.ok ? 'checkmark-circle' : 'alert-circle'} size={18} color={status.ok ? C.success : C.flame} />
            <View style={{ flex: 1 }}>
              <T style={{ fontFamily: F.semibold, fontSize: 14, color: C.text }}>Status</T>
              <T v="caption" style={{ marginTop: 2, lineHeight: 19 }}>
                {status.text}
              </T>
            </View>
          </Card>
        ) : null}

        {Platform.OS === 'ios' ? <IosNote /> : null}
        {Platform.OS !== 'ios' && !lockSupported ? (
          <Card style={styles.note}>
            <Ionicons name="information-circle" size={18} color={C.flame} />
            <T v="caption" style={{ flex: 1 }}>
              Preview mode. The real lock runs in the Android app build (it needs a native permission that Expo Go and the web can’t use).
            </T>
          </Card>
        ) : null}

        {/* Step 1: permission (Play Store "prominent disclosure") */}
        {Platform.OS === 'android' ? (
          <>
            <T v="label" style={styles.section}>
              1 · Permission
            </T>
            <Card>
              <View style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start' }}>
                <View style={styles.icon}>
                  <Ionicons name="shield-checkmark" size={20} color={C.flame} />
                </View>
                <View style={{ flex: 1 }}>
                  <T v="h2" style={{ fontSize: 15 }}>
                    Diya uses Android’s Accessibility service
                  </T>
                  <T v="caption" style={{ marginTop: 4, lineHeight: 19 }}>
                    Only to notice when one of the apps you picked is opened, so Diya can show its screen first. Diya doesn’t read anything on your screen, doesn’t
                    collect personal data and sends nothing anywhere.
                  </T>
                </View>
              </View>
              {serviceOn ? (
                <View style={styles.okRow}>
                  <Ionicons name="checkmark-circle" size={18} color={C.success} />
                  <T style={{ fontFamily: F.semibold, color: C.success, fontSize: 14 }}>Diya Lock is on</T>
                </View>
              ) : (
                <Button
                  kind="soft"
                  title="Agree & turn on Diya Lock"
                  onPress={() => native?.openAccessibilitySettings()}
                  disabled={!lockSupported}
                  style={{ marginTop: 14 }}
                />
              )}
            </Card>
          </>
        ) : null}

        {/* Step 2: schedule */}
        <T v="label" style={styles.section}>
          {Platform.OS === 'android' ? '2 · ' : ''}When
        </T>
        <Card>
          <T v="h2" style={{ fontSize: 15 }}>
            Lock apps at night from
          </T>
          <View style={styles.chips}>
            {NIGHT_TIMES.map((m) => {
              const on = lock.nightMinute === m;
              return (
                <Pressable key={m} onPress={() => setLock({ nightMinute: m })} style={[styles.chip, on && styles.chipOn]}>
                  <T style={[styles.chipTxt, on && styles.chipTxtOn]}>{minuteLabel(m)}</T>
                </Pressable>
              );
            })}
          </View>
          <T v="caption" style={{ marginTop: 8 }}>
            They unlock as soon as tonight’s ritual is done.
          </T>
          <View style={styles.switchRow}>
            <View style={{ flex: 1 }}>
              <T v="h2" style={{ fontSize: 15 }}>
                Morning note
              </T>
              <T v="caption" style={{ marginTop: 2 }}>
                Read last night’s plan before your first scroll
              </T>
            </View>
            <Switch value={lock.morningGate} onValueChange={(v) => setLock({ morningGate: v })} trackColor={{ true: C.flame, false: 'rgba(255,255,255,0.15)' }} thumbColor="#fff" />
          </View>
        </Card>

        {/* Step 3: apps */}
        <T v="label" style={styles.section}>
          {Platform.OS === 'android' ? '3 · ' : ''}Apps to lock ({lock.apps.length})
        </T>
        {Platform.OS !== 'ios' ? (
          <Card style={{ padding: 8 }}>
            <View style={styles.search}>
              <Ionicons name="search" size={16} color={C.dim} />
              <TextInput value={q} onChangeText={setQ} placeholder="Search apps" placeholderTextColor={C.dim} style={styles.searchInput} />
            </View>
            {shown.slice(0, 60).map((a) => {
              const on = chosen.has(a.package);
              return (
                <Pressable key={a.package} onPress={() => toggleApp(a)} style={styles.appRow}>
                  {a.icon ? (
                    <Image source={{ uri: `data:image/png;base64,${a.icon}` }} style={styles.appIcon} />
                  ) : (
                    <View style={[styles.appIcon, styles.appIconFallback]}>
                      <T style={{ fontFamily: F.bold, color: C.text }}>{a.label[0]}</T>
                    </View>
                  )}
                  <T style={styles.appLabel}>{a.label}</T>
                  <View style={[styles.box, on && styles.boxOn]}>{on ? <Ionicons name="checkmark" size={15} color="#2A1606" /> : null}</View>
                </Pressable>
              );
            })}
          </Card>
        ) : null}

        {Platform.OS === 'android' ? (
          <>
            <T v="label" style={styles.section}>
              Try it now
            </T>
            <Card>
              <T v="caption" style={{ lineHeight: 19 }}>
                Locks your chosen apps for 2 minutes, even in the daytime. Tap the button, go to your home screen and open one of them: Diya should appear first.
              </T>
              <Button
                kind={testing ? 'ghost' : 'soft'}
                title={testing ? 'Stop the test' : 'Test the lock (2 min)'}
                icon={<Ionicons name={testing ? 'stop-circle-outline' : 'play-circle-outline'} size={19} color={C.flame} />}
                disabled={!canTest}
                onPress={() => {
                  haptic.tap();
                  testing ? endLockTest() : startLockTest(2);
                }}
                style={{ marginTop: 14 }}
              />
            </Card>
          </>
        ) : null}

        <Card style={[styles.note, { marginTop: 18 }]}>
          <Ionicons name="heart" size={16} color={C.flame} />
          <T v="caption" style={{ flex: 1 }}>
            Never trapped: {EMERGENCY_PER_WEEK} emergency unlocks every week, and you can turn Diya Lock off any time.
          </T>
        </Card>

        <View style={styles.switchRow}>
          <T v="h2" style={{ flex: 1 }}>
            Diya Lock {lock.enabled ? 'on' : 'off'}
          </T>
          <Switch
            value={lock.enabled}
            onValueChange={(v) => setLock({ enabled: v })}
            disabled={!ready && !lock.enabled}
            trackColor={{ true: C.flame, false: 'rgba(255,255,255,0.15)' }}
            thumbColor="#fff"
          />
        </View>
        <Button
          title={lock.enabled ? 'Done' : 'Turn on Diya Lock'}
          disabled={!ready}
          onPress={() => {
            setLock({ enabled: true });
            router.back();
          }}
          style={{ marginTop: 8 }}
        />
      </ScrollView>
    </View>
  );
}

function IosNote() {
  return (
    <Card style={{ marginTop: 18 }}>
      <T v="h2" style={{ fontSize: 15 }}>
        On iPhone (for now)
      </T>
      <T v="caption" style={{ marginTop: 6, lineHeight: 19 }}>
        Apple’s Screen Time lock needs Apple’s approval for Diya (in progress). Until then, set this 1-minute Shortcut so Instagram opens Diya first:
      </T>
      {[
        'Open the Shortcuts app → Automation → New Automation',
        'Choose “App” → pick Instagram (and others) → “Is Opened” → Run Immediately',
        'Add action “Open App” → choose Diya',
      ].map((s, i) => (
        <View key={i} style={{ flexDirection: 'row', gap: 10, marginTop: 10 }}>
          <T style={{ fontFamily: F.bold, color: C.flame, width: 16 }}>{i + 1}</T>
          <T v="caption" style={{ flex: 1, color: C.text }}>
            {s}
          </T>
        </View>
      ))}
    </Card>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.night },
  body: { paddingHorizontal: 20, width: '100%', maxWidth: MAX_W, alignSelf: 'center' },
  section: { marginTop: 24, marginBottom: 10 },
  note: { marginTop: 16, flexDirection: 'row', gap: 10, alignItems: 'flex-start', padding: 14 },
  icon: { width: 40, height: 40, borderRadius: 13, backgroundColor: 'rgba(255,178,44,0.1)', alignItems: 'center', justifyContent: 'center' },
  okRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 14 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  chip: { paddingHorizontal: 14, paddingVertical: 9, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.06)' },
  chipOn: { backgroundColor: C.flame },
  chipTxt: { fontFamily: F.medium, fontSize: 13, color: C.muted },
  chipTxtOn: { color: '#2A1606', fontFamily: F.bold },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 18 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, height: 44, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.05)', marginBottom: 4 },
  searchInput: { flex: 1, minWidth: 0, color: C.text, fontFamily: F.regular, fontSize: 14, outlineStyle: 'none' as never },
  appRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 8, paddingVertical: 10 },
  appIcon: { width: 36, height: 36, borderRadius: 10 },
  appIconFallback: { backgroundColor: 'rgba(255,255,255,0.08)', alignItems: 'center', justifyContent: 'center' },
  appLabel: { flex: 1, fontFamily: F.medium, fontSize: 15, color: C.text },
  box: { width: 24, height: 24, borderRadius: 7, borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.3)', alignItems: 'center', justifyContent: 'center' },
  boxOn: { backgroundColor: C.flame, borderColor: C.flame },
});
