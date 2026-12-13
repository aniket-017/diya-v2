import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';

import { A11yDisclosure } from '@/components/a11y-disclosure';
import { Button, Card, T } from '@/components/ui';
import { img } from '@/lib/assets';
import { haptic } from '@/lib/device';
import { batteryState, lockSupported, native, type LockHealth, type LockStepKey } from '@/lib/lock';
import { useStore, type LockedApp } from '@/lib/store';
import { previewLock } from '@/lib/use-lock-health';
import { C, F } from '@/theme';

/** Apps people most often want to rest at night: pre-ticked if installed. */
export const POPULAR = [
  'com.instagram.android',
  'com.google.android.youtube',
  'com.facebook.katana',
  'com.snapchat.android',
  'com.twitter.android',
  'com.zhiliaoapp.musically',
  'com.reddit.frontpage',
  'in.mohalla.sharechat',
  'in.mohalla.video', // Moj
  'com.next.innovation.takatak', // MX TakaTak
  'com.netflix.mediaclient',
  'com.pinterest',
];

const MAKER_NAME: [RegExp, string][] = [
  [/xiaomi|redmi|poco/, 'Xiaomi'],
  [/oppo/, 'OPPO'],
  [/realme/, 'realme'],
  [/oneplus/, 'OnePlus'],
  [/vivo|iqoo/, 'vivo'],
  [/samsung/, 'Samsung'],
  [/huawei/, 'Huawei'],
  [/honor/, 'HONOR'],
  [/motorola/, 'Motorola'],
];

/**
 * Diya Lock setup, one calm step at a time: pick apps → allow → keep awake.
 * Every action is a single tap that opens the exact Android page, with a floating hint there.
 */
export function LockWizard({ health, apps, onSkip }: { health: LockHealth; apps: LockedApp[]; onSkip: () => void }) {
  const firstOpen = health.steps.find((s) => !s.done)?.key ?? 'battery';
  const [step, setStep] = useState<LockStepKey>(firstOpen);
  // follow progress: when a step completes (e.g. after coming back from Settings), move on
  useEffect(() => {
    const cur = health.steps.find((s) => s.key === step);
    if (cur?.done) setStep(firstOpen);
  }, [health.doneCount, firstOpen]); // eslint-disable-line react-hooks/exhaustive-deps

  const idx = health.steps.findIndex((s) => s.key === step);
  return (
    <View>
      <View style={styles.dots}>
        {health.steps.map((s, i) => (
          <Pressable key={s.key} onPress={() => setStep(s.key)} style={styles.dotWrap} hitSlop={6}>
            <View style={[styles.dot, s.done && styles.dotDone, i === idx && styles.dotNow]}>
              {s.done ? <Ionicons name="checkmark" size={13} color="#0E2A1F" /> : <T style={[styles.dotNum, i === idx && { color: '#2A1606' }]}>{i + 1}</T>}
            </View>
            <T style={[styles.dotLabel, i === idx && { color: C.text }]} numberOfLines={1}>
              {['Apps', 'Allow', 'Keep awake'][i]}
            </T>
          </Pressable>
        ))}
      </View>

      <Animated.View key={step} entering={FadeInDown.duration(260)}>
        {step === 'apps' ? <AppsStep apps={apps} onNext={() => setStep(health.steps[1].done ? 'battery' : 'permission')} /> : null}
        {step === 'permission' ? <PermissionStep health={health} /> : null}
        {step === 'battery' ? <BatteryStep /> : null}
      </Animated.View>

      <Pressable onPress={onSkip} style={styles.skip} hitSlop={8}>
        <T style={styles.skipTxt}>Settings & schedule</T>
      </Pressable>
    </View>
  );
}

/* ───────── 1 · apps ───────── */
function AppsStep({ apps, onNext }: { apps: LockedApp[]; onNext: () => void }) {
  const lock = useStore((s) => s.lock);
  const setLock = useStore((s) => s.setLock);
  const [more, setMore] = useState(false);
  const [q, setQ] = useState('');
  const chosen = useMemo(() => new Set(lock.apps.map((a) => a.package)), [lock.apps]);

  // first visit: tick the popular apps this phone has
  useEffect(() => {
    if (lock.apps.length || !apps.length) return;
    const pre = apps.filter((a) => POPULAR.includes(a.package)).slice(0, 6);
    if (pre.length) setLock({ apps: pre.map(({ package: p, label }) => ({ package: p, label })), enabled: true });
  }, [apps.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const toggle = (a: LockedApp) => {
    haptic.tap();
    const next = chosen.has(a.package) ? lock.apps.filter((x) => x.package !== a.package) : [...lock.apps, { package: a.package, label: a.label }];
    setLock(lock.apps.length === 0 && next.length > 0 ? { apps: next, enabled: true } : { apps: next });
  };
  const popular = apps.filter((a) => POPULAR.includes(a.package));
  const grid = (popular.length >= 3 ? popular : apps).slice(0, 9);
  const rest = apps.filter((a) => !grid.includes(a) && a.label.toLowerCase().includes(q.toLowerCase()));

  return (
    <Card style={styles.card}>
      <T v="title" style={styles.h}>
        Which apps should rest at night?
      </T>
      <T v="body" style={styles.p}>
        They stay closed after your lock time until you’ve spent a minute on your day. Everything else works as normal.
      </T>
      <View style={styles.grid}>
        {grid.map((a) => {
          const on = chosen.has(a.package);
          return (
            <Pressable key={a.package} onPress={() => toggle(a)} style={[styles.tile, on && styles.tileOn]} accessibilityState={{ checked: on }}>
              <AppIcon a={a} size={46} />
              <T style={styles.tileTxt} numberOfLines={1}>
                {a.label}
              </T>
              <View style={[styles.tick, on && styles.tickOn]}>{on ? <Ionicons name="checkmark" size={12} color="#2A1606" /> : null}</View>
            </Pressable>
          );
        })}
      </View>
      <Pressable onPress={() => setMore((m) => !m)} style={styles.more} hitSlop={6}>
        <T style={styles.moreTxt}>{more ? 'Fewer apps' : 'More apps'}</T>
        <Ionicons name={more ? 'chevron-up' : 'chevron-down'} size={16} color={C.flame} />
      </Pressable>
      {more ? (
        <View>
          <View style={styles.search}>
            <Ionicons name="search" size={16} color={C.dim} />
            <TextInput value={q} onChangeText={setQ} placeholder="Search apps" placeholderTextColor={C.dim} style={styles.searchInput} />
          </View>
          {rest.slice(0, 50).map((a) => {
            const on = chosen.has(a.package);
            return (
              <Pressable key={a.package} onPress={() => toggle(a)} style={styles.row}>
                <AppIcon a={a} size={34} />
                <T style={styles.rowTxt}>{a.label}</T>
                <View style={[styles.box, on && styles.boxOn]}>{on ? <Ionicons name="checkmark" size={14} color="#2A1606" /> : null}</View>
              </Pressable>
            );
          })}
        </View>
      ) : null}
      <Button
        title={lock.apps.length ? `Continue with ${lock.apps.length} ${lock.apps.length === 1 ? 'app' : 'apps'}` : 'Pick at least one app'}
        disabled={!lock.apps.length}
        onPress={() => {
          haptic.tap();
          setLock({ enabled: true });
          onNext();
        }}
        style={{ marginTop: 18 }}
      />
    </Card>
  );
}

/* ───────── 2 · allow ───────── */
function PermissionStep({ health }: { health: LockHealth }) {
  const [tried, setTried] = useState(false);
  const [disclose, setDisclose] = useState(false);
  const recordConsent = useStore((s) => s.setA11yConsent);
  // Every path to Android's Accessibility page goes through the disclosure first.
  const open = () => {
    haptic.tap();
    setDisclose(true);
  };
  const agree = () => {
    haptic.tap();
    recordConsent(Date.now());
    setDisclose(false);
    setTried(true);
    if (native?.openLockSettings) native.openLockSettings();
    else native?.openAccessibilitySettings();
  };
  const decline = () => setDisclose(false);
  const disclosure = <A11yDisclosure visible={disclose} onAgree={agree} onDecline={decline} />;

  if (health.paused) {
    return (
      <Card style={styles.card}>
        <T v="title" style={styles.h}>
          Your phone paused Diya Lock
        </T>
        <T v="body" style={styles.p}>
          It’s still allowed, but the battery saver stopped it. Switch it off and on again, then do step 3 so it doesn’t happen again.
        </T>
        <Button title="Switch Diya Lock back on" icon={<Ionicons name="refresh" size={18} color="#2A1606" />} onPress={open} style={{ marginTop: 18 }} />
        {disclosure}
      </Card>
    );
  }

  return (
    <Card style={styles.card}>
      <View style={{ alignItems: 'center' }}>
        <View style={styles.hero}>
          <Image source={img.lit} style={{ width: 92, height: 92 }} contentFit="contain" />
          <View style={styles.shield}>
            <Ionicons name="shield-checkmark" size={20} color="#0E2A1F" />
          </View>
        </View>
      </View>
      <T v="title" style={[styles.h, { textAlign: 'center' }]}>
        Let Diya keep watch at night
      </T>
      <T v="body" style={[styles.p, { textAlign: 'center' }]}>
        Diya Lock uses Android’s Accessibility permission for one thing only: noticing when an app you picked opens.
      </T>

      <View style={styles.trust}>
        <Trust icon="eye-off-outline" title="Only the app’s name" sub="Not what you see or type: no messages, photos or passwords." />
        <Trust icon="airplane-outline" title="Stays on your phone" sub="The lock works offline and sends nothing anywhere." />
        <Trust icon="hand-left-outline" title="You’re in control" sub="Turn it off any time, plus emergency unlocks every week." />
      </View>

      <View style={styles.heads}>
        <Ionicons name="information-circle" size={18} color="#9CC7FF" />
        <T v="caption" style={styles.headsTxt}>
          First you’ll see exactly what Diya uses and choose <T style={styles.b}>Agree</T> or <T style={styles.b}>No thanks</T>. If you agree, Android asks you to confirm too.
        </T>
      </View>

      <Button title={tried ? 'Open it again' : 'Continue'} icon={<Ionicons name="lock-closed" size={18} color="#2A1606" />} onPress={open} disabled={!lockSupported && !previewLock} style={{ marginTop: 16 }} />
      {disclosure}

      {tried && !health.serviceOn ? (
        <Animated.View entering={FadeIn.duration(250)} style={styles.fix}>
          <T style={styles.fixH}>Saw “App restricted” or “Access denied”?</T>
          <T v="caption" style={{ marginTop: 4, lineHeight: 19 }}>
            Android does this for apps installed from a file instead of the Play Store. One tap fixes it, then tap “Open it again”.
          </T>
          <Button
            kind="soft"
            title="Fix it"
            icon={<Ionicons name="construct-outline" size={17} color={C.text} />}
            onPress={() => {
              haptic.tap();
              native?.openRestrictedFix ? native.openRestrictedFix() : native?.openAppDetails?.();
            }}
            style={{ marginTop: 12 }}
          />
        </Animated.View>
      ) : null}
    </Card>
  );
}

/* ───────── 3 · keep awake ───────── */
function BatteryStep() {
  const setMakerOk = useStore((s) => s.setMakerBatteryOk);
  const makerOk = useStore((s) => s.makerBatteryOk);
  const [openedMaker, setOpenedMaker] = useState(false);
  const bat = batteryState();
  const maker = native?.manufacturer?.() ?? '';
  const makerName = MAKER_NAME.find(([re]) => re.test(maker))?.[1] ?? 'Your phone';
  const autostart = /xiaomi|redmi|poco|oppo|realme|oneplus|vivo|iqoo/.test(maker);

  return (
    <Card style={styles.card}>
      <T v="title" style={styles.h}>
        Keep Diya awake at night
      </T>
      <T v="body" style={styles.p}>
        Phones put apps to sleep to save battery, and that can stop the lock. Diya barely uses any: it only wakes up when you open an app.
      </T>

      <BatRow
        n={1}
        title="Allow in Android"
        sub="Tap Allow on the question that pops up"
        done={bat.android}
        action="Allow"
        onPress={() => {
          haptic.tap();
          native?.requestIgnoreBattery ? native.requestIgnoreBattery() : native?.openBatterySettings?.();
        }}
      />
      {bat.needsMaker ? (
        <BatRow
          n={2}
          title={`${makerName} battery saver`}
          sub={openedMaker && !makerOk ? 'Chose the option in the hint? Tap Done' : 'Diya opens the page and shows what to pick'}
          done={makerOk}
          action={openedMaker ? 'Done' : 'Open'}
          onPress={() => {
            haptic.tap();
            if (openedMaker) setMakerOk(true);
            else {
              setOpenedMaker(true);
              native?.openMakerBattery ? native.openMakerBattery() : native?.openAppDetails?.();
            }
          }}
          secondary={openedMaker && !makerOk ? { label: 'Open again', onPress: () => native?.openMakerBattery?.() } : undefined}
        />
      ) : null}
      {autostart ? (
        <Pressable onPress={() => native?.openAutostart?.()} style={styles.extra} hitSlop={6}>
          <Ionicons name="rocket-outline" size={16} color={C.flame} />
          <T style={styles.extraTxt}>Optional: turn on Autostart so the lock is back after a restart</T>
          <Ionicons name="chevron-forward" size={15} color={C.dim} />
        </Pressable>
      ) : null}

      {bat.ok ? (
        <View style={styles.okBox}>
          <Ionicons name="checkmark-circle" size={20} color={C.success} />
          <T style={{ fontFamily: F.semibold, color: C.success, fontSize: 14.5, flex: 1 }}>All set. Diya will be awake when it matters.</T>
        </View>
      ) : null}
    </Card>
  );
}

function BatRow(props: { n: number; title: string; sub: string; done: boolean; action: string; onPress: () => void; secondary?: { label: string; onPress: () => void } }) {
  return (
    <View style={[styles.batRow, props.done && { opacity: 0.75 }]}>
      <View style={[styles.dot, props.done ? styles.dotDone : styles.dotNow]}>
        {props.done ? <Ionicons name="checkmark" size={13} color="#0E2A1F" /> : <T style={[styles.dotNum, { color: '#2A1606' }]}>{props.n}</T>}
      </View>
      <View style={{ flex: 1 }}>
        <T style={{ fontFamily: F.semibold, fontSize: 15, color: C.text }}>{props.title}</T>
        <T v="caption" style={{ marginTop: 2, fontSize: 12.5 }}>
          {props.done ? 'Done' : props.sub}
        </T>
        {props.secondary ? (
          <Pressable onPress={props.secondary.onPress} hitSlop={6}>
            <T style={{ fontFamily: F.semibold, fontSize: 12.5, color: C.flame, marginTop: 6 }}>{props.secondary.label}</T>
          </Pressable>
        ) : null}
      </View>
      {!props.done ? (
        <Pressable onPress={props.onPress} style={styles.batBtn}>
          <T style={styles.batBtnTxt}>{props.action}</T>
        </Pressable>
      ) : null}
    </View>
  );
}

function Trust({ icon, title, sub }: { icon: keyof typeof Ionicons.glyphMap; title: string; sub: string }) {
  return (
    <View style={styles.trustRow}>
      <View style={styles.trustIcon}>
        <Ionicons name={icon} size={18} color={C.success} />
      </View>
      <View style={{ flex: 1 }}>
        <T style={{ fontFamily: F.semibold, fontSize: 14.5, color: C.text }}>{title}</T>
        <T v="caption" style={{ marginTop: 1, fontSize: 12.5, lineHeight: 17 }}>
          {sub}
        </T>
      </View>
    </View>
  );
}

function AppIcon({ a, size }: { a: LockedApp; size: number }) {
  return a.icon ? (
    <Image source={{ uri: `data:image/png;base64,${a.icon}` }} style={{ width: size, height: size, borderRadius: size * 0.26 }} />
  ) : (
    <View style={{ width: size, height: size, borderRadius: size * 0.26, backgroundColor: 'rgba(255,255,255,0.08)', alignItems: 'center', justifyContent: 'center' }}>
      <T style={{ fontFamily: F.bold, color: C.text, fontSize: size * 0.4 }}>{a.label[0]}</T>
    </View>
  );
}

const styles = StyleSheet.create({
  dots: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 18, marginBottom: 14, gap: 8 },
  dotWrap: { flex: 1, alignItems: 'center', gap: 6 },
  dot: { width: 28, height: 28, borderRadius: 14, borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.22)', alignItems: 'center', justifyContent: 'center' },
  dotDone: { backgroundColor: C.success, borderColor: C.success },
  dotNow: { backgroundColor: C.flame, borderColor: C.flame },
  dotNum: { fontFamily: F.bold, fontSize: 13, color: C.muted },
  dotLabel: { fontFamily: F.medium, fontSize: 12, color: C.muted },
  card: { padding: 20 },
  h: { fontSize: 24, lineHeight: 30 },
  p: { color: C.muted, marginTop: 8, lineHeight: 22 },
  b: { fontFamily: F.bold, color: C.text },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 18 },
  tile: { width: '31%', flexGrow: 1, alignItems: 'center', gap: 8, paddingVertical: 14, paddingHorizontal: 6, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.04)', borderWidth: 1.5, borderColor: 'transparent' },
  tileOn: { backgroundColor: 'rgba(255,178,44,0.1)', borderColor: C.flame },
  tileTxt: { fontFamily: F.medium, fontSize: 12.5, color: C.text, maxWidth: '100%' },
  tick: { position: 'absolute', top: 8, right: 8, width: 20, height: 20, borderRadius: 10, borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.25)', alignItems: 'center', justifyContent: 'center' },
  tickOn: { backgroundColor: C.flame, borderColor: C.flame },
  more: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'center', marginTop: 14, padding: 4 },
  moreTxt: { fontFamily: F.semibold, fontSize: 14, color: C.flame },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, height: 44, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.05)', marginTop: 10, marginBottom: 4 },
  searchInput: { flex: 1, minWidth: 0, color: C.text, fontFamily: F.regular, fontSize: 14, outlineStyle: 'none' as never },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 6, paddingVertical: 9 },
  rowTxt: { flex: 1, fontFamily: F.medium, fontSize: 15, color: C.text },
  box: { width: 22, height: 22, borderRadius: 7, borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.3)', alignItems: 'center', justifyContent: 'center' },
  boxOn: { backgroundColor: C.flame, borderColor: C.flame },
  hero: { width: 120, height: 110, alignItems: 'center', justifyContent: 'center' },
  shield: { position: 'absolute', right: 6, bottom: 8, width: 34, height: 34, borderRadius: 17, backgroundColor: C.success, alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: C.night2 },
  trust: { marginTop: 18, gap: 12 },
  trustRow: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  trustIcon: { width: 34, height: 34, borderRadius: 11, backgroundColor: 'rgba(110,231,183,0.12)', alignItems: 'center', justifyContent: 'center' },
  heads: { flexDirection: 'row', gap: 10, marginTop: 18, padding: 13, borderRadius: 16, backgroundColor: 'rgba(120,170,255,0.08)', borderWidth: 1, borderColor: 'rgba(120,170,255,0.22)' },
  headsTxt: { flex: 1, lineHeight: 19, color: '#D8E6FF' },
  fine: { textAlign: 'center', marginTop: 8, fontSize: 11.5 },
  fix: { marginTop: 16, padding: 14, borderRadius: 16, backgroundColor: 'rgba(255,178,44,0.07)', borderWidth: 1, borderColor: 'rgba(255,178,44,0.22)' },
  fixH: { fontFamily: F.semibold, fontSize: 14.5, color: C.text },
  batRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 16, padding: 14, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.04)' },
  batBtn: { paddingHorizontal: 18, paddingVertical: 10, borderRadius: 14, backgroundColor: C.flame },
  batBtnTxt: { fontFamily: F.bold, fontSize: 14, color: '#2A1606' },
  extra: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 14, paddingVertical: 6 },
  extraTxt: { flex: 1, fontFamily: F.medium, fontSize: 13, color: C.muted },
  okBox: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 16, padding: 14, borderRadius: 16, backgroundColor: 'rgba(110,231,183,0.08)' },
  skip: { alignSelf: 'center', padding: 14, marginTop: 6 },
  skipTxt: { fontFamily: F.semibold, fontSize: 14, color: C.muted },
});
