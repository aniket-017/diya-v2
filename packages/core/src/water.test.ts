import assert from 'node:assert/strict';
import { DEFAULT_WATER, nextSip, waterExpected, waterMessage, waterSlots, waterSlotsLeft } from './water.ts';

const w = DEFAULT_WATER; // 9:00–20:00 every 2h, goal 8
const at = (h: number, m = 0) => new Date(2026, 11, 12, h, m).getTime();

assert.deepEqual(waterSlots(w), [540, 660, 780, 900, 1020, 1140]);
// morning: everything after now
assert.deepEqual(waterSlotsLeft(w, [], at(8)), [540, 660, 780, 900, 1020, 1140]);
// a glass at 10:30 → 11:00 is too soon, skipped
assert.deepEqual(waterSlotsLeft(w, [at(10, 30)], at(10, 31)), [780, 900, 1020, 1140]);
// goal met → nothing
assert.deepEqual(waterSlotsLeft(w, Array.from({ length: 8 }, (_, i) => at(9 + i)), at(17)), []);
// off → nothing
assert.deepEqual(waterSlotsLeft({ ...w, on: false }, [], at(8)), []);
// next sip still shown when reminders are off
assert.equal(nextSip({ ...w, on: false }, [], at(12)), 780);
assert.equal(nextSip(w, [], at(21)), null);
assert.equal(waterExpected(w, at(8)), 0);
assert.equal(waterExpected(w, at(14, 30)), 4);
assert.equal(waterExpected(w, at(21)), 8);
assert.match(waterMessage(w, 0, 7).body, /one more/);
assert.match(waterMessage(w, 1, 0).body, /No water/);
console.log('water tests passed');
