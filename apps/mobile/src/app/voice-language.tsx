import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Backdrop, Card, T } from '@/components/ui';
import { haptic } from '@/lib/device';
import { deviceVoiceLang, VOICE_LANGS, voiceLangLabel } from '@/lib/languages';
import { useStore } from '@/lib/store';
import { C, F, MAX_W } from '@/theme';

/** Which language voice typing listens for. "Automatic" follows the phone's language. */
export default function VoiceLanguage() {
  const insets = useSafeAreaInsets();
  const voiceLang = useStore((s) => s.voiceLang);
  const setVoiceLang = useStore((s) => s.setVoiceLang);
  const [q, setQ] = useState('');
  const auto = deviceVoiceLang();
  const ql = q.toLowerCase();
  const list = VOICE_LANGS.filter((l) => !q || l.label.toLowerCase().includes(ql) || l.native.toLowerCase().includes(ql));
  const choose = (code: string | null) => {
    haptic.tap();
    setVoiceLang(code);
    router.back();
  };

  return (
    <View style={styles.root}>
      <Backdrop />
      <KeyboardAwareScrollView bottomOffset={24} contentContainerStyle={[styles.body, { paddingTop: insets.top + 10, paddingBottom: insets.bottom + 30 }]} keyboardShouldPersistTaps="handled">
        <Pressable onPress={() => router.back()} hitSlop={12} accessibilityLabel="Close">
          <Ionicons name="close" size={26} color={C.muted} />
        </Pressable>
        <T v="display" style={{ marginTop: 12 }}>
          Voice language
        </T>
        <T v="body" style={{ color: C.muted, marginTop: 6 }}>
          The language you speak your diary and plan in. Mixing languages is fine; AI understands the mix.
        </T>

        <Card style={{ marginTop: 20, padding: 6 }}>
          <Row title="Automatic" sub={`Same as your phone · ${voiceLangLabel(auto)}`} on={voiceLang === null} onPress={() => choose(null)} />
        </Card>

        <View style={styles.search}>
          <Ionicons name="search" size={16} color={C.dim} />
          <TextInput value={q} onChangeText={setQ} placeholder="Search languages" placeholderTextColor={C.dim} style={styles.searchInput} />
        </View>
        <Card style={{ padding: 6 }}>
          {list.map((l) => (
            <Row key={l.code} title={l.native === 'English' || l.native === l.label ? l.label : l.native} sub={l.native === 'English' ? l.code : l.label} on={voiceLang === l.code} onPress={() => choose(l.code)} />
          ))}
        </Card>
        <T v="caption" style={{ marginTop: 14, textAlign: 'center' }}>
          If a language doesn’t work, add it in your phone’s settings: Google app → Voice (Android) or Siri & Dictation (iPhone).
        </T>
      </KeyboardAwareScrollView>
    </View>
  );
}

function Row({ title, sub, on, onPress }: { title: string; sub: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={styles.row} accessibilityRole="radio" accessibilityState={{ checked: on }}>
      <View style={{ flex: 1 }}>
        <T style={{ fontFamily: F.semibold, fontSize: 15, color: C.text }}>{title}</T>
        <T v="caption" style={{ fontSize: 12 }}>
          {sub}
        </T>
      </View>
      {on ? <Ionicons name="checkmark-circle" size={22} color={C.flame} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.night },
  body: { paddingHorizontal: 20, width: '100%', maxWidth: MAX_W, alignSelf: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 12, paddingVertical: 11 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, height: 46, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.05)', marginTop: 18, marginBottom: 10 },
  searchInput: { flex: 1, minWidth: 0, color: C.text, fontFamily: F.regular, fontSize: 14, outlineStyle: 'none' as never },
});
