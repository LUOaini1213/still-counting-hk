// Reads the official files, straight from the visitor's browser. There is no server of ours in between.
//
//   vacancy_all.json      the numbers of this moment (Transport Department, about 6 KB on the line)
//   basic_info_all.json   names, places and height limits (about 110 KB on the line)
//   historical archive    the numbers of the last 24 hours that data/record.json does not have yet
//
// All three answer other websites (Access-Control-Allow-Origin: *) and need no key. Each question has a time limit. When the numbers
// of now do not come, the page shows the saved reading of 25 December 2026 with its date, and sends nobody anywhere.
import { DAY, HOUR, isoHk, MINUTE, parseHk, sixHourSteps } from './time.js';
import { heightOf, readingsOf } from './rules.js';

const BASE = 'https://resource.data.one.gov.hk/td/carpark/';
export const OFFICIAL = Object.freeze({ vacancy: `${BASE}vacancy_all.json`, info: `${BASE}basic_info_all.json` });
export const LIMITS_MS = Object.freeze({ vacancy: 9_000, info: 20_000, archive: 12_000, own: 15_000, clock: 4_000 });
/** The official numbers change about once a minute. */
export const FRESH_MS = 60_000;

/** The address of the official reading of a past minute. The archive has one for each quarter of an hour. */
export const archiveLink = (at) => `https://api.data.gov.hk/v1/historical-archive/get-file?url=${encodeURIComponent(OFFICIAL.vacancy)}&time=${isoHk(at).replace(/[-:]/g, '').replace('T', '-')}`;

/** Every code of the official list has a digit. So a name such as "constructor" is no code. */
const CODE = /^(?=.*\d)[\w-]{1,24}$/;

/**
 * The numbers for private cars by the hour from an answer of the feed.
 *
 * @param {*} json vacancy_all.json, of now or of the archive
 * @returns {{numbers: Object<string, number>, shows: Object<string, string>, updated: Object<string, number|null>}|null} numbers: only actual
 *   numbers. shows: what the others say instead ("-1" no data, "B" only yes or no, "C" closed). null when the answer has another form
 */
export function numbersOf(json) {
  if (!Array.isArray(json?.car_park)) return null;
  const out = { numbers: {}, shows: {}, updated: {} };
  for (const carPark of json.car_park) {
    const code = carPark?.park_id;
    if (typeof code !== 'string' || !CODE.test(code) || !Array.isArray(carPark.vehicle_type)) continue;
    const entry = carPark.vehicle_type.filter((kind) => kind?.type === 'P').flatMap((kind) => kind.service_category ?? []).find((service) => service?.category === 'HOURLY');
    if (!entry) continue;
    const { vacancy_type: type, vacancy } = entry;
    if (type === 'A' && Number.isInteger(vacancy) && vacancy >= 0 && vacancy < 100_000) out.numbers[code] = vacancy;
    else out.shows[code] = type === 'A' ? '-1' : ['B', 'C'].includes(type) ? type : '?';
    out.updated[code] = parseHk(entry.lastupdate);
  }
  return Object.keys(out.numbers).length > 50 ? out : null;
}

const inHongKong = (lat, lon) => lat > 22.1 && lat < 22.6 && lon > 113.8 && lon < 114.5;

/** A name as the page shows it and as a model reads it: one line, without signs that nobody sees, and not longer than a name is. */
const cleanName = (text) => (typeof text === 'string' ? text.replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\s]+/gu, ' ').trim().slice(0, 80) : '');

/** Names, places and limits from basic_info_all.json, or null when the answer has another form. */
export function carParksFrom(json) {
  if (!Array.isArray(json?.car_park)) return null;
  const out = {};
  for (const one of json.car_park) {
    if (typeof one?.park_id !== 'string' || !CODE.test(one.park_id) || !inHongKong(one.latitude, one.longitude)) continue;
    const [tc, en] = [cleanName(one.name_tc), cleanName(one.name_en)];
    out[one.park_id] = { tc: tc || en || `停車場 ${one.park_id}`, en: en || tc || `Car park ${one.park_id}`, dtc: cleanName(one.district_tc), den: cleanName(one.district_en), lat: one.latitude, lon: one.longitude, limit: heightOf(one) };
  }
  return Object.keys(out).length > 50 ? out : null;
}

/** Half a list must not look like an empty street: what the official list of this moment lacks comes from our copy, when much of it is missing. */
export const wholeList = (list, copy) => (Object.keys(list).length < 0.8 * Object.keys(copy).length ? { ...copy, ...list } : list);

/** The same from our own copy, data/carparks.json. */
export const carParksOf = (packed) => Object.fromEntries(Object.entries(packed.cp).map(([code, [tc, en, dtc, den, lat, lon, limit]]) => [code, { tc, en, dtc, den, lat, lon, limit }]));

/** The world at the saved moment, 25 December 2026, 14:34: nothing in it is from now. */
export function worldOf({ saved, carParks }) {
  const at = parseHk(saved.at);
  const numbers = {};
  const shows = {};
  const updated = {};
  for (const [code, [shown, time]] of Object.entries(saved.reading)) {
    if (Number.isInteger(shown)) numbers[code] = shown;
    else shows[code] = shown;
    updated[code] = parseHk(time);
  }
  return { kind: 'saved', at, carParks, listed: null, updated, shows, readings: readingsOf(saved, [{ at, numbers }]), missing: 0 };
}

/**
 * The time that the feed itself shows: the tenth newest update time. One operator with a wrong clock cannot move it.
 *
 * @param {Object<string, number|null>} updated
 * @returns {number} 0 when there are no update times
 */
export const feedTime = (updated) => Object.values(updated).filter((time) => time !== null).sort((a, b) => b - a).slice(0, 10).at(-1) ?? 0;

/** The readings of the last 30 hours that the rule needs and the record does not have. */
export function missingSteps(packed, at) {
  const have = new Set(packed.times.map(parseHk));
  // The rule wants one reading that is 24 to 30 hours old and all later ones.
  return sixHourSteps(at - 30 * HOUR, at - 1).filter((time) => !have.has(time));
}

const KEEP = 'still-counting-hk-readings';

/**
 * @param {object} [parts] stand-ins for tests
 * @param {Function} [parts.fetch]
 * @param {() => number} [parts.now] the clock of the computer
 * @param {Storage|null} [parts.store] where the readings of the archive are kept for the next visit
 */
export function createFeed({ fetch = (...args) => globalThis.fetch(...args), now = () => Date.now(), store = null } = {}) {
  /** Load JSON within a time limit. The limit covers the whole answer. Gives null instead of an error. */
  async function load(url, limit) {
    const control = new AbortController();
    const timer = setTimeout(() => control.abort(), limit);
    try {
      const answer = await fetch(url, url.startsWith('http') && !url.startsWith(globalThis.location?.origin ?? ' ') ? { signal: control.signal, credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store' } : { signal: control.signal });
      if (!answer.ok) return null;
      return JSON.parse((await answer.text()).replace(/^\ufeff/, ''));
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  const once = new Map();
  /** One of our own data files. Each is loaded once; after a failure it can be asked for again. */
  function own(name) {
    if (!once.has(name)) {
      once.set(name, load(new URL(`../data/${name}`, import.meta.url).href, LIMITS_MS.own).then((json) => {
        if (!json) once.delete(name);
        return json;
      }));
    }
    return once.get(name);
  }

  // Readings of the archive never change. The small numbers stay in this browser for a day and a half.
  const past = new Map();
  try {
    for (const [time, numbers] of Object.entries(JSON.parse(store?.getItem(KEEP) ?? '{}'))) if (Math.abs(now() - Number(time)) < 1.5 * DAY && numbers && typeof numbers === 'object') past.set(Number(time), Promise.resolve({ at: Number(time), numbers }));
  } catch { /* the browser keeps nothing: ask the archive again */ }

  async function keep() {
    try {
      const all = (await Promise.all(past.values())).filter((reading) => reading && now() - reading.at < 1.5 * DAY);
      store?.setItem(KEEP, JSON.stringify(Object.fromEntries(all.map(({ at, numbers }) => [at, numbers]))));
    } catch { /* the same */ }
  }

  /** The official reading of a past minute, or null. */
  function readPast(at) {
    if (!past.has(at)) {
      past.set(at, load(archiveLink(at), LIMITS_MS.archive).then((json) => {
        const read = numbersOf(json);
        if (!read) past.delete(at);
        return read && { at, numbers: read.numbers };
      }));
    }
    return past.get(at);
  }

  /** The time of the server that this page came from, or null. A browser may read that head only for its own site. */
  async function serverTime() {
    try {
      const answer = await fetch(new URL('../data/facts.json', import.meta.url).href, { method: 'HEAD', cache: 'no-store', signal: AbortSignal.timeout(LIMITS_MS.clock) });
      return Date.parse(answer.headers.get('date')) || null;
    } catch {
      return null;
    }
  }

  /**
   * What time is it? The clock of the computer, unless the feed or our server shows that it is wrong. With a slow clock old numbers would
   * look new, with a fast one new numbers would look old.
   */
  async function timeOf(updated, last) {
    const [clock, shown] = [now(), feedTime(updated)];
    const server = Math.abs(clock - shown) > 10 * MINUTE ? await serverTime() : null;
    const best = server !== null && Math.abs(server - clock) > 2 * MINUTE ? server : clock;
    return { clock, shown, at: Math.max(best, shown, last + MINUTE) };
  }

  /** Names and limits: the official file when it is here, else our copy. */
  let listed = null;
  function askInfo() {
    listed ??= load(OFFICIAL.info, LIMITS_MS.info).then((json) => {
      const carParks = carParksFrom(json);
      if (!carParks) listed = null;
      return carParks && { carParks, at: now() };
    });
    return listed;
  }

  /**
   * The numbers of now and everything that the rules need.
   *
   * @param {(world: object) => void} [early] gets the numbers as soon as they are here, while the checks still wait for the archive
   * @returns {Promise<object|null>} the world, or null when the feed gave no numbers
   */
  async function live(early) {
    const [record, copy] = [own('record.json'), own('carparks.json')];
    const info = askInfo();
    const read = numbersOf(await load(OFFICIAL.vacancy, LIMITS_MS.vacancy));
    const [packed, saved] = await Promise.all([record, copy]);
    if (!read || !packed || !saved) return null;
    const { clock, shown, at } = await timeOf(read.updated, Math.max(...packed.times.map(parseHk)));
    // An update time that is still to come says nothing about the age of a number.
    const updated = Object.fromEntries(Object.entries(read.updated).map(([code, time]) => [code, time !== null && time <= at + 10 * MINUTE ? time : null]));
    const count = Object.keys(read.numbers).length;
    const usual = Object.values(packed.cp).filter(({ n }) => n && !/(?:^| )-(?:\*\d+)?$/.test(n)).length;
    const ours = carParksOf(saved);
    const wanted = missingSteps(packed, at);
    const world = (more, list) => ({
      kind: 'live', at, read: clock, late: at - shown > 20 * MINUTE ? shown : null, few: count < 0.6 * usual ? count : null,
      updated, shows: read.shows, carParks: list ? wholeList(list.carParks, ours) : ours, copy: ours, listed: list?.at ?? null,
      readings: readingsOf(packed, [...more, { at, numbers: read.numbers }]), missing: wanted.length - more.length, asked: wanted.length,
    });
    if (wanted.length && wanted.some((time) => !past.has(time))) early?.({ ...world([], null), checking: true });
    const more = (await Promise.all(wanted.map(readPast))).filter(Boolean);
    if (wanted.length) keep();
    // The official list needs a moment longer. Our copy is good enough for the first picture; page.js asks again with fullList().
    const list = await Promise.race([info, new Promise((done) => { setTimeout(done, 0, null); })]);
    return world(more, list);
  }

  /** The world again with the official names and limits, as soon as they are here. null = they did not come. */
  const fullList = async (world) => {
    const list = await askInfo();
    return list && { ...world, carParks: wholeList(list.carParks, world.copy), listed: list.at };
  };

  /** The saved moment. */
  async function savedMoment() {
    const [saved, copy] = await Promise.all([own('saved.json'), own('carparks.json')]);
    return saved && copy ? worldOf({ saved, carParks: carParksOf(copy) }) : null;
  }

  return { live, fullList, savedMoment, readPast, own, load };
}
