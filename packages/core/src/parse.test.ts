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
console.log('parse tests passed');
