import Ionicons from '@expo/vector-icons/Ionicons';
import { StyleSheet, View } from 'react-native';

import { T } from '@/components/ui';
import type { LockHealth } from '@/lib/lock';
import { C, F } from '@/theme';

/** The 3 Diya Lock setup steps as a checklist: done ✓, the next one highlighted, the rest numbered. */
export function LockSteps({ health, compact }: { health: LockHealth; compact?: boolean }) {
  const next = health.steps.findIndex((s) => !s.done);
  return (
    <View style={{ gap: compact ? 8 : 10 }}>
      {health.steps.map((s, i) => {
        const isNext = i === next;
        return (
          <View key={s.key} style={[styles.row, isNext && styles.rowNext, compact && { paddingVertical: 9 }]}>
            <View style={[styles.dot, s.done && styles.dotDone, isNext && styles.dotNext]}>
              {s.done ? <Ionicons name="checkmark" size={15} color="#0E2A1F" /> : <T style={[styles.num, isNext && { color: '#2A1606' }]}>{i + 1}</T>}
            </View>
            <View style={{ flex: 1 }}>
              <T style={[styles.title, s.done && styles.titleDone]}>{s.title}</T>
              {!compact || isNext ? (
                <T v="caption" style={{ marginTop: 1, fontSize: 12.5 }} numberOfLines={1}>
                  {s.sub}
                </T>
              ) : null}
            </View>
            {isNext ? <Ionicons name="arrow-forward" size={16} color={C.flame} /> : null}
          </View>
        );
      })}
    </View>
  );
}

/** "2 of 3 done" progress bar. */
export function LockProgress({ health }: { health: LockHealth }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <View style={styles.track}>
        <View style={[styles.fill, { width: `${(health.doneCount / 3) * 100}%` }]} />
      </View>
      <T style={styles.count}>{health.doneCount} of 3 done</T>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 12, paddingVertical: 11, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.04)' },
  rowNext: { backgroundColor: 'rgba(255,178,44,0.1)', borderWidth: 1, borderColor: 'rgba(255,178,44,0.35)' },
  dot: { width: 28, height: 28, borderRadius: 14, borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.22)', alignItems: 'center', justifyContent: 'center' },
  dotDone: { backgroundColor: C.success, borderColor: C.success },
  dotNext: { backgroundColor: C.flame, borderColor: C.flame },
  num: { fontFamily: F.bold, fontSize: 13, color: C.muted },
  title: { fontFamily: F.semibold, fontSize: 14.5, color: C.text },
  titleDone: { color: C.muted, textDecorationLine: 'line-through' },
  track: { flex: 1, height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.08)', overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3, backgroundColor: C.flame },
  count: { fontFamily: F.semibold, fontSize: 12.5, color: C.muted },
});
