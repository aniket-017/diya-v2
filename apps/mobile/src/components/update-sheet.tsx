import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { usePathname } from 'expo-router';
import { useEffect, useState } from 'react';
import { AppState, Modal, Platform, Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, SlideInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, T } from '@/components/ui';
import { img } from '@/lib/assets';
import { haptic } from '@/lib/device';
import { applyOta, checkForUpdates, openStore, snoozeUpdate, useUpdateUi, type UpdateOffer } from '@/lib/updates';
import { C, F } from '@/theme';

/** Screens where a popup would interrupt something important. */
const QUIET = ['/gate', '/ritual', '/onboarding', '/lock-setup', '/print'];

/** Web preview only: /?update=store | /?update=force | /?update=ota shows the popup for review. */
function previewOffer(): UpdateOffer | null {
  if (Platform.OS !== 'web' || typeof location === 'undefined') return null;
  const m = location.search.match(/[?&]update=(store|force|ota)/);
  if (!m) return null;
  if (m[1] === 'ota') return { kind: 'ota' };
  return {
    kind: 'store',
    version: '0.2.0',
    build: 2,
    force: m[1] === 'force',
    url: '',
    notes: ['Easier Diya Lock setup in 3 taps', 'Voice typing that understands you better', 'Add several photos to a day', 'Smarter goals with next steps'],
  };
}

/**
 * When the app opens (or comes back to the front) and an update exists:
 * a warm popup with what's new. Store update → Play Store; instant update → quick restart.
 */
export function UpdateSheet() {
  const insets = useSafeAreaInsets();
  const path = usePathname();
  const offer = useUpdateUi((s) => s.offer);
  const setOffer = useUpdateUi((s) => s.set);
  const [found, setFound] = useState<UpdateOffer | null>(null);

  useEffect(() => {
    const pv = previewOffer();
    if (pv) {
      const t = setTimeout(() => setFound(pv), 1200);
      return () => clearTimeout(t);
    }
    let alive = true;
    const run = () =>
      checkForUpdates().then((o) => {
        if (alive && o) setFound(o);
      });
    const t = setTimeout(run, 2500); // let the app settle first
    const sub = AppState.addEventListener('change', (s) => s === 'active' && run());
    return () => {
      alive = false;
      clearTimeout(t);
      sub.remove();
    };
  }, []);

  // show it once we're on a calm screen (forced updates show anywhere)
  const quiet = QUIET.some((q) => path?.startsWith(q));
  useEffect(() => {
    if (found && (!quiet || (found.kind === 'store' && found.force))) {
      setOffer(found);
      setFound(null);
    }
  }, [found, quiet, setOffer]);

  if (!offer) return null;
  const force = offer.kind === 'store' && offer.force;
  const close = () => {
    if (force) return;
    haptic.tap();
    if (offer.kind === 'store') snoozeUpdate(offer.build);
    setOffer(null);
  };
  const go = () => {
    haptic.success();
    if (offer.kind === 'store') {
      openStore(offer.url);
      if (!force) setOffer(null);
    } else applyOta();
  };

  return (
    <Modal transparent visible animationType="none" statusBarTranslucent navigationBarTranslucent onRequestClose={close}>
      <Animated.View entering={FadeIn.duration(220)} style={styles.scrim}>
        <Pressable style={{ flex: 1 }} onPress={close} accessibilityLabel="Later" />
      </Animated.View>
      <Animated.View entering={SlideInDown.springify().damping(18)} style={[styles.sheet, { paddingBottom: insets.bottom + 18 }]}>
        <View style={styles.grab} />
        <View style={styles.hero}>
          <View style={[styles.glow, { width: 190, height: 190, borderRadius: 95, backgroundColor: 'rgba(255,178,44,0.05)' }]} />
          <View style={styles.glow} />
          <Image source={offer.kind === 'ota' ? img.cheer : img.celebrate} style={{ width: 130, height: 130 }} contentFit="contain" />
        </View>
        <T style={styles.kicker}>{offer.kind === 'store' ? `UPDATE${offer.version ? ` · VERSION ${offer.version}` : ''}` : 'SMALL UPDATE READY'}</T>
        <T v="title" style={styles.title}>
          {force ? 'Time for a fresh Diya' : offer.kind === 'store' ? 'A brighter Diya is here' : 'Diya just got better'}
        </T>
        <T v="body" style={styles.sub}>
          {force
            ? 'This version is too old to keep working well. Updating takes a minute, and your diary stays safe on your phone.'
            : offer.kind === 'store'
              ? 'Your diary, plans and streak stay exactly as they are.'
              : 'It’s already downloaded. Restart Diya to use it. It takes a second and nothing is lost.'}
        </T>
        {offer.kind === 'store' && offer.notes.length ? (
          <View style={styles.notes}>
            {offer.notes.map((n, i) => (
              <Animated.View key={n} entering={FadeInDown.delay(120 + i * 70).duration(260)} style={styles.note}>
                <View style={styles.noteIcon}>
                  <Ionicons name="sparkles" size={13} color={C.flame} />
                </View>
                <T style={styles.noteTxt}>{n}</T>
              </Animated.View>
            ))}
          </View>
        ) : null}
        <Button
          title={offer.kind === 'store' ? 'Update now' : 'Restart now'}
          icon={<Ionicons name={offer.kind === 'store' ? 'logo-google-playstore' : 'refresh'} size={18} color="#2A1606" />}
          onPress={go}
          style={{ marginTop: 22 }}
        />
        {!force ? (
          <Pressable onPress={close} style={styles.later} hitSlop={8}>
            <T style={styles.laterTxt}>{offer.kind === 'store' ? 'Later' : 'Later (next time you open Diya)'}</T>
          </Pressable>
        ) : null}
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrim: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(6,4,16,0.72)' },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    alignSelf: 'center',
    width: '100%',
    maxWidth: 520,
    paddingHorizontal: 24,
    paddingTop: 10,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    backgroundColor: C.night2,
    borderWidth: 1,
    borderBottomWidth: 0,
    borderColor: 'rgba(255,178,44,0.22)',
    alignItems: 'stretch',
  },
  grab: { alignSelf: 'center', width: 42, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.18)', marginBottom: 6 },
  hero: { alignItems: 'center', justifyContent: 'center', height: 140 },
  glow: { position: 'absolute', width: 132, height: 132, borderRadius: 66, backgroundColor: 'rgba(255,178,44,0.09)' },
  kicker: { fontFamily: F.bold, fontSize: 11.5, letterSpacing: 1.6, color: C.flame, textAlign: 'center', marginTop: 4 },
  title: { fontSize: 26, lineHeight: 32, textAlign: 'center', marginTop: 6 },
  sub: { color: C.muted, textAlign: 'center', marginTop: 8, lineHeight: 22 },
  notes: { marginTop: 18, gap: 10, padding: 14, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.04)' },
  note: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  noteIcon: { width: 26, height: 26, borderRadius: 13, backgroundColor: 'rgba(255,178,44,0.12)', alignItems: 'center', justifyContent: 'center' },
  noteTxt: { flex: 1, fontFamily: F.medium, fontSize: 14.5, color: C.text },
  later: { alignSelf: 'center', paddingVertical: 14, paddingHorizontal: 20, marginTop: 2 },
  laterTxt: { fontFamily: F.semibold, fontSize: 14.5, color: C.muted },
});
