import assert from 'node:assert/strict';
import { byCategory, dailyTotals, guessCategory, parseCapture, sumAmount, type Expense } from './money.ts';

const T = '2026-12-12';
let c = parseCapture('spent 250 on lunch with Riya', T);
assert.deepEqual(c, { kind: 'expense', amount: 250, category: 'food', note: 'Lunch with Riya', day: T });
c = parseCapture('₹40 chai', T);
assert.equal(c.kind, 'expense'); assert.equal((c as any).amount, 40); assert.equal((c as any).category, 'food');
c = parseCapture('uber 180 rs', T);
assert.equal((c as any).category, 'transport'); assert.equal((c as any).amount, 180);
c = parseCapture('paid electricity bill 1,240', T);
assert.equal((c as any).amount, 1240); assert.equal((c as any).category, 'bills');
c = parseCapture('yesterday spent 99.5 on books', T);
assert.equal((c as any).day, '2026-12-11'); assert.equal((c as any).amount, 99.5);

c = parseCapture('remind me to call the bank at 4', T, 10 * 60);
assert.deepEqual(c, { kind: 'reminder', text: 'Call the bank', minute: 16 * 60, day: T });
c = parseCapture('remind me tomorrow at 9am to pay rent', T);
assert.deepEqual(c, { kind: 'reminder', text: 'Pay rent', minute: 9 * 60, day: '2026-12-13' });
c = parseCapture("don't forget to buy milk at 7:30 pm", T);
assert.equal(c.kind, 'reminder'); assert.equal((c as any).minute, 19 * 60 + 30); assert.equal((c as any).text, 'Buy milk');

c = parseCapture('Idea: a podcast about small habits', T);
assert.equal(c.kind, 'note');
c = parseCapture('Meeting went really well today', T);
assert.equal(c.kind, 'note');
c = parseCapture('3 things to remember for the trip', T);
assert.equal(c.kind, 'note', 'a number without money words stays a note');

assert.equal(guessCategory('Swiggy dinner'), 'food');
const ex = (day: string, amount: number, category: any): Expense => ({ id: day + amount, day, amount, category, note: '', createdAt: 0, updatedAt: 0 });
const list = [ex(T, 100, 'food'), ex(T, 50, 'transport'), ex('2026-12-11', 300, 'food')];
assert.equal(sumAmount(list), 450);
assert.equal(byCategory(list)[0].category, 'food');
assert.deepEqual(dailyTotals(list, T, 2), [{ day: '2026-12-11', total: 300 }, { day: T, total: 150 }]);
console.log('money tests passed');
