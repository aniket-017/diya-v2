import assert from 'node:assert/strict';
import { parsePlanText } from './parse.ts';

const show = (t: string) => parsePlanText(t).map((x) => `${x.title}@${x.startMinute}/${x.durationMin}`);

let r = parsePlanText('Gym at 7, client call at 11 for an hour and call mom in the evening');
assert.deepEqual(r.map((x) => x.title), ['Gym', 'Client call', 'Call mom'], show('Gym at 7, client call at 11 for an hour and call mom in the evening').join(' | '));
assert.deepEqual(r.map((x) => x.startMinute), [420, 660, 1080]);
assert.equal(r[1].durationMin, 60);
assert.equal(r[2].durationMin, 30, 'calls default to 30 min');

r = parsePlanText('Tomorrow I need to finish the proposal at 10:30 am for 2 hours. Then read 20 pages at 9 pm for 30 minutes');
assert.equal(r[0].title, 'Finish the proposal', show('x').join());
assert.equal(r[0].startMinute, 630);
assert.equal(r[0].durationMin, 120);
assert.equal(r[1].startMinute, 21 * 60);
assert.equal(r[1].durationMin, 30);
assert.equal(r[1].title, 'Read 20 pages');

r = parsePlanText('walk\nemails\nlaundry');
assert.deepEqual(r.map((x) => x.startMinute), [540, 600, 660], 'no times → back to back from 9');

r = parsePlanText('meeting at 3');
assert.equal(r[0].startMinute, 15 * 60, '3 without am/pm → 3 pm');
r = parsePlanText('gym at 7 and emails at 10');
assert.deepEqual(r.map((x) => `${x.title}@${x.startMinute}`), ['Gym@420', 'Emails@600']);
r = parsePlanText('call mom and dad in the evening');
assert.equal(r.length, 1, 'one time → keep "mom and dad" together');
// messy speech from a real phone: "a.m,," / "at, 2:00 p.m." / "in the evening" on its own / "for 2 hour" split off / doubled words
r = parsePlanText('I want to the go to the gym at 7:00 a.m,, there is an meeting with my boss at, 2:00 p.m. for 3 hours, then in the evening, I need to go for a jogging, shopping shopping, for 2 hour');
assert.deepEqual(
  r.map((x) => `${x.title}@${x.startMinute}/${x.durationMin}`),
  ['Go to the gym@420/60', 'Meeting with my boss@840/180', 'Go for a jogging@1080/60', 'Shopping@1140/120'],
);
r = parsePlanText('in the evening call mom at 7 and study at 8');
assert.deepEqual(r.map((x) => x.startMinute), [19 * 60, 20 * 60], '"evening" makes 7 and 8 pm');
r = parsePlanText('Standup at 10 a.m. for half an hour. Lunch with Riya at 1 p.m.');
assert.deepEqual(r.map((x) => `${x.title}@${x.startMinute}/${x.durationMin}`), ['Standup@600/30', 'Lunch with Riya@780/60']);
console.log('parse tests passed');
