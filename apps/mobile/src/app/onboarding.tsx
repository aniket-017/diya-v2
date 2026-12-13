import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useRef, useState } from 'react';
import {
  FlatList,
  Platform,
  StyleSheet,
  TextInput,
  View,
  useWindowDimensions,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, T } from '@/components/ui';
import { img } from '@/lib/assets';
import { ensureNotificationPermission } from '@/lib/device';
import { useStore } from '@/lib/store';
import { C, F, MAX_W } from '@/theme';

const PAGES = [
  { image: img.onboardNight, title: 'Your apps rest at night.', body: 'Instagram, YouTube… stay dark until you light your diya. It takes 60 seconds, every night.' },
  { image: img.onboard1, title: 'Reflect. Review. Plan.', body: 'One line about today, tick what you finished, and plan tomorrow: your top 3 first, each with a time.' },
  { image: img.onboard2, title: 'Wake up with a plan.', body: 'Each morning, a note from last night’s you. Read it, tap “I’m on it”, and your day unlocks.' },
];

export default function Onboarding() {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const w = Math.min(width, MAX_W);
  const [page, setPage] = useState(0);
  const [askName, setAskName] = useState(false);
  const [name, setName] = useState('');
  const [askNotify, setAskNotify] = useState(false);
  const [asking, setAsking] = useState(false);
  const list = useRef<FlatList>(null);
  const finish = useStore((s) => s.finishOnboarding);

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) =>
    setPage(Math.round(e.nativeEvent.contentOffset.x / w));

  const next = () => {
    if (page < PAGES.length - 1) list.current?.scrollToIndex({ index: page + 1, animated: true });
    else setAskName(true);
  };

  // Explain the 3 kinds of reminders *before* Android's dialog: people say yes to what they understand.
  if (askNotify) {
    const first = name.trim() || 'friend';
    const samples = [
      { icon: '💧', title: 'Sip break', body: '3 of 8 glasses so far. One glass now?', when: '2:00 PM' },
      { icon: '⏰', title: 'Now: Client call', body: '11:00 – 11:30 AM · you planned this last night.', when: '11:00 AM' },
      { icon: '🪔', title: `Time to light your diya, ${first}`, body: '60 seconds: reflect, review, plan tomorrow.', when: '9:45 PM' },
    ];
    return (
      <View style={styles.root}>
        <LinearGradient colors={['#1B1440', C.night]} style={StyleSheet.absoluteFill} />
        <View style={[styles.col, { paddingTop: insets.top + 56, maxWidth: MAX_W }]}>
          <Image source={img.cheer} style={{ width: 96, height: 96, alignSelf: 'center' }} contentFit="contain" />
          <T v="display" style={{ textAlign: 'center', fontSize: 32, lineHeight: 38, marginTop: 10 }}>
            Can I nudge you, {first}?
          </T>
          <T v="body" style={{ textAlign: 'center', color: '#D9D2F5', marginTop: 10, fontSize: 15.5, lineHeight: 23 }}>
            Just these, at the right time. Never ads.
          </T>
          <View style={{ marginTop: 26, gap: 10 }}>
            {samples.map((n) => (
              <View key={n.title} style={styles.notif}>
                <View style={styles.notifIcon}>
                  <T style={{ fontSize: 17 }}>{n.icon}</T>
                </View>
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                    <T style={styles.notifApp}>Diya</T>
                    <T style={styles.notifApp}>{n.when}</T>
                  </View>
                  <T style={styles.notifTitle} numberOfLines={1}>
                    {n.title}
                  </T>
                  <T style={styles.notifBody} numberOfLines={1}>
                    {n.body}
                  </T>
                </View>
              </View>
            ))}
          </View>
          <T v="caption" style={{ textAlign: 'center', marginTop: 16 }}>
            Mute any of them anytime in Me.
          </T>
          <View style={{ flex: 1 }} />
          <Button
            title="Yes, remind me"
            loading={asking}
            onPress={async () => {
              setAsking(true);
              await ensureNotificationPermission(true).catch(() => false);
              finish(name);
            }}
          />
          <Button title="Maybe later" kind="ghost" onPress={() => finish(name)} style={{ marginTop: 6, marginBottom: insets.bottom + 18 }} />
        </View>
      </View>
    );
  }

  if (askName) {
    return (
      <KeyboardAvoidingView behavior="padding" style={styles.root}>
        <Image source={img.onboard3} style={{ position: 'absolute', top: 0, left: 0, right: 0, height: '78%' }} contentFit="cover" contentPosition="bottom" />
        <LinearGradient colors={['rgba(14,11,31,0.9)', 'rgba(14,11,31,0.3)', C.night]} locations={[0, 0.5, 0.78]} style={StyleSheet.absoluteFill} />
        <View style={[styles.col, { paddingTop: insets.top + 70, maxWidth: MAX_W }]}>
          <T v="display" style={{ textAlign: 'center' }}>
            Hi! I’m your diya.
          </T>
          <T v="title" style={{ textAlign: 'center', marginTop: 10, fontSize: 22, color: C.muted }}>
            What should I call you?
          </T>
          <T v="caption" style={{ textAlign: 'center', marginTop: 8 }}>
            It’s just for you. Your diary never leaves this phone.
          </T>
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder="Your first name"
            placeholderTextColor={C.dim}
            autoFocus
            maxLength={24}
            returnKeyType="done"
            onSubmitEditing={() => name.trim() && setAskNotify(true)}
            style={styles.input}
          />
          <View style={{ flex: 1 }} />
          <Button title="Next" disabled={!name.trim()} onPress={() => setAskNotify(true)} style={{ marginBottom: insets.bottom + 24 }} />
        </View>
      </KeyboardAvoidingView>
    );
  }

  return (
    <View style={styles.root}>
      <View style={{ width: w, flex: 1, alignSelf: 'center' }}>
        <FlatList
          ref={list}
          data={PAGES}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          onMomentumScrollEnd={onScroll}
          onScroll={Platform.OS === 'web' ? onScroll : undefined}
          scrollEventThrottle={32}
          keyExtractor={(p) => p.title}
          getItemLayout={(_, i) => ({ length: w, offset: w * i, index: i })}
          renderItem={({ item }) => (
            <View style={{ width: w, height }}>
              {/* full-screen painted scene; words sit in its sky */}
              <Image source={item.image} style={{ position: 'absolute', top: 0, left: 0, right: 0, height: '82%' }} contentFit="cover" contentPosition="bottom" />
              <LinearGradient
                colors={['rgba(14,11,31,0.92)', 'rgba(14,11,31,0.2)', 'rgba(14,11,31,0)', C.night]}
                locations={[0, 0.4, 0.62, 0.82]}
                style={StyleSheet.absoluteFill}
              />
              <View style={[styles.col, { paddingTop: insets.top + 64 }]}>
                <T v="display" style={{ textAlign: 'center', fontSize: 38, lineHeight: 44 }}>
                  {item.title}
                </T>
                <T v="body" style={{ textAlign: 'center', color: '#D9D2F5', marginTop: 14, fontSize: 16.5, lineHeight: 25 }}>
                  {item.body}
                </T>
              </View>
            </View>
          )}
        />
        <View style={[styles.footer, { paddingBottom: insets.bottom + 24 }]}>
          <View style={styles.dots}>
            {PAGES.map((_, i) => (
              <View key={i} style={[styles.dot, i === page && styles.dotOn]} />
            ))}
          </View>
          <Button title={page === PAGES.length - 1 ? 'Get started' : 'Next'} onPress={next} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.night },
  col: { paddingHorizontal: 28, width: '100%', alignSelf: 'center', flex: 1 },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 24, gap: 22 },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 8 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.18)' },
  notif: { flexDirection: 'row', gap: 12, padding: 12, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.08)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)' },
  notifIcon: { width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(255,178,44,0.14)', alignItems: 'center', justifyContent: 'center' },
  notifApp: { fontFamily: F.medium, fontSize: 11, color: C.muted },
  notifTitle: { fontFamily: F.semibold, fontSize: 14, color: C.text, marginTop: 1 },
  notifBody: { fontFamily: F.regular, fontSize: 13, color: '#D9D2F5', marginTop: 1 },
  dotOn: { width: 24, backgroundColor: C.flame },
  input: {
    marginTop: 28,
    height: 60,
    borderRadius: 20,
    paddingHorizontal: 20,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    color: C.text,
    outlineStyle: 'none' as never,
    fontFamily: F.medium,
    fontSize: 18,
    textAlign: 'center',
  },
});
