import Ionicons from '@expo/vector-icons/Ionicons';
import type { BottomTabBarProps } from 'expo-router/tabs';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { haptic } from '@/lib/device';
import { C, F, MAX_W } from '@/theme';

const ICONS: Record<string, [keyof typeof Ionicons.glyphMap, keyof typeof Ionicons.glyphMap, string]> = {
  index: ['flame', 'flame-outline', 'Today'],
  calendar: ['calendar', 'calendar-outline', 'Days'],
  money: ['wallet', 'wallet-outline', 'Money'],
  report: ['bar-chart', 'bar-chart-outline', 'Week'],
  me: ['person-circle', 'person-circle-outline', 'Me'],
};

/** Floating, minimal tab bar. */
export function TabBar({ state, navigateToTab }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.wrap, { paddingBottom: Math.max(insets.bottom, 12) }]} pointerEvents="box-none">
      <View style={styles.bar}>
        {state.routes.map((route, i) => {
          const focused = state.index === i;
          const meta = ICONS[route.name];
          if (!meta) return null;
          return (
            <Pressable
              key={route.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: focused }}
              onPress={() => {
                haptic.tap();
                if (!focused) navigateToTab(route.key);
              }}
              style={styles.item}
            >
              <View style={[styles.iconWrap, focused && styles.iconOn]}>
                <Ionicons name={focused ? meta[0] : meta[1]} size={21} color={focused ? C.flame : C.dim} />
              </View>
              <Text style={[styles.lbl, focused && { color: C.text }]}>{meta[2]}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, bottom: 0, alignItems: 'center', paddingHorizontal: 16 },
  bar: {
    width: '100%',
    maxWidth: MAX_W - 32,
    flexDirection: 'row',
    backgroundColor: 'rgba(28,22,52,0.96)',
    borderRadius: 30,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    paddingVertical: 8,
    shadowColor: '#000',
    shadowOpacity: 0.4,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 10 },
    elevation: 12,
  },
  item: { flex: 1, alignItems: 'center', gap: 3 },
  iconWrap: { width: 44, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  iconOn: { backgroundColor: 'rgba(255,178,44,0.14)' },
  lbl: { fontFamily: F.medium, fontSize: 11, color: C.dim },
});
