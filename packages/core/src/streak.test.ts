import assert from 'node:assert/strict';
import { pairStreak, soloStreak, diyaState, canUseRefill, todayStatus } from './streak.ts';
import { addDays } from './dates.ts';

const T = '2026-12-10'; // Thursday
const days = (...offs: number[]) => new Set(offs.map((o) => addDays(T, o)));

assert.equal(soloStreak(days(0, -1, -2), T), 3);
assert.equal(soloStreak(days(-1, -2), T), 2, 'not written today yet keeps streak');
assert.equal(soloStreak(days(-2, -3), T), 0, 'missed yesterday breaks');

assert.equal(pairStreak(days(0, -1, -2), days(-1, -2), new Set(), T), 2);
assert.equal(pairStreak(days(0, -1, -2), days(0, -1, -2), new Set(), T), 3);
assert.equal(pairStreak(days(0, -2, -3), days(0, -2, -3), days(-1), T), 4, 'refill bridges a gap');

assert.equal(diyaState(days(0), T), 'lit');
assert.equal(diyaState(days(-2), T), 'dim');
assert.equal(diyaState(days(-1), T), 'unlit');
assert.equal(todayStatus(days(0), days(), T), 'you');

assert.equal(canUseRefill(days(0, -2, -3), days(0, -2, -3), new Set(), T).ok, true);
assert.equal(canUseRefill(days(0, -2, -3), days(0, -2, -3), days(-3), T).ok, false, 'one per week');
console.log('streak tests passed');
