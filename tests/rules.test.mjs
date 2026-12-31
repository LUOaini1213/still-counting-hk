// The rules one by one, on a small world with one car park: the same cases as in tests/test_count.py, and the choice of the bays.
import assert from 'node:assert/strict';
import test from 'node:test';
import { bays, choose, groupOf, isFresh, mayChoose, sinceOf, spread, verdictOf } from '../site/js/rules.js';
import { HOUR, MINUTE, sixHourSteps, isoHk, parseHk } from '../site/js/time.js';

const START = parseHk('2026-12-01T00:00');
const line = (values, step = 6) => ({ line: values.map((value, i) => ({ at: START + i * step * HOUR, value })), past: null });
const state = (values, code = 'x1p1', step = 6) => groupOf(code, line(values, step));

test('five equal readings in six hours each are 24 hours, four are not', () => {
  assert.equal(state([9, 7, 7, 7, 7, 7]), 'still');
  assert.equal(state([9, 7, 7, 7, 7]), 'moves');
  assert.equal(state([7, 7]), 'not_compared');
});

test('one missing reading is allowed, two are not', () => {
  assert.equal(state([7, 7, null, 7, 7]), 'still');
  assert.equal(state([7, null, null, 7, 7]), 'not_compared');
  assert.equal(state([null, 7, 7, 7, 7]), 'not_compared');
  assert.equal(state([7, 7, 7, 7, null]), 'no_number');
});

test('too few readings in the 24 hours say nothing, even when they are equal', () => {
  assert.equal(state([7, 7, 7], 'x1p1', 12), 'not_compared');
  assert.equal(state([7, 7, 7, 7], 'x1p1', 8), 'not_compared');
});

test('zero, caps and its own top are groups of their own', () => {
  assert.equal(state([0, 0, 0, 0, 0]), 'zero');
  assert.equal(state([25, 20, 25, 25, 25, 25, 25]), 'own_top');
  assert.equal(state([20, 25, 25, 25, 25, 25]), 'still');
  assert.equal(state([30, 20, 25, 25, 25, 25, 25]), 'still');
  assert.equal(state(Array(5).fill(30), 'tdc14p1'), 'cap_30');
  assert.equal(state(Array(5).fill(29), 'tdc14p1'), 'still');
  assert.equal(state(Array(5).fill(30), 'tdc140p1'), 'still', 'another operator');
  assert.equal(state(Array(12).fill(99)), 'cap_99');
  assert.equal(state(Array(9).fill(99)), 'still', 'nine times 99 is not enough');
});

test('the order of the reasons', () => {
  const card = { number: 20, group: 'moves', fresh: true, limit: 2.2 };
  const why = (more, carM = 2) => verdictOf({ ...card, ...more }, carM).reason;
  assert.equal(why({}), 'passes');
  assert.equal(why({ limit: null }), 'unlisted');
  assert.equal(why({ limit: 2.05 }), 'passes');
  assert.equal(why({ limit: 2.04 }), 'tight');
  assert.equal(why({ limit: 1.99 }), 'low');
  assert.equal(why({ number: 4 }), 'few');
  assert.equal(why({ number: 5 }), 'passes');
  assert.equal(why({ number: null, group: 'no_number' }), 'no_number');
  assert.equal(why({ group: 'still', fresh: false, number: 2, limit: 1 }), 'still');
  assert.equal(why({ fresh: false, number: 2 }), 'old');
  assert.equal(why({ group: 'not_compared' }), 'not_compared');
  for (const group of ['cap_30', 'cap_99', 'own_top']) assert.equal(why({ group }), 'passes');
  assert.equal(verdictOf({ ...card, limit: null }, 2).verdict, 'ask', 'never yes without a listed limit');
});

test('an update time of an hour is fresh, older is not, none is not', () => {
  assert.equal(isFresh(START, START + 60 * MINUTE), true);
  assert.equal(isFresh(START, START + 61 * MINUTE), false);
  assert.equal(isFresh(null, START), false);
});

test('since when: over the edge of the 28 days', () => {
  const past = { highest: 40, left: true, times99: 0, last: 7, since: START - 50 * HOUR, many: 3, before: 9, beforeAt: START - 56 * HOUR, lastAt: START - 6 * HOUR };
  assert.deepEqual(sinceOf({ ...line([7, 7, null, 7]), past }), { since: START - 50 * HOUR, readings: 6, before: 9, beforeAt: START - 56 * HOUR });
  assert.deepEqual(sinceOf({ ...line([8, 8]), past }), { since: START, readings: 2, before: 7, beforeAt: START - 6 * HOUR });
  assert.deepEqual(sinceOf({ ...line([7, 8, 8]), past }), { since: START + 6 * HOUR, readings: 2, before: 7, beforeAt: START });
  assert.equal(sinceOf(line([null, null])), null);
});

const card = (code, metres, number, verdict) => ({ code, metres, number, verdict });
test('the choice and the four bays', () => {
  const cards = [card('a', 50, 9, 'ask'), card('b', 100, 14, 'yes'), card('c', 120, 80, 'no'), card('d', 200, 30, 'yes'), card('e', 210, 30, 'no'), card('f', 300, null, 'no')];
  const found = choose(cards);
  assert.deepEqual([found.go.code, found.backup.code, found.ask.code, found.biggest.code], ['b', 'd', 'a', 'c']);
  assert.deepEqual(bays(cards, found).map(({ code }) => code), ['c', 'd', 'e', 'b']);
  assert.equal(mayChoose(cards, 'a'), false);
  assert.equal(mayChoose(cards, 'c'), false);
  assert.equal(mayChoose(cards, 'd'), true);
  const none = cards.filter(({ verdict }) => verdict !== 'yes');
  assert.deepEqual(bays(none, choose(none)).map(({ code }) => code), ['c', 'e', 'a', 'f'], 'without a green one the nearest unlisted one is among them');
  assert.deepEqual(bays([], choose([])), []);
});

test('the packed values and the six-hour steps', () => {
  assert.deepEqual(spread('31*3 - 30 -*2'), [31, 31, 31, null, 30, null, null]);
  assert.deepEqual(spread(undefined), []);
  assert.deepEqual(sixHourSteps(parseHk('2026-12-25T05:59'), parseHk('2026-12-25T18:00')).map(isoHk), ['2026-12-25T06:00', '2026-12-25T12:00', '2026-12-25T18:00']);
});
