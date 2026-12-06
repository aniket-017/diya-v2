import Ionicons from '@expo/vector-icons/Ionicons';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import type { ParsedTask } from '@diya/core';

import { VoiceButton } from '@/components/voice-button';
import { aiOnline, planFromSpeech } from '@/lib/ai';
import { haptic } from '@/lib/device';
import { C, F } from '@/theme';

/**
 * "Brain dump" → timed tasks. Speak (or type) your whole plan in one go:
 * "gym at 7, client call at 11 for an hour, call mom in the evening".
 */
export function SpeakPlan({ onTasks, dayStart = 9 * 60 }: { onTasks: (t: ParsedTask[], ai: boolean) => void; dayStart?: number }) {
  const [text, setText] = useState('');
  const [partial, setPartial] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');

  const add = useCallback((t: string) => setText((prev) => (prev ? `${prev.replace(/[.\s]*$/, '')}, ${t}` : t)), []);

  const make = async () => {
    if (!text.trim()) return;
    setBusy(true);
    const r = await planFromSpeech(text, dayStart);
    setBusy(false);
    if (!r.tasks.length) {
      setNote('Couldn’t find tasks in that. Try “gym at 7, emails at 10”.');
      return;
    }
    haptic.success();
    setNote(`${r.tasks.length} ${r.tasks.length === 1 ? 'task' : 'tasks'} added${r.ai ? ' with AI ✨' : ''}. Check the times below.`);
    onTasks(r.tasks, r.ai);
    setText('');
  };

  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Speak your plan</Text>
          <Text style={styles.sub}>Say it all at once. Diya turns it into timed tasks.</Text>
        </View>
        <VoiceButton onText={add} onPartial={setPartial} size={46} />
      </View>
      <TextInput
        value={partial ? (text ? `${text}, ${partial}` : partial) : text}
        onChangeText={setText}
        placeholder="“Gym at 7, client call at 11 for an hour, call Mom in the evening”"
        placeholderTextColor={C.dim}
        multiline
        style={styles.input}
      />
      {text.trim() ? (
        <Pressable onPress={make} disabled={busy} style={styles.make}>
          {busy ? <ActivityIndicator color="#2A1606" size="small" /> : <Ionicons name={aiOnline() ? 'sparkles' : 'list'} size={16} color="#2A1606" />}
          <Text style={styles.makeTxt}>{busy ? 'Planning…' : 'Make my plan'}</Text>
        </Pressable>
      ) : null}
      {note ? <Text style={styles.note}>{note}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 22, padding: 16, backgroundColor: 'rgba(255,178,44,0.06)', borderWidth: 1, borderColor: 'rgba(255,178,44,0.25)' },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  title: { fontFamily: F.semibold, fontSize: 15.5, color: C.text },
  sub: { fontFamily: F.regular, fontSize: 12.5, color: C.muted, marginTop: 2 },
  input: { marginTop: 12, minHeight: 78, color: C.text, fontFamily: F.regular, fontSize: 14.5, lineHeight: 21, textAlignVertical: 'top', outlineStyle: 'none' as never },
  make: { marginTop: 10, height: 44, borderRadius: 999, backgroundColor: C.flame, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  makeTxt: { fontFamily: F.bold, fontSize: 14.5, color: '#2A1606' },
  note: { fontFamily: F.regular, fontSize: 12.5, color: C.muted, marginTop: 8, textAlign: 'center' },
});
