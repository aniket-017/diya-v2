import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import Animated, { FadeInDown, LinearTransition } from 'react-native-reanimated';
import { addDays, byCategory, CATEGORY_LABEL, dailyTotals, monthOf, parseDay, sumAmount, type Expense } from '@diya/core';

import { Button, Card, Screen, T } from '@/components/ui';
import { useToday } from '@/lib/derived';
import { haptic } from '@/lib/device';
import { autoCurrency, CATEGORY_COLOR, CATEGORY_ICON, CURRENCIES, useMoney } from '@/lib/money';
import { useStore } from '@/lib/store';
import { C, F } from '@/theme';

const monthLabel = (ym: string) => new Date(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)) - 1, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
const shiftMonth = (ym: string, n: number) => {
  const d = new Date(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)) - 1 + n, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};

/** Daily expenses: month total, budget, where it went, and every expense by day. */
export default function Money() {
  const t = useToday();
  const all = useStore((s) => s.expenses);
  const budget = useStore((s) => s.budget);
  const setBudget = useStore((s) => s.setBudget);
  const setCurrency = useStore((s) => s.setCurrency);
  const { fmt, code } = useMoney();
  const [month, setMonth] = useState(monthOf(t.today));
  const [settings, setSettings] = useState(false);
  const [budgetText, setBudgetText] = useState(budget ? String(budget) : '');

  const list = useMemo(() => all.filter((e) => monthOf(e.day) === month), [all, month]);
  const total = sumAmount(list);
  const cats = byCategory(list);
  const thisMonth = month === monthOf(t.today);
  const todayTotal = sumAmount(all.filter((e) => e.day === t.today));
  const week = dailyTotals(all, t.today, 7);
  const weekTotal = sumAmount(week.map((w) => ({ amount: w.total })));
  const maxDay = Math.max(1, ...week.map((w) => w.total));
  // budget pace
  const dim = new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0).getDate();
  const dayOfMonth = thisMonth ? Number(t.today.slice(8, 10)) : dim;
  const left = budget ? budget - total : 0;
  const perDayLeft = budget && thisMonth && dim - dayOfMonth + 1 > 0 ? left / (dim - dayOfMonth + 1) : 0;
  const usedShare = budget ? Math.min(1, total / budget) : 0;
  const pace = budget ? total / budget - dayOfMonth / dim : 0; // >0 = spending faster than the month

  const days = useMemo(() => {
    const m = new Map<string, Expense[]>();
    for (const e of [...list].sort((a, b) => (a.day === b.day ? b.createdAt - a.createdAt : a.day < b.day ? 1 : -1))) {
      if (!m.has(e.day)) m.set(e.day, []);
      m.get(e.day)!.push(e);
    }
    return [...m.entries()];
  }, [list]);

  const dayName = (d: string) =>
    d === t.today ? 'Today' : d === addDays(t.today, -1) ? 'Yesterday' : parseDay(d).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });

  return (
    <Screen>
      <View style={styles.head}>
        <T v="display">Money</T>
        <Pressable onPress={() => setSettings((v) => !v)} style={styles.gear} hitSlop={8} accessibilityLabel="Budget and currency">
          <Ionicons name={settings ? 'close' : 'options-outline'} size={20} color={C.muted} />
        </Pressable>
      </View>
      <T v="caption" style={{ marginTop: 2 }}>
        Your daily spending, private on this phone.
      </T>

      {settings ? (
        <Animated.View entering={FadeInDown.duration(220)}>
          <Card style={{ marginTop: 16 }}>
            <T v="label">Monthly budget</T>
            <View style={styles.budgetRow}>
              <TextInput
                value={budgetText}
                onChangeText={(v) => setBudgetText(v.replace(/[^\d]/g, ''))}
                keyboardType="number-pad"
                placeholder="e.g. 20000"
                placeholderTextColor={C.dim}
                style={styles.budgetInput}
              />
              <Button
                kind="soft"
                title="Save"
                onPress={() => {
                  haptic.success();
                  setBudget(Number(budgetText) || 0);
                  setSettings(false);
                }}
                style={{ paddingHorizontal: 18 }}
              />
            </View>
            <T v="label" style={{ marginTop: 16 }}>
              Currency
            </T>
            <View style={styles.curWrap}>
              {CURRENCIES.map((c) => (
                <Pressable key={c} onPress={() => setCurrency(c === autoCurrency() ? null : c)} style={[styles.cur, code === c && styles.curOn]}>
                  <T style={[styles.curTxt, code === c && { color: '#2A1606' }]}>{c}</T>
                </Pressable>
              ))}
            </View>
          </Card>
        </Animated.View>
      ) : null}

      {/* month hero */}
      <Card style={styles.hero}>
        <View style={styles.monthRow}>
          <Pressable onPress={() => setMonth(shiftMonth(month, -1))} hitSlop={10} accessibilityLabel="Previous month">
            <Ionicons name="chevron-back" size={20} color={C.muted} />
          </Pressable>
          <T style={styles.month}>{monthLabel(month)}</T>
          <Pressable onPress={() => !thisMonth && setMonth(shiftMonth(month, 1))} hitSlop={10} accessibilityLabel="Next month">
            <Ionicons name="chevron-forward" size={20} color={thisMonth ? C.dim : C.muted} />
          </Pressable>
        </View>
        <T style={styles.total}>{fmt(total)}</T>
        {budget ? (
          <>
            <View style={styles.track}>
              <View style={[styles.fill, { width: `${usedShare * 100}%`, backgroundColor: left < 0 ? '#FF7A7A' : pace > 0.1 ? '#FFB22C' : C.success }]} />
            </View>
            <T v="caption" style={{ marginTop: 8, textAlign: 'center' }}>
              {left >= 0
                ? `${fmt(left)} left of ${fmt(budget)}${thisMonth && perDayLeft > 0 ? ` · about ${fmt(Math.floor(perDayLeft))} a day` : ''}`
                : `${fmt(-left)} over your ${fmt(budget)} budget`}
            </T>
          </>
        ) : (
          <Pressable onPress={() => setSettings(true)} style={{ alignSelf: 'center', marginTop: 6 }}>
            <T style={styles.linkTxt}>Set a monthly budget</T>
          </Pressable>
        )}
        {thisMonth ? (
          <View style={styles.quick}>
            <View style={styles.quickCell}>
              <T v="caption" style={{ fontSize: 12 }}>
                Today
              </T>
              <T style={styles.quickVal}>{fmt(todayTotal)}</T>
            </View>
            <View style={styles.quickSep} />
            <View style={styles.quickCell}>
              <T v="caption" style={{ fontSize: 12 }}>
                Last 7 days
              </T>
              <T style={styles.quickVal}>{fmt(weekTotal)}</T>
            </View>
          </View>
        ) : null}
      </Card>

      <Button title="Add expense" icon={<Ionicons name="add" size={20} color="#2A1606" />} onPress={() => router.push({ pathname: '/capture', params: { mode: 'expense' } })} style={{ marginTop: 14 }} />

      {thisMonth && weekTotal > 0 ? (
        <>
          <T v="label" style={styles.sec}>
            This week
          </T>
          <Card>
            <View style={styles.bars}>
              {week.map((w) => (
                <View key={w.day} style={styles.barCol}>
                  <T style={styles.barVal}>{w.total ? fmt(w.total, true) : ''}</T>
                  <View style={[styles.bar, { height: Math.max(4, (w.total / maxDay) * 90), backgroundColor: w.day === t.today ? C.flame : 'rgba(255,178,44,0.35)' }]} />
                  <T style={[styles.barDay, w.day === t.today && { color: C.text }]}>{parseDay(w.day).toLocaleDateString(undefined, { weekday: 'narrow' })}</T>
                </View>
              ))}
            </View>
          </Card>
        </>
      ) : null}

      {cats.length ? (
        <>
          <T v="label" style={styles.sec}>
            Where it went
          </T>
          <Card style={{ gap: 12 }}>
            {cats.map((c) => (
              <View key={c.category} style={styles.catRow}>
                <View style={[styles.catIcon, { backgroundColor: CATEGORY_COLOR[c.category] + '22' }]}>
                  <Ionicons name={CATEGORY_ICON[c.category]} size={16} color={CATEGORY_COLOR[c.category]} />
                </View>
                <View style={{ flex: 1 }}>
                  <View style={styles.catTop}>
                    <T style={styles.catName}>{CATEGORY_LABEL[c.category]}</T>
                    <T style={styles.catAmt}>{fmt(c.total)}</T>
                  </View>
                  <View style={styles.catTrack}>
                    <View style={[styles.catFill, { width: `${Math.max(3, c.share * 100)}%`, backgroundColor: CATEGORY_COLOR[c.category] }]} />
                  </View>
                </View>
                <T v="caption" style={styles.catPct}>
                  {Math.round(c.share * 100)}%
                </T>
              </View>
            ))}
          </Card>
        </>
      ) : null}

      <T v="label" style={styles.sec}>
        {list.length ? 'Every expense' : ' '}
      </T>
      {days.length ? (
        days.map(([d, items]) => (
          <Animated.View key={d} entering={FadeInDown.duration(220)} layout={LinearTransition} style={{ marginBottom: 12 }}>
            <View style={styles.dayHead}>
              <T style={styles.dayName}>{dayName(d)}</T>
              <T style={styles.dayTotal}>{fmt(sumAmount(items))}</T>
            </View>
            <Card style={{ paddingVertical: 6 }}>
              {items.map((x, i) => (
                <Pressable key={x.id} onPress={() => router.push({ pathname: '/expense', params: { id: x.id } })} style={[styles.item, i > 0 && styles.itemSep]}>
                  <View style={[styles.catIcon, { backgroundColor: CATEGORY_COLOR[x.category] + '22' }]}>
                    <Ionicons name={CATEGORY_ICON[x.category]} size={16} color={CATEGORY_COLOR[x.category]} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <T style={styles.itemNote} numberOfLines={1}>
                      {x.note || CATEGORY_LABEL[x.category]}
                    </T>
                    <T v="caption" style={{ fontSize: 12 }}>
                      {CATEGORY_LABEL[x.category]}
                    </T>
                  </View>
                  <T style={styles.itemAmt}>{fmt(x.amount)}</T>
                </Pressable>
              ))}
            </Card>
          </Animated.View>
        ))
      ) : (
        <Card style={{ alignItems: 'center', paddingVertical: 26 }}>
          <Ionicons name="wallet-outline" size={30} color={C.flame} />
          <T v="body" style={{ textAlign: 'center', color: C.muted, marginTop: 10 }}>
            No expenses {thisMonth ? 'yet this month' : 'this month'}.{'\n'}Say “spent 250 on lunch” to add one.
          </T>
        </Card>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  gear: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.06)', alignItems: 'center', justifyContent: 'center' },
  budgetRow: { flexDirection: 'row', gap: 10, marginTop: 8, alignItems: 'center' },
  budgetInput: { flex: 1, height: 46, borderRadius: 14, paddingHorizontal: 14, backgroundColor: 'rgba(255,255,255,0.06)', color: C.text, fontFamily: F.semibold, fontSize: 16, outlineStyle: 'none' as never },
  curWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  cur: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.06)' },
  curOn: { backgroundColor: C.flame },
  curTxt: { fontFamily: F.semibold, fontSize: 12.5, color: C.muted },
  hero: { marginTop: 18, paddingVertical: 18, borderWidth: 1, borderColor: 'rgba(255,178,44,0.25)' },
  monthRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  month: { fontFamily: F.semibold, fontSize: 14, color: C.muted },
  total: { fontFamily: F.display, fontSize: 46, color: C.text, textAlign: 'center', marginTop: 8 },
  track: { height: 8, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.08)', overflow: 'hidden', marginTop: 12 },
  fill: { height: 8, borderRadius: 4 },
  linkTxt: { fontFamily: F.semibold, fontSize: 13.5, color: C.flame },
  quick: { flexDirection: 'row', marginTop: 16, paddingTop: 14, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.07)' },
  quickCell: { flex: 1, alignItems: 'center', gap: 2 },
  quickSep: { width: 1, backgroundColor: 'rgba(255,255,255,0.08)' },
  quickVal: { fontFamily: F.bold, fontSize: 17, color: C.text },
  sec: { marginTop: 24, marginBottom: 10 },
  bars: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', height: 130 },
  barCol: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', gap: 6 },
  barVal: { fontFamily: F.medium, fontSize: 9.5, color: C.muted },
  bar: { width: 18, borderRadius: 6 },
  barDay: { fontFamily: F.semibold, fontSize: 11.5, color: C.dim },
  catRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  catIcon: { width: 34, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  catTop: { flexDirection: 'row', justifyContent: 'space-between' },
  catName: { fontFamily: F.semibold, fontSize: 14, color: C.text },
  catAmt: { fontFamily: F.semibold, fontSize: 14, color: C.text },
  catTrack: { height: 5, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.07)', marginTop: 6, overflow: 'hidden' },
  catFill: { height: 5, borderRadius: 3 },
  catPct: { width: 36, textAlign: 'right', fontSize: 12 },
  dayHead: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 4, marginBottom: 6 },
  dayName: { fontFamily: F.semibold, fontSize: 13.5, color: C.muted },
  dayTotal: { fontFamily: F.semibold, fontSize: 13.5, color: C.muted },
  item: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  itemSep: { borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.06)' },
  itemNote: { fontFamily: F.medium, fontSize: 15, color: C.text },
  itemAmt: { fontFamily: F.bold, fontSize: 15.5, color: C.text },
});
