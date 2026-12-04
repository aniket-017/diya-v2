import { Image } from 'expo-image';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { Mood } from '@diya/core';

import { moodImg } from '@/lib/assets';
import { haptic } from '@/lib/device';
import { C, F, moodMeta } from '@/theme';

const MOODS: Mood[] = [1, 2, 3, 4, 5];

export function MoodPicker({ value, onChange }: { value: Mood | null; onChange: (m: Mood) => void }) {
  return (
    <View style={styles.row}>
      {MOODS.map((m) => {
        const on = value === m;
        const faded = value !== null && !on;
        return (
          <Pressable
            key={m}
            accessibilityRole="button"
            accessibilityLabel={moodMeta[m].label}
            onPress={() => {
              haptic.tap();
              onChange(m);
            }}
            style={[styles.item, on && { backgroundColor: 'rgba(255,255,255,0.08)', borderColor: moodMeta[m].color }]}
          >
            <Image source={moodImg[m]} style={[styles.img, faded && { opacity: 0.45 }]} contentFit="contain" />
            <Text style={[styles.lbl, on && { color: moodMeta[m].color }]}>{moodMeta[m].label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 6 },
  item: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 10,
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  img: { width: 46, height: 46 },
  lbl: { fontFamily: F.medium, fontSize: 11.5, color: C.muted, marginTop: 6 },
});
