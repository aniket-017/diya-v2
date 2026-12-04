import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type TextProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { img } from '@/lib/assets';
import { haptic } from '@/lib/device';
import { C, F, MAX_W, R } from '@/theme';

/* ---------- Screen ---------- */

export function Screen({
  children,
  scroll = true,
  bottomPad = 120,
  style,
}: {
  children: ReactNode;
  scroll?: boolean;
  bottomPad?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const insets = useSafeAreaInsets();
  const inner = (
    <View style={[styles.inner, { paddingTop: insets.top + 12, paddingBottom: bottomPad + insets.bottom }, style]}>
      {children}
    </View>
  );
  return (
    <View style={styles.root}>
      <Backdrop />
      {scroll ? (
        <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
          {inner}
        </ScrollView>
      ) : (
        <View style={[styles.scroll, { flex: 1 }]}>{inner}</View>
      )}
    </View>
  );
}

/** Night sky with a soft warm glow at the top: the signature Diya background. */
export function Backdrop() {
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <LinearGradient colors={['#1F1745', C.night, C.night]} locations={[0, 0.45, 1]} style={StyleSheet.absoluteFill} />
      <Image source={img.skyGlow} style={styles.glow} contentFit="fill" />
    </View>
  );
}

/* ---------- Text ---------- */

type Variant = 'display' | 'title' | 'h2' | 'body' | 'label' | 'caption' | 'serif';
const variants: Record<Variant, TextStyle> = {
  display: { fontFamily: F.display, fontSize: 34, lineHeight: 40, color: C.text, letterSpacing: -0.5 },
  title: { fontFamily: F.display, fontSize: 26, lineHeight: 32, color: C.text, letterSpacing: -0.3 },
  h2: { fontFamily: F.semibold, fontSize: 17, lineHeight: 22, color: C.text },
  body: { fontFamily: F.regular, fontSize: 15, lineHeight: 22, color: C.text },
  serif: { fontFamily: F.serif, fontSize: 18, lineHeight: 27, color: C.text },
  label: { fontFamily: F.semibold, fontSize: 12, lineHeight: 16, color: C.muted, letterSpacing: 1.2, textTransform: 'uppercase' },
  caption: { fontFamily: F.regular, fontSize: 13, lineHeight: 18, color: C.muted },
};

export function T({ v = 'body', style, ...p }: TextProps & { v?: Variant }) {
  return <Text {...p} style={[variants[v], style]} />;
}

/* ---------- Buttons ---------- */

export function Button({
  title,
  onPress,
  kind = 'primary',
  icon,
  loading,
  disabled,
  style,
}: {
  title: string;
  onPress?: () => void;
  kind?: 'primary' | 'ghost' | 'soft';
  icon?: ReactNode;
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const content = (
    <View style={styles.btnRow}>
      {loading ? <ActivityIndicator color={kind === 'primary' ? '#2A1606' : C.text} /> : icon}
      <Text style={[styles.btnText, kind !== 'primary' && { color: C.text }]}>{title}</Text>
    </View>
  );
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled || loading}
      onPress={() => {
        haptic.tap();
        onPress?.();
      }}
      style={({ pressed }) => [{ opacity: disabled ? 0.5 : 1, transform: [{ scale: pressed ? 0.98 : 1 }] }, style]}
    >
      {kind === 'primary' ? (
        <LinearGradient colors={['#FFC24A', '#FF9A2E']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.btn, styles.btnShadow]}>
          {content}
        </LinearGradient>
      ) : (
        <View style={[styles.btn, kind === 'ghost' ? styles.ghost : styles.soft]}>{content}</View>
      )}
    </Pressable>
  );
}

/* ---------- Card ---------- */

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function Pill({ children, tone = 'muted' }: { children: ReactNode; tone?: 'muted' | 'flame' | 'success' }) {
  const bg = tone === 'flame' ? 'rgba(255,178,44,0.14)' : tone === 'success' ? 'rgba(110,231,183,0.12)' : 'rgba(255,255,255,0.06)';
  const fg = tone === 'flame' ? C.flame : tone === 'success' ? C.success : C.muted;
  return (
    <View style={[styles.pill, { backgroundColor: bg }]}>
      <Text style={{ fontFamily: F.medium, fontSize: 13, color: fg }}>{children}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.night },
  scroll: { flexGrow: 1, alignItems: 'center' },
  inner: { width: '100%', maxWidth: MAX_W, paddingHorizontal: 20 },
  glow: { position: 'absolute', top: -260, alignSelf: 'center', width: 760, height: 560 },
  btn: { height: 58, borderRadius: R.pill, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24 },
  btnShadow: { shadowColor: '#FF9A2E', shadowOpacity: 0.45, shadowRadius: 18, shadowOffset: { width: 0, height: 8 }, elevation: 8 },
  btnRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  btnText: { fontFamily: F.bold, fontSize: 16, color: '#2A1606' },
  ghost: { borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)' },
  soft: { backgroundColor: 'rgba(255,255,255,0.07)' },
  card: { backgroundColor: 'rgba(255,255,255,0.045)', borderColor: C.line, borderWidth: 1, borderRadius: R.lg, padding: 18 },
  pill: { alignSelf: 'center', paddingHorizontal: 14, paddingVertical: 8, borderRadius: R.pill },
});
