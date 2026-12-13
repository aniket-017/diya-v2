import Ionicons from '@expo/vector-icons/Ionicons';
import { addDays, CATEGORY_LABEL, EXPENSE_CATEGORIES, parseDay, type DayKey, type ExpenseCategory } from '@diya/core';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { T } from '@/components/ui';
import { haptic } from '@/lib/device';
import { CATEGORY_COLOR, CATEGORY_ICON, useMoney } from '@/lib/money';
import { C, F } from '@/theme';

/** Big amount + category chips + day chips. Controlled. */
export function ExpenseFields(p: {
  amount: string;
  onAmount: (v: string) => void;
  category: ExpenseCategory;
  onCategory: (c: ExpenseCategory) => void;
  day: DayKey;
  onDay: (d: DayKey) => void;
  today: DayKey;
  autoFocusAmount?: boolean;
}) {
  const { symbol } = useMoney();
  const yesterday = addDays(p.today, -1);
  const days: [DayKey, string][] = [
    [p.today, 'Today'],
    [yesterday, 'Yesterday'],
  ];
  const other = p.day !== p.today && p.day !== yesterday;
  return (
    <View>
      <View style={styles.amountRow}>
        <T style={styles.sym}>{symbol}</T>
        <TextInput
          value={p.amount}
          onChangeText={(v) => p.onAmount(v.replace(/[^\d.,]/g, '').replace(/,/g, ''))}
          keyboardType="decimal-pad"
          placeholder="0"
          placeholderTextColor="rgba(255,255,255,0.25)"
          autoFocus={p.autoFocusAmount}
          style={styles.amount}
          maxLength={10}
          accessibilityLabel="Amount"
        />
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.cats} keyboardShouldPersistTaps="handled">
        {EXPENSE_CATEGORIES.map((c) => {
          const on = c === p.category;
          return (
            <Pressable
              key={c}
              onPress={() => {
                haptic.tap();
                p.onCategory(c);
              }}
              style={[styles.cat, on && { backgroundColor: CATEGORY_COLOR[c] + '26', borderColor: CATEGORY_COLOR[c] }]}
              accessibilityState={{ selected: on }}
            >
              <Ionicons name={CATEGORY_ICON[c]} size={17} color={on ? CATEGORY_COLOR[c] : C.muted} />
              <T style={[styles.catTxt, on && { color: C.text }]}>{CATEGORY_LABEL[c]}</T>
            </Pressable>
          );
        })}
      </ScrollView>

      <View style={styles.days}>
        {days.map(([d, label]) => (
          <Pressable key={d} onPress={() => p.onDay(d)} style={[styles.day, p.day === d && styles.dayOn]}>
            <T style={[styles.dayTxt, p.day === d && { color: '#2A1606' }]}>{label}</T>
          </Pressable>
        ))}
        <View style={[styles.day, styles.dayStep, other && styles.dayOn]}>
          <Pressable onPress={() => p.onDay(addDays(p.day, -1))} hitSlop={8} accessibilityLabel="Earlier day">
            <Ionicons name="chevron-back" size={15} color={other ? '#2A1606' : C.muted} />
          </Pressable>
          <T style={[styles.dayTxt, other && { color: '#2A1606' }]}>
            {other ? parseDay(p.day).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) : 'Other day'}
          </T>
          <Pressable onPress={() => p.day < p.today && p.onDay(addDays(p.day, 1))} hitSlop={8} accessibilityLabel="Later day">
            <Ionicons name="chevron-forward" size={15} color={other ? '#2A1606' : C.dim} />
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  amountRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 6 },
  sym: { fontFamily: F.display, fontSize: 34, color: C.flame },
  amount: { fontFamily: F.display, fontSize: 52, color: C.text, minWidth: 80, textAlign: 'center', paddingVertical: 0, outlineStyle: 'none' as never },
  cats: { gap: 8, paddingVertical: 10 },
  cat: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, height: 38, borderRadius: 999, borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.1)', backgroundColor: 'rgba(255,255,255,0.04)' },
  catTxt: { fontFamily: F.semibold, fontSize: 13.5, color: C.muted },
  days: { flexDirection: 'row', gap: 8, marginTop: 4, flexWrap: 'wrap' },
  day: { paddingHorizontal: 14, height: 34, borderRadius: 999, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.06)' },
  dayOn: { backgroundColor: C.flame },
  dayStep: { flexDirection: 'row', gap: 8, paddingHorizontal: 10 },
  dayTxt: { fontFamily: F.semibold, fontSize: 13, color: C.muted },
});
