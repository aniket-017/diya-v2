import { Image } from 'expo-image';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View, type LayoutChangeEvent } from 'react-native';
import Animated, { Easing, FadeIn, useAnimatedStyle, useSharedValue, withDelay, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { useEffect } from 'react';
import { parseDay, type DayKey, type Mood } from '@diya/core';

import { moodImg } from '@/lib/assets';
import { F, moodMeta, PAPER } from '@/theme';

const LINE = 32; // ruled line height (text sits on the lines)
const TOP = 70; // space for the date header

/**
 * A diary page: warm paper, ruled lines, a red margin, the date in handwriting,
 * a mood-lamp stamp, your words in ink, and the photo of the day as a taped polaroid.
 * Editable in the ritual, read-only in "Your days" and the same look is used for printing.
 */
export function DiaryPage({
  day,
  mood,
  text,
  photo,
  photos,
  editable,
  onChangeText,
  placeholder,
  partial,
  onPhotoPress,
  minLines = 6,
  footer,
}: {
    day: DayKey;
    mood: Mood | null;
    text: string;
    /** @deprecated one photo; use photos */
    photo?: string;
    photos?: string[];
    editable?: boolean;
    onChangeText?: (t: string) => void;
    placeholder?: string;
    /** live voice text (shown greyed after the typed text) */
    partial?: string;
    onPhotoPress?: () => void;
    minLines?: number;
    footer?: ReactNode;
}) {
  const [h, setH] = useState(0);
  const lines = Math.max(minLines, Math.floor((h - TOP) / LINE));
  const date = parseDay(day).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });

  return (
    <View style={styles.page} onLayout={(e: LayoutChangeEvent) => setH(e.nativeEvent.layout.height)}>
      {/* paper: ruled lines + margin */}
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        {Array.from({ length: lines }, (_, i) => (
          <View key={i} style={[styles.rule, { top: TOP + (i + 1) * LINE - 1 }]} />
        ))}
        <View style={styles.margin} />
        <View style={styles.holes}>
          {[0, 1, 2].map((i) => (
            <View key={i} style={styles.hole} />
          ))}
        </View>
      </View>

      {/* header: date + mood stamp */}
      <View style={styles.head}>
        <Text style={styles.date}>{date}</Text>
        {mood ? (
          <Animated.View key={mood} entering={FadeIn.duration(250)} style={styles.stamp}>
            <Image source={moodImg[mood]} style={{ width: 40, height: 40 }} contentFit="contain" />
            <Text style={[styles.stampTxt, { color: moodMeta[mood].color }]}>{moodMeta[mood].label}</Text>
          </Animated.View>
        ) : null}
      </View>

      {/* the words */}
      <View style={styles.body}>
        {editable ? (
          <TextInput
            value={partial ? `${text}${text ? ' ' : ''}${partial}` : text}
            onChangeText={onChangeText}
            placeholder={placeholder}
            placeholderTextColor={PAPER.inkSoft}
            multiline
            maxLength={1200}
            style={[styles.ink, { minHeight: LINE * 4 }]}
            textAlignVertical="top"
            scrollEnabled={false}
          />
        ) : (
          <Text style={styles.ink}>{text}</Text>
        )}
      </View>

      {(photos?.length ? photos : photo ? [photo] : []).length ? (
        <PolaroidStack uris={photos?.length ? photos : [photo!]} day={day} onPress={onPhotoPress} />
      ) : null}
      {footer}
    </View>
  );
}

/** The photo of the day, dropped onto the page like a taped polaroid. */
export function Polaroid({
  uri,
  day,
  onPress,
  size = 210,
  tilt = 3,
  delay = 80,
  inStack,
}: {
  uri: string;
  day: DayKey;
  onPress?: () => void;
  size?: number;
  /** resting angle in degrees */
  tilt?: number;
  delay?: number;
  inStack?: boolean;
}) {
  const drop = useSharedValue(0);
  useEffect(() => {
    drop.value = 0;
    drop.value = withDelay(delay, withSpring(1, { damping: 11, stiffness: 120, mass: 0.9 }));
  }, [uri, drop, delay]);
  const style = useAnimatedStyle(() => ({
    opacity: Math.min(1, drop.value * 1.6),
    transform: [{ translateY: (1 - drop.value) * -40 }, { scale: 1.25 - drop.value * 0.25 }, { rotate: `${tilt - 15 + drop.value * 15}deg` }],
  }));
  const caption = parseDay(day).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  return (
    <Animated.View style={[inStack ? null : styles.polaroidWrap, style]}>
      <Pressable onPress={onPress} disabled={!onPress} accessibilityLabel="Photo of the day">
        <View style={[styles.polaroid, { width: size }]}>
          <Image source={{ uri }} style={{ width: size - 20, height: (size - 20) * 1.1, borderRadius: 2 }} contentFit="cover" transition={200} />
          <Text style={[styles.caption, size < 180 && { fontSize: 16 }]}>{caption}</Text>
        </View>
        <View style={[styles.tape, size < 180 && { width: 64, height: 20 }]} />
      </Pressable>
    </Animated.View>
  );
}

/** One photo → a big polaroid; several → a little fanned pile (up to 3 shown, then "+N"). */
export function PolaroidStack({ uris, day, onPress }: { uris: string[]; day: DayKey; onPress?: () => void }) {
  if (uris.length === 1) return <Polaroid uri={uris[0]} day={day} onPress={onPress} />;
  const shown = uris.slice(0, 3);
  const more = uris.length - shown.length;
  const tilts = [-7, 5, -2];
  return (
    <Pressable onPress={onPress} disabled={!onPress} style={styles.stack} accessibilityLabel={`${uris.length} photos of the day`}>
      {shown.map((u, i) => (
        <View key={u} style={{ marginLeft: i ? -40 : 0, marginTop: i === 1 ? 14 : 0, zIndex: i }}>
          <Polaroid uri={u} day={day} size={shown.length === 2 ? 156 : 126} tilt={tilts[i]} delay={80 + i * 110} inStack />
        </View>
      ))}
      {more > 0 ? (
        <View style={styles.more}>
          <Text style={styles.moreTxt}>+{more}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

/* ------------------------------------------------------------------ writing sparks */

const SPARK_SLOTS = 8;

/**
 * Little warm sparks that rise from the page while you write: one per new word.
 * `count` is the word count; every increase launches a spark.
 */
export function WritingSparks({ count }: { count: number }) {
  const [sparks, setSparks] = useState<{ id: number; x: number; char: string }[]>([]);
  const [last, setLast] = useState(count);
  useEffect(() => {
    if (count > last) {
      const id = Date.now() + Math.random();
      setSparks((s) => [...s.slice(-(SPARK_SLOTS - 1)), { id, x: 12 + Math.random() * 76, char: Math.random() > 0.6 ? '✦' : '•' }]);
    }
    setLast(count);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [count]);
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {sparks.map((s) => (
        <Spark key={s.id} x={s.x} char={s.char} />
      ))}
    </View>
  );
}

function Spark({ x, char }: { x: number; char: string }) {
  const t = useSharedValue(0);
  useEffect(() => {
    t.value = withTiming(1, { duration: 1400, easing: Easing.out(Easing.cubic) });
  }, [t]);
  const style = useAnimatedStyle(() => ({
    opacity: t.value < 0.1 ? t.value * 10 : 1 - t.value,
    transform: [{ translateY: -t.value * 160 }, { translateX: Math.sin(t.value * 6) * 8 }, { scale: 1.2 - t.value * 0.6 }],
  }));
  return <Animated.Text style={[styles.spark, { left: `${x}%` }, style]}>{char}</Animated.Text>;
}

/** A gentle "page glow" pulse when a photo lands or the text grows past a milestone. */
export function usePulse() {
  const v = useSharedValue(0);
  const pulse = () => {
    v.value = withSequence(withTiming(1, { duration: 180 }), withTiming(0, { duration: 700 }));
  };
  const style = useAnimatedStyle(() => ({ shadowOpacity: 0.25 + v.value * 0.5, transform: [{ scale: 1 + v.value * 0.01 }] }));
  return { pulse, style };
}

const styles = StyleSheet.create({
  page: {
    backgroundColor: PAPER.bg,
    borderRadius: 18,
    paddingLeft: 46,
    paddingRight: 18,
    paddingBottom: 22,
    minHeight: 300,
    overflow: 'visible',
    shadowColor: '#000',
    shadowOpacity: 0.35,
    shadowRadius: 22,
    shadowOffset: { width: 0, height: 10 },
    elevation: 8,
  },
  rule: { position: 'absolute', left: 0, right: 0, height: 1, backgroundColor: PAPER.line },
  margin: { position: 'absolute', top: 0, bottom: 0, left: 36, width: 1.5, backgroundColor: PAPER.margin },
  holes: { position: 'absolute', left: 11, top: 60, bottom: 60, justifyContent: 'space-between' },
  hole: { width: 12, height: 12, borderRadius: 6, backgroundColor: 'rgba(17,14,36,0.12)' },
  head: { height: TOP, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  date: { fontFamily: F.handBold, fontSize: 26, color: PAPER.ink, flex: 1 },
  stamp: { alignItems: 'center', transform: [{ rotate: '-8deg' }], marginTop: 6 },
  stampTxt: { fontFamily: F.handBold, fontSize: 15, marginTop: -4 },
  body: { minHeight: LINE * 4 },
  ink: {
    fontFamily: F.hand,
    fontSize: 24,
    lineHeight: LINE,
    color: PAPER.ink,
    paddingTop: 0,
    paddingBottom: 0,
    marginTop: 4,
    outlineStyle: 'none' as never,
  },
  stack: { flexDirection: 'row', alignSelf: 'center', alignItems: 'flex-start', marginTop: 22, marginBottom: 4 },
  more: { position: 'absolute', right: 4, bottom: 10, zIndex: 10, minWidth: 40, height: 40, borderRadius: 20, paddingHorizontal: 8, backgroundColor: PAPER.ink, alignItems: 'center', justifyContent: 'center', transform: [{ rotate: '-6deg' }] },
  moreTxt: { fontFamily: F.handBold, fontSize: 20, color: '#FBF4E6' },
  polaroidWrap: { alignSelf: 'flex-end', marginTop: 18, marginRight: 4 },
  polaroid: {
    backgroundColor: '#FFFFFF',
    padding: 10,
    paddingBottom: 6,
    borderRadius: 4,
    alignItems: 'center',
    shadowColor: '#2A1F5C',
    shadowOpacity: 0.3,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
  caption: { fontFamily: F.hand, fontSize: 20, color: PAPER.inkSoft, marginTop: 4 },
  tape: { position: 'absolute', top: -12, alignSelf: 'center', width: 86, height: 26, backgroundColor: PAPER.tape, transform: [{ rotate: '-5deg' }], borderRadius: 2 },
  spark: { position: 'absolute', bottom: 40, fontSize: 16, color: '#FFB22C', textShadowColor: '#FFB22C', textShadowRadius: 8 },
});
