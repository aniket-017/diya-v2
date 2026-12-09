import assert from 'node:assert/strict';
import { DEFAULT_LOCK, lockReason, ritualDay } from './lock.ts';
import { weekReport, weekStart } from './plan.ts';

const at = (y: number, mo: number, d: number, h: number, mi = 0) => new Date(y, mo - 1, d, h, mi);
const base = { ...DEFAULT_LOCK, enabled: true, blocked: ['com.instagram.android'] };

// night, ritual not done -> locked
assert.equal(lockReason(at(2026, 12, 5, 22, 30), base), 'night');
// 1 am counts as previous day's ritual
assert.equal(ritualDay(at(2026, 12, 6, 1), 240), '2026-12-05');
assert.equal(lockReason(at(2026, 12, 6, 1), { ...base, ritualDays: ['2026-12-05'] }), null);
// afternoon, no plan -> open
assert.equal(lockReason(at(2026, 12, 6, 14), base), null);
// morning with plan, not acked -> morning gate
assert.equal(lockReason(at(2026, 12, 6, 8), { ...base, plannedDays: ['2026-12-06'] }), 'morning');
assert.equal(lockReason(at(2026, 12, 6, 8), { ...base, plannedDays: ['2026-12-06'], morningAck: '2026-12-06' }), null);
// bypass
assert.equal(lockReason(at(2026, 12, 5, 23), { ...base, bypassUntil: at(2026, 12, 5, 23, 10).getTime() }), null);
// disabled
assert.equal(lockReason(at(2026, 12, 5, 23), { ...base, enabled: false }), null);

assert.equal(weekStart('2026-12-06'), '2026-11-30'); // Sunday -> Monday before
const r = weekReport(
  [
    { id: '1', day: '2026-12-01', title: 'Walk', startMinute: 420, durationMin: 30, done: true, doneAt: new Date(2026,11,1,7,20).getTime(), createdAt: 0 },
    { id: '2', day: '2026-12-01', title: 'Proposal', startMinute: 600, durationMin: 60, done: true, doneAt: new Date(2026,11,1,13,0).getTime(), createdAt: 0 },
    { id: '3', day: '2026-12-02', title: 'Walk', startMinute: 420, durationMin: 30, done: false, createdAt: 0 },
    { id: '4', day: '2026-12-03', title: 'Walk', startMinute: 420, durationMin: 30, done: false, createdAt: 0 },
  ],
  [],
  ['2026-11-30', '2026-12-01'],
  '2026-12-03',
);
assert.equal(r.planned, 4);
assert.equal(r.done, 2);
assert.equal(r.bestDay?.day, '2026-12-01');
assert.deepEqual(r.slipping, ['walk']);
assert.equal(r.onTime, 1, 'walk on time, proposal late');
console.log('lock + report tests passed');

// test mode locks immediately, even in the daytime and with the main switch off
{
  const noon = at(2026, 12, 10, 12);
  const t = { ...base, enabled: false };
  assert.equal(lockReason(noon, t), null);
  assert.equal(lockReason(noon, { ...t, testUntil: noon.getTime() + 60000 }), 'test');
  assert.equal(lockReason(noon, { ...t, testUntil: noon.getTime() - 1 }), null);
  assert.equal(lockReason(noon, { ...t, blocked: [], testUntil: noon.getTime() + 60000 }), null);
}
