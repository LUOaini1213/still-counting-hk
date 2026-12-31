// The page's rules against the Python rules: 1,000 places, four heights, three distances, at the saved moment and at three others. Every single line must be the same.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { choose, groupOf, near, readingsOf, sinceOf } from '../site/js/rules.js';
import { savedWorld } from './world.mjs';
import { isoHk, parseHk } from '../site/js/time.js';

const read = (name) => JSON.parse(readFileSync(new URL(name, import.meta.url), 'utf8'));
const parity = read('./parity.json');
const world = savedWorld();

test('1,000 places, four heights, three distances: every car park, every number, every reason', () => {
  const at = `${parity.at}`;
  assert.equal(isoHk(world.at), at);
  let lines = 0;
  for (const [key, picks] of Object.entries(parity.choose)) {
    const [carM, nearM] = key.split(' ').map(Number);
    const mine = parity.places.map(([lat, lon]) => near({ lat, lon }, { carM, nearM }, world));
    const text = mine.map((cards) => cards.map((card) => `${card.code} ${card.metres} ${card.number ?? '-'}${card.orMore ? '+' : ''} ${card.reason}`).join(','));
    const chosen = mine.map((cards) => { const found = choose(cards); return [found.go, found.backup, found.ask, found.biggest].map((card) => card?.code ?? '-').join(' '); });
    assert.deepEqual(chosen, picks, key);
    if (Array.isArray(parity.near[key])) assert.deepEqual(text, parity.near[key], key);
    else assert.equal(createHash('sha256').update(text.join('\n')).digest('hex'), parity.near[key], key);
    lines += text.length;
  }
  assert.equal(lines, 12_000);
});

/** The page's world at an earlier reading: the record as it was then, and the numbers and update times of that minute as the reading of now. */
function worldAt(time) {
  const all = read('../data/readings.json');
  const packed = read('../site/data/saved.json');
  const whole = readingsOf(packed);
  const [i, size, at] = [all.times.indexOf(time), packed.times.indexOf(time), parseHk(time)];
  const cp = Object.fromEntries(Object.entries(packed.cp).map(([code, entry]) => [code, { ...entry, n: whole.line(code).line.slice(0, size).map(({ value }) => value ?? '-').join(' ') }]));
  const numbers = Object.fromEntries(Object.entries(all.show).filter(([, shown]) => Number.isInteger(shown[i])).map(([code, shown]) => [code, shown[i]]));
  const updated = Object.fromEntries(Object.entries(all.age).filter(([, ages]) => ages[i] !== null).map(([code, ages]) => [code, at - ages[i] * 60_000]));
  return { ...world, at, updated, readings: readingsOf({ times: packed.times.slice(0, size), cp }, [{ at, numbers }]) };
}

test('the same at three other moments: a Sunday evening, a working day at noon, an early morning', () => {
  const sha = (lines) => createHash('sha256').update(lines.join('\n')).digest('hex');
  assert.equal(Object.keys(parity.others).length, 3);
  let lists = 0;
  // src/count.py finds the car parks that end at 99 over all readings. The page can only know those up to the moment: ten times 99 are needed.
  const later = new Set();
  const sign = (card) => {
    const known = card.number === 99 && parity.cap_99.includes(card.code);
    if (known && !card.orMore) later.add(card.code);
    return card.orMore || known ? '+' : '';
  };
  for (const [time, { reasons, ...said }] of Object.entries(parity.others)) {
    const then = worldAt(time);
    for (const [key, hashes] of Object.entries(said)) {
      const [carM, nearM] = key.split(' ').map(Number);
      const mine = parity.places.map(([lat, lon]) => near({ lat, lon }, { carM, nearM }, then));
      if (key === '2.00 400') {
        const count = {};
        for (const { reason } of mine.flat()) count[reason] = (count[reason] ?? 0) + 1;
        assert.deepEqual(count, reasons, time);
      }
      const text = mine.map((cards) => cards.map((card) => `${card.code} ${card.metres} ${card.number ?? '-'}${sign(card)} ${card.reason}`).join(','));
      const chosen = mine.map((cards) => { const found = choose(cards); return [found.go, found.backup, found.ask, found.biggest].map((card) => card?.code ?? '-').join(' '); });
      assert.deepEqual([sha(text), sha(chosen)], hashes, `${time} ${key}`);
      lists += text.length;
    }
  }
  assert.equal(lists, 36_000);
  assert.deepEqual([...later], ['tdc330p1'], 'one car park had shown 99 fewer than ten times by 22 December, 06:00. No reason and no choice differs');
});

test('what every number did, at every reading of the 28 days', () => {
  const LETTER = { no_number: '-', not_compared: '?', moves: 'm', zero: '0', cap_30: 'c', cap_99: 'C', own_top: 't', still: 's' };
  const size = world.readings.times.length;
  let compared = 0;
  for (const [code, letters] of Object.entries(parity.groups)) {
    assert.equal(letters.length, size);
    const { line, past } = world.readings.line(code);
    // The cap of 99 is found over all readings, so an early reading alone cannot show it.
    const from = parity.cap_99.includes(code) ? size : 1;
    for (let end = from; end <= size; end += 1) {
      assert.equal(LETTER[groupOf(code, { line: line.slice(0, end), past })], letters[end - 1], `${code} at ${isoHk(line[end - 1].at)}`);
      compared += 1;
    }
  }
  assert.ok(compared > 50_000, String(compared));
});

test('since when a number is the same, and the number before it', () => {
  for (const code of Object.keys(world.carParks)) {
    const mine = sinceOf(world.readings.line(code));
    const theirs = parity.since[code];
    if (!theirs) { assert.equal(mine, null, code); continue; }
    const last = world.readings.line(code).line.findLast(({ value }) => value !== null)?.value ?? theirs[0];
    if (!mine) continue; // no number in the last 28 days: the page says so and gives no date
    assert.deepEqual([last, isoHk(mine.since), mine.readings, mine.before, mine.beforeAt && isoHk(mine.beforeAt)], theirs, code);
  }
});

test('the record with later readings gives the same as one record with all of them', () => {
  const packed = read('../site/data/saved.json');
  const cut = { ...packed, times: packed.times.slice(0, -4), cp: Object.fromEntries(Object.entries(packed.cp).map(([code, entry]) => [code, { ...entry, n: undefined }])) };
  const whole = readingsOf(packed);
  for (const [code, entry] of Object.entries(cut.cp)) entry.n = whole.line(code).line.slice(0, -4).map(({ value }) => value ?? '-').join(' ');
  const more = packed.times.slice(-4).map((time, i) => ({ at: parseHk(time), numbers: Object.fromEntries(Object.keys(packed.cp).map((code) => [code, whole.line(code).line.at(i - 4).value]).filter(([, value]) => value !== null)) }));
  const joined = readingsOf(cut, more.reverse());
  assert.deepEqual(joined.times, whole.times);
  for (const code of Object.keys(packed.cp)) assert.deepEqual(joined.line(code).line, whole.line(code).line, code);
});
