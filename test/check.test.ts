import assert from 'node:assert/strict';
import { test } from 'node:test';
import { holds, invented, saysEnough } from '../src/check.ts';

const LINE = 'Answered 55 customer emails and chats a day on Zendesk';

test('a quote counts only when its words stand in the source in that order', () => {
  assert.ok(holds(LINE, 'answered 55 customer  emails'));
  assert.ok(holds('Grew the team’s output – fast', "the team's output - fast"));
  assert.ok(!holds(LINE, 'Answered 550 customer emails'));
  assert.ok(!holds(LINE, 'emails customer'));
  assert.ok(!holds('Managed accounts', 'age account'));
  assert.ok(!holds(LINE, ''));
});

test('a quote of one or two words proves nothing, except a name, a list or a short line', () => {
  assert.ok(!saysEnough(LINE, 'a day'));
  assert.ok(!saysEnough(LINE, 'Answered'));
  assert.ok(saysEnough(LINE, 'on Zendesk'));
  assert.ok(saysEnough('Zendesk, Excel, Google Sheets', 'Zendesk'));
  assert.ok(saysEnough('Fluent French', 'French'));
});

test('a new wording cannot bring in a number or a name', () => {
  const cv = `${LINE}\nLed 12 people at Mangrove Stores`;
  assert.deepEqual(invented(LINE, cv, 'Answered 55 emails a day with 98% satisfaction'), { kind: 'number', value: '98' });
  assert.deepEqual(invented(LINE, cv, 'Answered 12 emails a day'), { kind: 'number', value: '12' });
  assert.deepEqual(invented(LINE, cv, 'Answered twenty customers an hour'), { kind: 'number', value: 'twenty' });
  assert.deepEqual(invented(LINE, cv, 'Answered 55 customers a day on Intercom'), { kind: 'name', value: 'Intercom' });
  assert.equal(invented(LINE, cv, 'Handled 55 customer emails and chats on Zendesk every day'), null);
  assert.equal(invented('Raised 1,200 dollars', 'Raised 1,200 dollars', 'Brought in 1200 dollars'), null);
});
