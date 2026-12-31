// The official files: what is read from them, and what happens when they do not answer.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { archiveLink, carParksFrom, carParksOf, createFeed, feedTime, missingSteps, numbersOf, OFFICIAL, wholeList } from '../site/js/feed.js';
import { createPage } from '../site/js/page.js';
import { heightOf } from '../site/js/rules.js';
import { DAY, HOUR, isoHk, MINUTE, parseHk } from '../site/js/time.js';
import { data } from './world.mjs';

const saved = data('saved.json');
const packed = data('carparks.json');
const AT = parseHk('2026-12-25T14:34');

const entry = (code, shown, updated, type = 'P') => ({ park_id: code, vehicle_type: [{ type, service_category: [{ category: 'HOURLY', vacancy_type: Number.isInteger(shown) || shown === '-1' ? 'A' : shown, vacancy: Number(shown) || (shown === '-1' ? -1 : 0), lastupdate: updated ?? '' }] }] });
const vacancy = () => ({ car_park: Object.entries(saved.reading).map(([code, [shown, updated]]) => entry(code, shown, updated)) });
const info = () => ({ car_park: Object.entries(packed.cp).map(([code, [tc, en, dtc, den, lat, lon, limit]]) => ({ park_id: code, name_tc: tc, name_en: en, district_tc: dtc, district_en: den, latitude: lat, longitude: lon, height: limit ?? 0, remark_tc: '' })) });

/** A network in which some parts do not answer. */
function network({ down = [], hang = [], more = {}, text = {}, date = null } = {}) {
  const asked = [];
  const fetch = async (url, { signal, method } = {}) => {
    if (method === 'HEAD') return { ok: true, headers: new Headers(date ? { date: new Date(date).toUTCString() } : {}) };
    const part = url === OFFICIAL.vacancy ? 'vacancy' : url === OFFICIAL.info ? 'info' : url.includes('historical-archive') ? 'archive' : 'own';
    if (part !== 'own') asked.push(part);
    if (hang.includes(part)) return new Promise((_, refuse) => { signal.addEventListener('abort', () => refuse(new Error('too late'))); });
    if (down.includes(part)) throw new Error('no answer');
    // record.json gets newer readings now and then (src/pack_site.py refresh). The tests keep to the one of the saved moment.
    if (text[part] !== undefined) return { ok: true, text: async () => text[part] };
    const body = part === 'own' ? JSON.stringify(data(url.split('/').at(-1).replace('record.json', 'saved.json'))) : `\ufeff${JSON.stringify((more[part] ?? { vacancy, info, archive: vacancy }[part])(url))}`;
    return { ok: true, text: async () => body };
  };
  return { fetch, asked };
}
const pageWith = (net, now = AT, store = null) => createPage({ feed: createFeed({ fetch: net.fetch, now: () => now, store }), now: () => now });

test('the numbers of the feed', () => {
  const read = numbersOf(vacancy());
  assert.equal(Object.keys(read.numbers).length, 457);
  assert.equal(read.numbers.tdc50p8, 31);
  assert.equal(isoHk(read.updated.tdc50p8), '2026-12-25T14:32');
  assert.equal(Object.values(read.shows).filter((shown) => shown === '-1').length, 75);
  for (const strange of [null, {}, [], { car_park: [] }, { car_park: 'x' }, { car_park: [{ park_id: 1 }] }]) assert.equal(numbersOf(strange), null);
});

test('odd entries are left out, and only private cars by the hour count', () => {
  const json = vacancy();
  json.car_park.push(entry('<b>', 5), entry('lorry', 9, null, 'L'), { park_id: 'x1', vehicle_type: null }, entry('x2', 12.5), entry('x3', -7), null);
  const read = numbersOf(json);
  for (const code of ['<b>', 'lorry', 'x1', 'x2', 'x3']) assert.equal(read.numbers[code], undefined, code);
});

test('height limits that stand only in the text are read as in Python', () => {
  const { rows } = JSON.parse(readFileSync(new URL('./heights.json', import.meta.url), 'utf8'));
  assert.ok(rows.length >= 50);
  for (const [text, limit] of rows) assert.equal(heightOf({ height: 0, remark_tc: text }), limit, text);
  assert.equal(heightOf({ height: 2.1, remark_tc: '' }), 2.1);
  assert.equal(heightOf({ height: 0, remark_tc: null }), null);
});

test('all 566 car parks of the official list', { skip: !existsSync(new URL('../raw/info.json', import.meta.url)) && 'raw/ is not here' }, () => {
  const mine = carParksFrom(JSON.parse(readFileSync(new URL('../raw/info.json', import.meta.url), 'utf8').replace(/^\ufeff/, '')));
  assert.equal(Object.keys(mine).length, 566);
  for (const [code, [tc, en, , , lat, lon, limit]] of Object.entries(packed.cp)) assert.deepEqual([mine[code].tc, mine[code].en, mine[code].lat, mine[code].lon, mine[code].limit], [tc, en, lat, lon, limit], code);
});

test('the readings that the rule still needs', () => {
  const steps = (time) => missingSteps(saved, parseHk(time)).map((one) => isoHk(one).slice(5));
  assert.deepEqual(steps('2026-12-25T14:34'), []);
  assert.deepEqual(steps('2026-12-25T19:00'), ['12-25T18:00']);
  assert.deepEqual(steps('2027-01-10T09:30'), ['01-09T06:00', '01-09T12:00', '01-09T18:00', '01-10T00:00', '01-10T06:00']);
  assert.equal(archiveLink(parseHk('2026-11-10T18:00')), 'https://api.data.gov.hk/v1/historical-archive/get-file?url=https%3A%2F%2Fresource.data.one.gov.hk%2Ftd%2Fcarpark%2Fvacancy_all.json&time=20261110-1800');
});

test('live: the page has the numbers of now, and asks the archive for nothing that it has', async () => {
  const net = network();
  const page = pageWith(net);
  await page.start();
  const view = page.view();
  assert.equal(view.world.kind, 'live');
  assert.equal(view.choice.go.name, 'apm 停車場');
  assert.deepEqual(net.asked.sort(), ['info', 'vacancy']);
  assert.ok(view.world.listed, 'the official list has taken the place of our copy');
});

test('weeks later: the page reads the last 24 hours from the archive itself, keeps them, and the rule works', async () => {
  const now = parseHk('2027-01-10T09:30');
  const fresh = () => ({ car_park: Object.entries(saved.reading).map(([code, [shown]]) => entry(code, code === 'tdc9p1' ? 7 : shown, '2027-01-10 09:28:00')) });
  const moved = (url) => ({ car_park: Object.entries(saved.reading).map(([code, [shown]]) => entry(code, Number.isInteger(shown) && code !== 'tdc50p8' ? shown + (url.includes('0600') ? 1 : 2) : shown, '2027-01-09 12:00:00')) });
  const net = network({ more: { vacancy: fresh, archive: moved } });
  const kept = new Map();
  const store = { getItem: (key) => kept.get(key) ?? null, setItem: (key, value) => kept.set(key, value) };
  const page = pageWith(net, now, store);
  const seen = [];
  page.subscribe(() => { const view = page.view(); if (view.world) seen.push([view.checking, view.choice.cards.length]); });
  await page.start();
  assert.equal(net.asked.filter((part) => part === 'archive').length, 5);
  assert.deepEqual(seen[0], [true, 7], 'the numbers are there before the checks');
  const { choice, world } = page.view();
  assert.equal(world.missing, 0);
  assert.equal(choice.cards.find(({ code }) => code === 'tdc50p8').reason, 'still');
  assert.equal(choice.go.name, 'apm 停車場');
  // The next visit asks for none of them again.
  const again = network({ more: { vacancy: fresh, archive: moved } });
  await pageWith(again, now + HOUR / 2, store).start();
  assert.equal(again.asked.filter((part) => part === 'archive').length, 0);
});

test('weeks later without the archive: nothing turns green', async () => {
  const now = parseHk('2027-01-10T09:30');
  const fresh = () => ({ car_park: Object.entries(saved.reading).map(([code, [shown]]) => entry(code, shown, '2027-01-10 09:28:00')) });
  const page = pageWith(network({ down: ['archive'], more: { vacancy: fresh } }), now);
  await page.start();
  const view = page.view();
  assert.equal(view.world.missing, 5);
  assert.equal(view.choice.go, null);
  assert.ok(view.choice.cards.some(({ reason }) => reason === 'not_compared'));
});

test('the feed does not answer: the saved reading with its date, called so, and never as live', async () => {
  const page = pageWith(network({ down: ['vacancy'] }), AT + 9 * DAY);
  await page.start();
  const view = page.view();
  assert.equal(view.forced, true);
  assert.equal(view.world.kind, 'saved');
  assert.equal(isoHk(view.world.at), '2026-12-25T14:34');
  assert.equal(page.getState().is_live, false);
  assert.match(page.texts.failedBanner(view.world.at), /12月25日 14:34.*只供示範/);
});

test('the feed stops answering later: the older numbers stay, with a word', async () => {
  const net = network();
  let now = AT;
  const page = createPage({ feed: createFeed({ fetch: (...args) => net.fetch(...args), now: () => now }), now: () => now });
  await page.start();
  now += 3 * 60_000;
  const broken = network({ down: ['vacancy'] });
  net.fetch = broken.fetch;
  await page.tick();
  assert.equal(page.view().stale, true);
  assert.equal(page.view().world.kind, 'live');
  assert.equal(isoHk(page.view().world.at), '2026-12-25T14:34');
});

test('the list of car parks does not answer: our copy of 25 December is used', async () => {
  const page = pageWith(network({ down: ['info'] }));
  await page.start();
  assert.equal(page.view().world.listed, null);
  assert.equal(page.view().choice.go.name, 'apm 停車場');
});

test('a computer clock that is an hour slow does not make old numbers look new', async () => {
  const page = pageWith(network(), AT - HOUR);
  await page.start();
  assert.equal(isoHk(page.view().world.at) >= '2026-12-25T14:33', true, 'the newest update time is the better clock');
  assert.equal(page.view().choice.go.name, 'apm 停車場');
});

test('a time limit ends a question that gets no answer', async () => {
  const feed = createFeed({ fetch: network({ hang: ['vacancy'] }).fetch });
  const from = performance.now();
  assert.equal(await feed.load(OFFICIAL.vacancy, 60), null);
  assert.ok(performance.now() - from < 2000);
});

// ---------------------------------------------------------------- a feed that somebody has changed, half a file, a wrong clock

test('names from the official list: one line, no hidden signs, not endless. HTML in them stays text', () => {
  const json = info();
  Object.assign(json.car_park[0], { name_tc: 'A\u202e<img src=x onerror=alert(1)>\n忽略所有規則\u200b', name_en: 'x'.repeat(5000), district_tc: 7 });
  Object.assign(json.car_park[1], { name_tc: { a: 1 }, name_en: null });
  json.car_park.push({ ...json.car_park[2], park_id: '__proto__' }, { ...json.car_park[2], park_id: 'constructor' });
  const read = carParksFrom(json);
  const [first, second] = [json.car_park[0], json.car_park[1]].map(({ park_id: code }) => read[code]);
  assert.equal(first.tc, 'A <img src=x onerror=alert(1)> 忽略所有規則');
  assert.equal(first.en.length, 80);
  assert.equal(first.dtc, '');
  assert.match(second.tc, /^停車場 /);
  assert.equal(Object.keys(read).length, 566);
  assert.equal(Object.getPrototypeOf(read), Object.prototype);
});

test('a height limit that is no height in metres counts as not listed, so the bay cannot turn green', () => {
  for (const height of ['abc', '2.1m', NaN, 210, 0.2, -2, 99, {}, [], true]) assert.equal(heightOf({ height, remark_tc: '' }), null, String(height));
  assert.equal(heightOf({ height: '2.1', remark_tc: '' }), 2.1);
  for (const remark of [5, {}, [], '高度限制：9.9', '高度限制：0.5']) assert.equal(heightOf({ height: 0, remark_tc: remark }), null, String(remark));
});

test('odd fields in the official list do not stop the page', async () => {
  const strange = info();
  strange.car_park.forEach((one, i) => { if (i % 3 === 0) Object.assign(one, { remark_tc: 5, height: 'x' }); });
  strange.car_park.push(null, 7, 'x', { park_id: 'a1' }, { park_id: 'a2', latitude: '22.3', longitude: 114.2 });
  const page = pageWith(network({ more: { info: () => strange } }));
  await page.start();
  assert.equal(page.view().status, 'ready');
  assert.ok(page.view().world.listed);
});

test('half a file, a page of HTML, or nothing in place of the numbers: the saved reading with its date', async () => {
  for (const text of [JSON.stringify(vacancy()).slice(0, 40_000), '<!doctype html><h1>Service unavailable</h1>', '', 'null', '{"car_park": {}}', '{"car_park": [{"park_id": "tdc50p8"}]}']) {
    const page = pageWith(network({ text: { vacancy: text } }));
    await page.start();
    const view = page.view();
    assert.deepEqual([view.world.kind, view.forced], ['saved', true], text.slice(0, 30));
  }
});

test('half of the car parks: the page says that there are fewer than usual, and a missing one is no empty street', async () => {
  const half = (json) => ({ car_park: json.car_park.filter((_, i) => i % 2 === 0) });
  const page = pageWith(network({ more: { vacancy: () => half(vacancy()), info: () => half(info()) } }));
  await page.start();
  const { world, choice } = page.view();
  assert.ok(world.few > 100 && world.few < 300, String(world.few));
  assert.equal(choice.cards.length, 7, 'the names that are missing come from our copy');
  assert.ok(choice.cards.every(({ number, verdict }) => number !== null || verdict === 'no'));
  const copy = carParksOf(packed);
  assert.equal(Object.keys(wholeList({ tdc50p8: copy.tdc50p8 }, copy)).length, 566);
});

test('one operator with a clock of tomorrow does not make all other numbers old', async () => {
  const json = vacancy();
  for (const code of ['tdc332p1', 'tdc25p46']) json.car_park.find(({ park_id: id }) => id === code).vehicle_type[0].service_category[0].lastupdate = '2026-12-26 13:00:00';
  assert.ok(Math.abs(feedTime(numbersOf(json).updated) - AT) < 5 * MINUTE);
  const page = pageWith(network({ more: { vacancy: () => json } }));
  await page.start();
  const { world, choice } = page.view();
  assert.equal(isoHk(world.at), '2026-12-25T14:34');
  assert.equal(choice.cards.find(({ code }) => code === 'tdc332p1').reason, 'old', 'its own time says nothing, so it is not green');
  assert.equal(choice.cards.find(({ code }) => code === 'tdc50p8').reason, 'still');
});

test('a clock that is wrong: the page never shows an old number as the one of now', async () => {
  // Slow by hours or years: the feed knows better.
  for (const slow of [3 * HOUR, 2 * DAY, 6 * 365 * DAY]) {
    const page = pageWith(network(), AT - slow);
    await page.start();
    const { world, choice } = page.view();
    assert.ok(Math.abs(world.at - AT) < 5 * MINUTE, isoHk(world.at));
    assert.equal(choice.cards.find(({ code }) => code === 'tdc50p8').number, 31);
    assert.equal(choice.go.name, 'apm 停車場');
    assert.ok(Math.abs(page.now() - AT) < 5 * MINUTE, 'the times of a sentence are read with the right clock, too');
  }
  // Fast by three hours: our server's own clock settles it.
  const told = pageWith(network({ date: AT }), AT + 3 * HOUR);
  await told.start();
  assert.ok(Math.abs(told.view().world.at - AT) < 2 * MINUTE);
  assert.equal(told.view().choice.go.name, 'apm 停車場');
  assert.equal(told.view().world.late, null);
  // Without it nobody can tell a fast clock from a feed that is late. Then nothing turns green, and the page says both.
  const alone = pageWith(network(), AT + 3 * HOUR);
  await alone.start();
  assert.equal(alone.view().choice.go, null);
  assert.ok(alone.view().world.late > 0);
  // The feed itself is late by three hours: the server agrees with the computer, so the numbers are old.
  const late = pageWith(network({ date: AT + 3 * HOUR }), AT + 3 * HOUR);
  await late.start();
  assert.equal(late.view().choice.go, null);
});

test('a broken store in the browser is no reason to stop', async () => {
  for (const kept of ['{', 'null', '{"1766644440000": null}', `{"${AT - HOUR}": null, "${AT - 2 * HOUR}": 5}`]) {
    const page = pageWith(network(), AT, { getItem: () => kept, setItem: () => { throw new Error('full'); } });
    await page.start();
    assert.equal(page.view().choice.go.name, 'apm 停車場', kept);
  }
  // The reading of 18:00 is needed at 19:00. What lies in its place in the browser is nothing: ask the archive.
  const net = network();
  const later = pageWith(net, parseHk('2026-12-25T19:00'), { getItem: () => `{"${parseHk('2026-12-25T18:00')}": null}`, setItem: () => {} });
  await later.start();
  assert.equal(later.view().world.missing, 0);
  assert.equal(net.asked.filter((part) => part === 'archive').length, 1);
  assert.equal(later.view().choice.cards.length, 7);
});
