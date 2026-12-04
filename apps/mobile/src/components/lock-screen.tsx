import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Diya } from '@/components/diya';
import { Backdrop, T } from '@/components/ui';
import { img } from '@/lib/assets';
import { biometricUnlock } from '@/lib/device';
import { useStore } from '@/lib/store';
import { C } from '@/theme';

export function LockScreen({ onUnlock }: { onUnlock: () => void }) {
  const name = useStore((s) => s.name);
  const tryUnlock = async () => {
    if (await biometricUnlock()) onUnlock();
  };
  useEffect(() => {
    tryUnlock();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <View style={[StyleSheet.absoluteFill, styles.root]}>
      <Backdrop />
      <View style={styles.center}>
        <Diya source={img.content} size={170} />
        <T v="title" style={{ marginTop: 18, textAlign: 'center' }}>
          Welcome back, {name}
        </T>
        <T v="caption" style={{ marginTop: 6 }}>
          Your diary is private and locked
        </T>
      </View>
      <Pressable onPress={tryUnlock} style={styles.fp} accessibilityRole="button" accessibilityLabel="Unlock">
        <Ionicons name="finger-print" size={40} color={C.flame} />
      </Pressable>
      <T v="caption" style={{ textAlign: 'center', marginBottom: 60 }}>
        Tap to unlock
      </T>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { backgroundColor: C.night, zIndex: 100 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  fp: {
    alignSelf: 'center',
    width: 84,
    height: 84,
    borderRadius: 42,
    borderWidth: 1.5,
    borderColor: 'rgba(255,178,44,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
    backgroundColor: 'rgba(255,178,44,0.06)',
  },
});
