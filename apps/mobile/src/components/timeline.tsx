import Ionicons from "@expo/vector-icons/Ionicons";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { durationLabel, minuteLabel, type Task } from "@diya/core";

import { haptic } from "@/lib/device";
import { C, F } from "@/theme";

const HOUR_H = 46;

/** Give overlapping tasks side-by-side lanes. */
function layoutLanes(tasks: Task[]) {
  const sorted = [...tasks].sort((a, b) => a.startMinute - b.startMinute);
  const out = new Map<string, { lane: number; lanes: number }>();
  let cluster: Task[] = [];
  let laneEnds: number[] = [];
  let clusterEnd = -1;
  const flush = () => {
    for (const t of cluster) out.get(t.id)!.lanes = laneEnds.length;
    cluster = [];
    laneEnds = [];
  };
  for (const t of sorted) {
    const end = t.startMinute + Math.max(t.durationMin, 45); // short blocks still need room
    if (t.startMinute >= clusterEnd) flush();
    let lane = laneEnds.findIndex((e) => e <= t.startMinute);
    if (lane === -1) {
      lane = laneEnds.length;
      laneEnds.push(end);
    } else laneEnds[lane] = end;
    out.set(t.id, { lane, lanes: 1 });
    cluster.push(t);
    clusterEnd = Math.max(clusterEnd, end);
  }
  flush();
  return out;
}

const hourLabel = (h: number) => minuteLabel(h * 60).replace(":00", "");

/**
 * Hour-by-hour view of today's plan: blocks sit at their planned time,
 * a glowing line marks "now". Tap a block to tick it off.
 */
export function DayTimeline({
  tasks,
  minute,
  onToggle,
  onEdit,
}: {
  tasks: Task[];
  minute: number;
  onToggle: (id: string) => void;
  onEdit?: () => void;
}) {
  const first = tasks.length
    ? Math.min(...tasks.map((t) => t.startMinute))
    : 8 * 60;
  const last = tasks.length
    ? Math.max(...tasks.map((t) => t.startMinute + t.durationMin))
    : 20 * 60;
  const startH = Math.max(0, Math.floor(first / 60) - 1);
  const endH = Math.min(24, Math.ceil(last / 60) + 1);
  const hours = Array.from({ length: endH - startH }, (_, i) => startH + i);
  const y = (min: number) => ((min - startH * 60) / 60) * HOUR_H;
  const height = hours.length * HOUR_H;
  const lanes = layoutLanes(tasks);

  return (
    <View style={{ height: height + 8 }}>
      {hours.map((h) => (
        <View key={h} style={[styles.hourRow, { top: (h - startH) * HOUR_H }]}>
          <Text style={styles.hour}>{hourLabel(h)}</Text>
          <View style={styles.hourLine} />
        </View>
      ))}

      <View style={styles.blocks} pointerEvents="box-none">
        {tasks.map((t) => {
          const top = y(t.startMinute);
          const { lane, lanes: n } = lanes.get(t.id)!;
          const narrow = n > 1;
          const h = Math.max((t.durationMin / 60) * HOUR_H - 4, 40);
          const live =
            !t.done &&
            minute >= t.startMinute &&
            minute < t.startMinute + t.durationMin;
          const late = !t.done && minute >= t.startMinute + t.durationMin;
          return (
            <View
              key={t.id}
              style={{
                position: "absolute",
                top: top + 2,
                height: h,
                left: `${(lane / n) * 100}%`,
                width: `${100 / n}%`,
                paddingRight: lane < n - 1 ? 4 : 0,
              }}
            >
              <Pressable
                accessibilityRole="checkbox"
                accessibilityState={{ checked: t.done }}
                onPress={() => {
                  haptic.tap();
                  onToggle(t.id);
                }}
                onLongPress={onEdit}
                delayLongPress={350}
                style={[
                  styles.block,
                  narrow && { paddingHorizontal: 8, gap: 6 },
                  t.done && styles.blockDone,
                  live && styles.blockLive,
                  late && styles.blockLate,
                ]}
              >
                <View style={[styles.check, t.done && styles.checkOn]}>
                  {t.done ? (
                    <Ionicons name="checkmark" size={15} color="#1B1230" />
                  ) : null}
                </View>
                <View style={{ flex: 1 }}>
                  <Text
                    numberOfLines={h > 50 ? 2 : 1}
                    style={[
                      styles.title,
                      narrow && { fontSize: 13 },
                      t.done && styles.titleDone,
                    ]}
                  >
                    {t.title}
                  </Text>
                  <Text
                    numberOfLines={1}
                    style={[styles.time, live && { color: C.flame }]}
                  >
                    {narrow
                      ? `${minuteLabel(t.startMinute)}${live ? " · now" : ""}`
                      : `${minuteLabel(t.startMinute)} – ${minuteLabel(t.startMinute + t.durationMin)}${live ? "  ·  now" : late ? "  ·  overdue" : `  ·  ${durationLabel(t.durationMin)}`}`}
                  </Text>
                </View>
              </Pressable>
            </View>
          );
        })}
      </View>

      {minute >= startH * 60 && minute <= endH * 60 ? (
        <View style={[styles.now, { top: y(minute) }]} pointerEvents="none">
          <View style={styles.nowDot} />
          <View style={styles.nowLine} />
        </View>
      ) : null}
    </View>
  );
}

const LEFT = 52;
const styles = StyleSheet.create({
  hourRow: {
    position: "absolute",
    left: 0,
    right: 0,
    flexDirection: "row",
    alignItems: "flex-start",
    height: HOUR_H,
  },
  hour: {
    width: LEFT,
    fontFamily: F.medium,
    fontSize: 11,
    color: C.dim,
    marginTop: -7,
  },
  hourLine: { flex: 1, height: 1, backgroundColor: "rgba(255,255,255,0.06)" },
  blocks: { position: "absolute", top: 0, bottom: 0, left: LEFT + 4, right: 0 },
  block: {
    flex: 1,
    borderRadius: 16,
    backgroundColor: "rgba(155,140,255,0.14)",
    borderWidth: 1,
    borderColor: "rgba(155,140,255,0.3)",
    paddingHorizontal: 12,
    paddingVertical: 8,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  blockLive: {
    backgroundColor: "rgba(255,178,44,0.16)",
    borderColor: "rgba(255,178,44,0.7)",
  },
  blockLate: { borderColor: "rgba(255,140,120,0.45)" },
  blockDone: {
    backgroundColor: "rgba(110,231,183,0.08)",
    borderColor: "rgba(110,231,183,0.25)",
  },
  check: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: "rgba(255,255,255,0.35)",
    alignItems: "center",
    justifyContent: "center",
  },
  checkSmall: { width: 18, height: 18, borderRadius: 9 },
  checkOn: { backgroundColor: C.success, borderColor: C.success },
  title: { fontFamily: F.semibold, fontSize: 14.5, color: C.text },
  titleDone: { textDecorationLine: "line-through", color: C.muted },
  time: { fontFamily: F.regular, fontSize: 12, color: C.muted, marginTop: 2 },
  now: {
    position: "absolute",
    left: LEFT - 6,
    right: 0,
    flexDirection: "row",
    alignItems: "center",
    marginTop: -5,
  },
  nowDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: C.flame },
  nowLine: { flex: 1, height: 2, backgroundColor: C.flame, opacity: 0.8 },
});
