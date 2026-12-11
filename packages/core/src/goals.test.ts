import assert from 'node:assert/strict';
import {
  goalStepIdeas,
  guessGoalIcon,
  stepStatus, freeSlot, goalProgress, suggestPlan, type Goal } from './goals.ts';
import type { Task } from './plan.ts';

const today = '2026-12-10';
const goal: Goal = { id: 'g1', title: 'Run a 10K', horizon: 'long', icon: 'run', targetDay: '2027-03-01', createdAt: Date.now() - 20 * 86400000, doneAt: null };
const task = (day: string, title: string, done: boolean, extra: Partial<Task> = {}): Task => ({
  id: day + title, day, title, startMinute: 420, durationMin: 30, done, createdAt: 0, ...extra,
});

// progress
{
  const tasks = [task('2026-12-08', 'Morning run', true, { goalId: 'g1' }), task('2026-12-09', 'Morning run', false, { goalId: 'g1' }), task('2026-12-09', 'Emails', true)];
  const p = goalProgress(goal, tasks, today);
  assert.equal(p.done, 1);
  assert.equal(p.planned7, 2);
  assert.equal(p.lastDone, '2026-12-08');
  assert.equal(p.daysSinceDone, 2);
  assert.equal(p.status, 'on-track');
  assert.equal(p.daysLeft, 81);
  assert.equal(goalProgress(goal, [], today).status, 'slipping');
  assert.equal(goalProgress({ ...goal, createdAt: Date.now() }, [], today).status, 'new');
}

// free slot avoids overlaps
assert.equal(freeSlot([{ startMinute: 420, durationMin: 60 }], 420, 30), 480);
assert.equal(freeSlot([], 435, 30), 450);

// suggestions: goal without a task tomorrow → its usual task; habits; nothing duplicated
{
  const tasks = [
    task('2026-12-07', 'Morning run', true, { goalId: 'g1' }),
    task('2026-12-08', 'Morning run', true, { goalId: 'g1' }),
    task('2026-12-08', 'Read 20 pages', true, { startMinute: 1290 }),
    task('2026-12-09', 'Read 20 pages', true, { startMinute: 1290 }),
    task('2026-12-10', 'Read 20 pages', true, { startMinute: 1290 }),
  ];
  const s = suggestPlan({ goals: [goal], tasks, today, planned: [{ title: 'Client call', startMinute: 420, durationMin: 60 }] });
  assert.equal(s.length, 2);
  assert.equal(s[0].title, 'Morning run');
  assert.equal(s[0].goalId, 'g1');
  assert.equal(s[0].startMinute, 480); // moved after the 7:00 client call
  assert.equal(s[1].title, 'Read 20 pages');
  assert.equal(s[1].startMinute, 1290);
  // already planned → not suggested again
  const s2 = suggestPlan({ goals: [goal], tasks, today, planned: [{ title: 'Read 20 pages', startMinute: 1290, durationMin: 30 }, { title: 'x', startMinute: 600, durationMin: 30, goalId: 'g1' }] });
  assert.equal(s2.length, 0);
  // achieved goals are ignored; brand-new goal gets a first step
  assert.equal(suggestPlan({ goals: [{ ...goal, doneAt: 1 }], tasks: [], today, planned: [] }).length, 0);
  assert.match(suggestPlan({ goals: [goal], tasks: [], today, planned: [] })[0].title, /Work on: Run a 10K/);
}
// icon guessing + offline step ideas
assert.equal(guessGoalIcon('Run a 10K in March'), 'run');
assert.equal(guessGoalIcon('Save ₹50,000'), 'money');
assert.equal(guessGoalIcon('Learn Spanish'), 'talk');
assert.equal(guessGoalIcon('Crack UPSC prelims'), 'study');
assert.equal(guessGoalIcon('Something else'), 'target');
const ideas = goalStepIdeas({ title: 'Run a 10K', icon: 'target' });
assert.equal(ideas.length, 3);
assert.ok(ideas.every((x) => x.durationMin >= 10 && x.title.length > 3));
assert.equal(ideas[0].title, 'Easy 20-minute run', 'running ideas for a running goal');
const more = goalStepIdeas({ title: 'Run a 10K', icon: 'run' }, ideas.map((x) => x.title));
assert.ok(more.every((m) => !ideas.some((i) => i.title === m.title)), 'more ideas skips shown ones');
const st = { title: 'Easy 20-minute run' };
assert.equal(stepStatus(st, 'g1', []).state, 'new');
assert.equal(stepStatus(st, 'g1', [{ id: 't', day: '2026-12-12', title: 'Easy 20-minute run', startMinute: 420, durationMin: 25, done: false, createdAt: 1, goalId: 'g1' } as never]).state, 'planned');
console.log('goals tests passed');

// old goals saved with an emoji still get the right icon
import { goalIcon } from './goals.ts';
assert.equal(goalIcon({ emoji: '💼' } as Goal), 'work');
assert.equal(goalIcon({ icon: 'mind' } as Goal), 'mind');
assert.equal(goalIcon({} as Goal), 'target');
