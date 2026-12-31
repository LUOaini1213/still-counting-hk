// The rules of this site: which car park near a place passes, and why the others do not.
//
// They are the rules of src/count.py and src/near.py, written once more for the browser. tests/parity.test.mjs compares both for
// 1,000 places, four heights and two distances. Plain functions: nothing here touches the page or the network.
//
// What a number does is read from the readings of the 24 hours before (one every six hours, the first at least 24 hours back, at
// most one may be missing). "still" = it was the same in all of them. We know only that. We do not know why, and it may be right.
import { HOUR, MINUTE, parseHk } from './time.js';

export const RULES = Object.freeze({
  enough: 5, // free spaces that a car park must show
  spareM: 0.05, // room above the roof
  freshMin: 60, // the update time may be this old
  nearM: 400, // straight line
  widerM: 800,
  carM: 2.0, // a van
  lowestM: 1.0,
  highestM: 4.5,
});
/** A height limit outside of this is no limit in metres. The official list has 1.50 to 5.50 m. Then the car park counts as one without a listed limit. */
const LIMIT_M = [1, 8];
const asLimit = (value) => { const m = typeof value === 'number' || typeof value === 'string' ? Number(value) : NaN; return m >= LIMIT_M[0] && m <= LIMIT_M[1] ? m : null; };

const DAY_H = 24;
/** All car parks of one operator (this start of the code) never show more than 30. We read "30" as "30 or more". */
const CAP_30 = /^tdc14p/;
const TIMES_AT_99 = 10;

// ---------------------------------------------------------------- the height limit

const OTHER_VEHICLES = ['貨車', '貨櫃', '巴士', '上落貨', '卸貨'];

/**
 * The height limit for a car or a small van in metres, or null when none is listed.
 *
 * For many car parks the field says 0 and the limit stands in the text beside it. The text can hold several limits: the ones that
 * name 私家車 (private cars) count, without them the ones for floors or the entrance, and of two such limits the lower one.
 *
 * @param {{height: number, remark_tc: string}} carPark one entry of basic_info_all.json
 */
export function heightOf(carPark) {
  if (carPark.height) return asLimit(carPark.height);
  const text = typeof carPark.remark_tc === 'string' ? carPark.remark_tc : '';
  const found = /^高度限制[:\uff1a] *(?:高度限制)? *(\d(?:\.\d+)?)/.exec(text);
  if (found) return asLimit(found[1]);
  const lines = text.replace(/<[^>]+>/g, '\n');
  const limits = [...lines.matchAll(/(\d(?:\.\d+)?) *米? *[(（]([^\n]*)/g)].map((one) => [Number(one[1]), one[2]]).filter(([, about]) => about.includes('適用於'));
  const cars = limits.filter(([, about]) => about.includes('私家車'));
  const floors = limits.filter(([, about]) => !OTHER_VEHICLES.some((word) => about.includes(word)));
  const of = cars.length ? cars : floors;
  return of.length ? asLimit(Math.min(...of.map(([limit]) => limit))) : null;
}

// ---------------------------------------------------------------- the readings of one car park

/** "31*95 30 -*2" → [31 (95 times), 30, null, null] */
export function spread(text) {
  const out = [];
  for (const part of (text ?? '').split(' ')) {
    if (!part) continue;
    const [value, many = 1] = part.split('*');
    for (let i = 0; i < Number(many); i += 1) out.push(value === '-' ? null : Number(value));
  }
  return out;
}

/**
 * All readings that the page has: our record of 28 days, what it got from the official archive itself, and the reading of now.
 *
 * @param {{times: string[], cp: object}} packed data/record.json
 * @param {{at: number, numbers: Object<string, number>}[]} [more] later readings, in any order. Times that the record has are left out
 */
export function readingsOf(packed, more = []) {
  const times = packed.times.map(parseHk);
  const have = new Set(times);
  const later = more.filter(({ at }) => !have.has(at)).sort((a, b) => a.at - b.at);
  const lines = new Map();
  return {
    /** The time of each reading, oldest first. */
    times: [...times, ...later.map(({ at }) => at)].sort((a, b) => a - b),
    /** What one car park showed: {at, value}[] with value null = no number, and the short form of the readings before. */
    line(code) {
      if (!lines.has(code)) {
        const entry = packed.cp[code] ?? {};
        const values = spread(entry.n);
        const line = [...times.map((at, i) => ({ at, value: values[i] ?? null })), ...later.map(({ at, numbers }) => ({ at, value: numbers[code] ?? null }))].sort((a, b) => a.at - b.at);
        const [highest, left, times99, last, since, many, before, beforeAt] = entry.p ?? [];
        lines.set(code, { line, past: entry.p ? { highest, left: Boolean(left), times99, last, since: parseHk(since), many, before, beforeAt: parseHk(beforeAt), lastAt: parseHk(entry.e) } : null });
      }
      return lines.get(code);
    },
  };
}

/** true: the same number for 24 hours or longer. false: another number in this time. null: too few readings to say. */
function stands(line) {
  const { at, value } = line.at(-1);
  if (value === null) return null;
  const ago = line.slice(0, -1).map((one) => ({ value: one.value, hours: (at - one.at) / HOUR }));
  const first = ago.findLast(({ hours }) => hours >= DAY_H && hours <= DAY_H + 6);
  if (!first) return null;
  // A reading exactly 24 hours back is in both lists of the rule and counts once.
  const seen = [first, ...ago.filter((one) => one !== first && one.hours <= DAY_H)].map((one) => one.value);
  if (seen.some((one) => one !== null && one !== value)) return false;
  return first.value !== null && seen.filter((one) => one === null).length <= 1 && seen.length >= 4 ? true : null;
}

/** Different operators, mostly large malls: the highest number we ever read is exactly 99, ten times or more. */
export function isCap99({ line, past }) {
  let highest = past?.highest ?? -1;
  let times = past?.times99 ?? 0;
  for (const { value } of line) {
    if (value === null) continue;
    highest = Math.max(highest, value);
    times += value === 99;
  }
  return highest === 99 && times >= TIMES_AT_99;
}

/** Is this number at the top of what the car park can show? Then we read it as "or more". */
export const isCap = (code, number, readings) => (number === 30 && CAP_30.test(code)) || (number === 99 && isCap99(readings));

/**
 * What the last number of a car park does.
 *
 * @param {string} code
 * @param {{line: {at: number, value: number|null}[], past: object|null}} readings see readingsOf(); the last one is the reading of now
 * @returns {string} no_number, not_compared, moves, zero, cap_30, cap_99, own_top or still
 */
export function groupOf(code, { line, past }) {
  const now = line.at(-1).value;
  if (now === null) return 'no_number';
  const same = stands(line);
  if (same === null) return 'not_compared';
  if (!same) return 'moves';
  if (now === 0) return 'zero';
  if (now === 30 && CAP_30.test(code)) return 'cap_30';
  if (now === 99 && isCap99({ line, past })) return 'cap_99';
  // Its own highest number, and it went away from it and came back: all spaces free, or a cap.
  const values = line.map((one) => one.value).filter((value) => value !== null);
  if (now >= Math.max(past?.highest ?? 0, ...values)) {
    const away = values.findLastIndex((value) => value !== now);
    const before = away >= 0 ? values.slice(0, away).includes(now) || past?.highest === now : past?.highest === now && past.left;
    if (before) return 'own_top';
  }
  return 'still';
}

/**
 * Since when the number is the same, in every reading that we have.
 *
 * @returns {{since: number, readings: number, before: number|null, beforeAt: number|null}|null} before = the last other number and its time
 */
export function sinceOf({ line, past }) {
  const known = line.filter(({ value }) => value !== null);
  const now = known.at(-1)?.value;
  if (now === undefined) return null;
  const other = known.findLastIndex(({ value }) => value !== now);
  const run = known.slice(other + 1);
  if (other >= 0) return { since: run[0].at, readings: run.length, before: known[other].value, beforeAt: known[other].at };
  if (!past) return { since: run[0].at, readings: run.length, before: null, beforeAt: null };
  if (past.last !== now) return { since: run[0].at, readings: run.length, before: past.last, beforeAt: past.lastAt };
  return { since: past.since, readings: run.length + past.many, before: past.before, beforeAt: past.beforeAt };
}

// ---------------------------------------------------------------- one car park

/** Whole minutes up to 60. Half a minute is rounded down, as Python does it. */
export const isFresh = (updated, at) => updated !== null && (at - updated) / MINUTE <= RULES.freshMin + 0.5;

/**
 * One car park against all checks. The first check that does not pass gives the reason.
 *
 * @param {{number: number|null, group: string, fresh: boolean, limit: number|null}} known
 * @param {number} carM height of the car in metres
 * @returns {{verdict: 'yes'|'ask'|'no', reason: string}} ask = everything passes, but no height limit is listed
 */
export function verdictOf({ number, group, fresh, limit }, carM) {
  if (number === null) return { verdict: 'no', reason: 'no_number' };
  if (group === 'still') return { verdict: 'no', reason: 'still' };
  if (!fresh) return { verdict: 'no', reason: 'old' };
  if (number < RULES.enough) return { verdict: 'no', reason: 'few' };
  if (limit !== null && limit < carM + RULES.spareM - 1e-9) return { verdict: 'no', reason: limit >= carM ? 'tight' : 'low' };
  if (group === 'not_compared') return { verdict: 'no', reason: 'not_compared' };
  return limit === null ? { verdict: 'ask', reason: 'unlisted' } : { verdict: 'yes', reason: 'passes' };
}

/** Metres in a straight line. */
export function metres(a, b) {
  const [lat1, lon1, lat2, lon2] = [a.lat, a.lon, b.lat, b.lon].map((degrees) => (degrees * Math.PI) / 180);
  const h = Math.sin((lat2 - lat1) / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin((lon2 - lon1) / 2) ** 2;
  return 2 * 6371008.8 * Math.asin(Math.sqrt(h));
}

// ---------------------------------------------------------------- all car parks near a place

/**
 * Every car park near a place with its verdict, the nearest one first.
 *
 * @param {{lat: number, lon: number}} place
 * @param {{carM?: number, nearM?: number}} wishes
 * @param {{at: number, carParks: Object<string, object>, readings: object, updated: Object<string, number|null>}} known carParks: code →
 *   {lat, lon, limit}. readings: see readingsOf(), its last reading is the one of now. updated: code → the operator's update time
 */
export function near(place, { carM = RULES.carM, nearM = RULES.nearM } = {}, known) {
  const found = [];
  for (const [code, carPark] of Object.entries(known.carParks)) {
    const far = metres(place, carPark);
    if (far <= nearM) found.push({ code, far });
  }
  found.sort((a, b) => a.far - b.far || (a.code < b.code ? -1 : 1));
  return found.map(({ code, far }) => {
    const { limit } = known.carParks[code];
    const readings = known.readings.line(code);
    const number = readings.line.at(-1).value;
    const group = groupOf(code, readings);
    const updated = known.updated[code] ?? null;
    return { code, metres: Math.round(far), number, orMore: number !== null && isCap(code, number, readings), limit, group, updated, ...verdictOf({ number, group, fresh: isFresh(updated, known.at), limit }, carM) };
  });
}

/**
 * Where to go: the nearest car park that passes every check, and the next one as a second choice.
 *
 * @param {object[]} cards from near()
 * @returns {{go: object|null, backup: object|null, ask: object|null, biggest: object|null}} ask = the nearest one that passes, but lists no
 *   height limit. biggest = the one with the biggest number above 0, of two equal ones the nearer one: what a driver would pick by the number alone
 */
export function choose(cards) {
  const [go = null, backup = null] = cards.filter(({ verdict }) => verdict === 'yes');
  const ask = cards.find(({ verdict }) => verdict === 'ask') ?? null;
  const biggest = cards.reduce((best, card) => ((card.number ?? 0) > (best?.number ?? 0) ? card : best), null);
  return { go, backup, ask, biggest };
}

/** May this car park be chosen? Only when it passes every check. Neither a sentence nor an AI model can change that. */
export const mayChoose = (cards, code) => cards.some((card) => card.code === code && card.verdict === 'yes');

/**
 * The bays that are painted, at most four, the biggest number first: always the one to go to and the second choice, then the
 * biggest numbers, and without a green one also the nearest one with an unlisted limit.
 */
export function bays(cards, { go, backup, ask }, most = 4) {
  const byNumber = [...cards].sort((a, b) => (b.number ?? -1) - (a.number ?? -1) || a.metres - b.metres);
  const must = (go ? [go, backup] : [ask]).filter(Boolean);
  const rest = byNumber.filter((card) => !must.includes(card)).slice(0, Math.max(0, most - must.length));
  return byNumber.filter((card) => must.includes(card) || rest.includes(card));
}
