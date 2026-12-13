import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { KeyboardAvoidingView, KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CATEGORY_LABEL, guessCategory, type ExpenseCategory } from '@diya/core';

import { ExpenseFields } from '@/components/expense-fields';
import { Backdrop, Button, T } from '@/components/ui';
import { VoiceButton } from '@/components/voice-button';
import { useToday } from '@/lib/derived';
import { haptic } from '@/lib/device';
import { useMoney } from '@/lib/money';
import { useStore } from '@/lib/store';
import { C, F, MAX_W } from '@/theme';

/** Edit (or delete) one expense. New expenses are added from Jot it down / Money → Add expense. */
export default function ExpenseEditor() {
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const t = useToday();
  const { fmt } = useMoney();
  const x = useStore((s) => s.expenses.find((e) => e.id === id));
  const updateExpense = useStore((s) => s.updateExpense);
  const deleteExpense = useStore((s) => s.deleteExpense);
  const addExpense = useStore((s) => s.addExpense);
  const [amount, setAmount] = useState(x ? String(x.amount) : '');
  const [category, setCategory] = useState<ExpenseCategory>(x?.category ?? 'other');
  const [catTouched, setCatTouched] = useState(!!x);
  const [note, setNote] = useState(x?.note ?? '');
  const [day, setDay] = useState(x?.day ?? t.today);
  const amt = parseFloat(amount) || 0;

  const save = () => {
    if (!amt) return;
    haptic.success();
    const data = { amount: amt, category, note: note.trim() || CATEGORY_LABEL[category], day };
    if (x) updateExpense(x.id, data);
    else addExpense(data);
    router.back();
  };
  const remove = () => {
    if (!x) return router.back();
    const go = () => {
      deleteExpense(x.id);
      router.back();
    };
    if (Platform.OS === 'web') return go();
    Alert.alert('Delete this expense?', `${fmt(x.amount)} · ${x.note}`, [
      { text: 'Keep', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: go },
    ]);
  };

  return (
    <View style={styles.root}>
      <Backdrop />
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <KeyboardAwareScrollView contentContainerStyle={[styles.body, { paddingTop: insets.top + 10 }]} keyboardShouldPersistTaps="handled" bottomOffset={24}>
          <View style={styles.top}>
            <Pressable onPress={() => router.back()} hitSlop={12} accessibilityLabel="Close">
              <Ionicons name="close" size={26} color={C.muted} />
            </Pressable>
            {x ? (
              <Pressable onPress={remove} hitSlop={10} accessibilityLabel="Delete expense">
                <Ionicons name="trash-outline" size={21} color={C.muted} />
              </Pressable>
            ) : null}
          </View>
          <T v="title" style={{ marginTop: 14 }}>
            {x ? 'Edit expense' : 'Add expense'}
          </T>
          <View style={{ marginTop: 18 }}>
            <ExpenseFields
              amount={amount}
              onAmount={setAmount}
              category={category}
              onCategory={(c) => {
                setCatTouched(true);
                setCategory(c);
              }}
              day={day}
              onDay={setDay}
              today={t.today}
              autoFocusAmount={!x}
            />
          </View>
          <View style={styles.noteRow}>
            <TextInput
              value={note}
              onChangeText={(v) => {
                setNote(v);
                if (!catTouched) setCategory(guessCategory(v));
              }}
              placeholder="What was it for? (lunch, auto, recharge…)"
              placeholderTextColor={C.dim}
              maxLength={60}
              style={styles.note}
            />
            <VoiceButton size={40} onText={(s) => setNote((v) => (v.trim() ? `${v.trim()} ${s}` : s))} />
          </View>
          <Button title={amt ? (x ? `Save ${fmt(amt)}` : `Add ${fmt(amt)}`) : 'Enter an amount'} disabled={!amt} onPress={save} style={{ marginTop: 20 }} />
        </KeyboardAwareScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.night },
  body: { paddingHorizontal: 20, paddingBottom: 40, width: '100%', maxWidth: MAX_W, alignSelf: 'center' },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  noteRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 16 },
  note: { flex: 1, height: 50, borderRadius: 16, paddingHorizontal: 14, backgroundColor: 'rgba(255,255,255,0.06)', color: C.text, fontFamily: F.medium, fontSize: 15.5, outlineStyle: 'none' as never },
});
