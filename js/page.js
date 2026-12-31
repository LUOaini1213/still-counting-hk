// The page as one object. The buttons and the assistant call the same methods, so there is one set of rules.
//
// Every method answers with plain data: {ok, say, ...}. Nothing throws for bad input. The rules themselves are in js/rules.js:
// here nobody can choose a car park that did not pass.
import { createFeed } from './feed.js';
import { LINE_M_PER_MIN, MOST_STOPS, WALK_M } from './read.js';
import { askGovernment, makeIndex, resolve, search, setSigns } from './places.js';
import { bays, choose, mayChoose, near, RULES, sinceOf } from './rules.js';
import { hhmm, TEXTS } from './texts.js';
import { clockText, HOUR, isoHk, MINUTE, minuteOfDay } from './time.js';
import { archiveLink } from './feed.js';

/** The page opens in Kwun Tong: there one number has been the same since 10 November 2026. The same row as in data/places.json, so that the first picture does not wait for it. */
export const FIRST_PLACE = Object.freeze({ kind: 'station', tc: '觀塘站', en: 'Kwun Tong Station', dtc: '觀塘區', den: 'Kwun Tong', lat: 22.31209, lon: 114.22649 });
const REFRESH_MS = 2 * MINUTE;

const isPlace = (place) => typeof place?.lat === 'number' && typeof place.lon === 'number' && place.lat > 22.1 && place.lat < 22.6 && place.lon > 113.8 && place.lon < 114.5;
const isHeight = (m) => typeof m === 'number' && m >= RULES.lowestM && m <= RULES.highestM;
const isWalk = (m) => typeof m === 'number' && m >= WALK_M[0] && m <= WALK_M[1];

/**
 * @param {object} [parts] stand-ins for tests
 * @param {object} [parts.feed] from createFeed()
 * @param {() => number} [parts.now]
 */
export function createPage({ feed, now = () => Date.now() } = {}) {
  const state = {
    lang: 'zh', mode: 'live', status: 'loading', world: null, checking: false, stale: false, forced: false,
    place: FIRST_PLACE, carM: RULES.carM, walkM: RULES.nearM, wide: false, picked: null,
    plan: null, look: null, busy: false,
  };
  const listeners = new Set();
  const tell = (what) => { for (const listener of listeners) listener(what); };
  const t = () => TEXTS[state.lang];
  let index = [];
  let withSchools = false;

  // ------------------------------------------------------------ what is near a place

  const nameOf = (code, lang = state.lang) => TEXTS[lang].name(state.world.carParks[code]);

  /** Give a card everything that a sentence about it needs. */
  function full(card, carM) {
    const since = sinceOf(state.world.readings.line(card.code));
    const more = { ...card, shows: state.world.shows[card.code] ?? null, since };
    return { ...more, name: nameOf(card.code), why: t().why(more, { carM, now: state.world.at, since }), at: state.world.carParks[card.code] };
  }

  /** All car parks near a place, and the choice. `picked` counts only when that car park passes. */
  function around(place, { carM, nearM, picked = null }) {
    const cards = near(place, { carM, nearM }, state.world).map((card) => full(card, carM));
    const found = choose(cards);
    if (picked && mayChoose(cards, picked) && found.go?.code !== picked) {
      const go = cards.find(({ code }) => code === picked);
      return { cards, ...found, go, backup: cards.find((card) => card.verdict === 'yes' && card !== go) ?? null, picked: true };
    }
    return { cards, ...found, picked: false };
  }

  const nearM = () => (state.wide ? RULES.widerM : state.walkM);
  const here = () => around(state.place, { carM: state.carM, nearM: nearM(), picked: state.picked });

  /** The nearest one within 800 m that passes, when there is none in the distance that the driver has chosen. */
  function widerThan(found, place) {
    const go = found.go ? null : choose(near(place, { carM: state.carM, nearM: RULES.widerM }, state.world)).go;
    return go && full(go, state.carM);
  }

  /** One stop of the plan with its car parks, worked out from the numbers that the page has now. */
  function stopNow(stop) {
    const found = around(stop.place, { carM: state.carM, nearM: state.walkM, picked: stop.picked });
    return { ...stop, ...found, wider: widerThan(found, stop.place) };
  }

  // ------------------------------------------------------------ sentences about a choice

  /** `wider` null = nobody passes within 800 m either. Left out = nobody has looked. */
  function sayChoice({ cards, go, backup, ask, biggest, wider }, place, walkM, lang = state.lang) {
    const words = TEXTS[lang];
    const name = (card) => nameOf(card.code, lang);
    const said = [];
    if (!cards.length) said.push(words.noneNear(words.name(place), walkM));
    else if (!go) said.push(words.sayNone(words.name(place), walkM));
    if (go) said.push(words.sayGo(go, name(go)));
    if (go) said.push(backup ? words.sayBackup(backup, name(backup)) : words.stopNoBackup);
    if (biggest && biggest.verdict === 'no') said.push(words.sayNot(biggest, name(biggest)));
    if (!go && wider === null && walkM < RULES.widerM) said.push(words.sayNoneWider);
    if (!go && ask) said.push(words.askNearest(ask, name(ask)));
    return said.join(lang === 'zh' ? '' : ' ');
  }

  // ------------------------------------------------------------ loading

  let turn = 0;
  /** Take the numbers of now, or the saved ones. Numbers that are on the page stay there until newer ones are here. */
  async function load(mode) {
    turn += 1;
    const mine = turn;
    state.busy = true;
    if (!state.world || state.mode !== mode) state.status = 'loading';
    state.mode = mode;
    tell('busy');
    const put = (world, more = {}) => {
      if (mine !== turn) return false;
      Object.assign(state, { world, status: 'ready', checking: false, stale: false, forced: false, ...more });
      return true;
    };
    if (mode === 'saved') {
      const world = await feed.savedMoment();
      if (mine !== turn) return;
      state.busy = false;
      if (world) put(world);
      else state.status = 'failed';
      tell('world');
      return;
    }
    const old = state.world?.kind === 'live' ? state.world : null;
    const world = await feed.live((early) => { if (!old && put(early, { checking: true })) tell('world'); }).catch((problem) => { console.warn('The live numbers could not be read.', problem); return null; });
    if (mine !== turn) return;
    state.busy = false;
    if (world) {
      put(world);
      tell('world');
      if (!world.listed) {
        const list = await feed.fullList(world);
        if (list && put(list)) tell('world');
      }
    } else if (old) {
      state.stale = true;
      tell('world');
    } else {
      const saved = await feed.savedMoment();
      if (saved) put(saved, { forced: true });
      else if (mine === turn) state.status = 'failed';
      tell('world');
    }
  }

  // ------------------------------------------------------------ the places

  /** Stations, well-known places and car parks. Schools come when somebody types. */
  async function openPlaces(schools = false) {
    const [places, copy, more] = await Promise.all([feed.own('places.json'), feed.own('carparks.json'), schools || withSchools ? feed.own('schools.json') : null]);
    if (!places) return index;
    setSigns(places.signs);
    withSchools ||= Boolean(more);
    const carParks = state.world?.carParks ?? Object.fromEntries(Object.entries(copy?.cp ?? {}).map(([code, [tc, en, dtc, den, lat, lon]]) => [code, { tc, en, dtc, den, lat, lon }]));
    index = makeIndex({ places: places.places, schools: more?.places, carParks });
    return index;
  }

  const page = {
    get texts() { return t(); },
    get lang() { return state.lang; },

    /** @param {(what: string) => void} listener called after each change: busy, world, place, settings, plan, look, lang */
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },

    setLang(lang) {
      state.lang = TEXTS[lang] ? lang : 'zh';
      tell('lang');
    },

    start: () => load(state.mode === 'saved' ? 'saved' : 'live'),
    setMode: (mode) => load(mode === 'saved' ? 'saved' : 'live'),

    /** Called now and then: reads the numbers again when they are older than two minutes. */
    async tick() {
      if (state.mode === 'live' && !state.busy && state.world && (state.forced || Math.abs(now() - (state.world.read ?? state.world.at)) > REFRESH_MS)) await load('live');
    },

    /** Everything that js/main.js draws. */
    view() {
      const { world } = state;
      const base = { ...state, nearM: nearM(), now: world?.at ?? now() };
      if (!world) return { ...base, choice: null, shown: [], planned: null };
      const choice = here();
      const shown = bays(choice.cards, choice);
      // Before somebody looks farther, the page says what is there.
      const far = choice.go || state.wide || state.walkM >= RULES.widerM ? null : near(state.place, { carM: state.carM, nearM: RULES.widerM }, world);
      const wider = far && { pass: far.filter(({ verdict }) => verdict === 'yes').length, ask: far.filter(({ verdict }) => verdict === 'ask').length };
      return { ...base, choice, shown, wider, planned: state.plan && { ...state.plan, heard: state.plan.heard?.(t()) ?? null, notes: state.plan.notes?.(t()) ?? [], stops: state.plan.stops.map(stopNow) }, lookInfo: state.look && page.pastOf(state.look.code) };
    },

    // ---------------------------------------------------------- places

    openPlaces,
    search: (text, limit) => search(text, index, limit),
    resolve: (text) => resolve(text, index),
    get index() { return index; },
    /** Sends the typed text to the government's address lookup. Only a press on its button calls this, never the assistant. */
    askGovernment: (text) => askGovernment(text, state.lang),

    // ---------------------------------------------------------- settings and the place

    setPlace(place) {
      if (!isPlace(place)) return { ok: false, say: t().sayUnknown('') };
      Object.assign(state, { place, wide: false, picked: null, look: null });
      tell('place');
      return page.result();
    },

    /** Height of the car in metres and the walk in metres. A value that is left out stays as it is. */
    setWishes({ carM, walkM } = {}) {
      if (carM !== undefined && carM !== null) {
        const m = Math.round(carM * 100) / 100;
        if (!isHeight(m)) return { ok: false, say: `${RULES.lowestM.toFixed(2)}–${RULES.highestM.toFixed(2)} m` };
        state.carM = m;
      }
      if (walkM !== undefined && walkM !== null) {
        if (!isWalk(walkM)) return { ok: false, say: `${WALK_M[0]}–${WALK_M[1]} m` };
        Object.assign(state, { walkM: Math.round(walkM), wide: false });
      }
      tell('settings');
      return { ok: true };
    },

    /** Look at everything within 800 m, or go back. */
    widen(wide = true) {
      state.wide = Boolean(wide);
      tell('place');
      return page.result();
    },

    /**
     * Choose another car park, for the open place or for a stop of the plan. Only one that passes every check.
     *
     * @param {string} code
     * @param {number|null} [n] the number of the stop
     */
    pick(code, n = null) {
      if (!state.world || state.checking) return { ok: false, say: t().sayBusy };
      const stop = n === null ? null : state.plan?.stops.find((one) => one.n === n);
      if (n !== null && !stop) return { ok: false, say: t().stopAt({ n, at: null }) };
      const { cards } = stop ? stopNow(stop) : here();
      const card = cards.find((one) => one.code === code);
      if (!card) return { ok: false, say: t().sayUnknown(state.world.carParks[code] ? nameOf(code) : '') };
      if (!mayChoose(cards, code)) return { ok: false, say: t().sayRefused(card.name, card.why), card };
      if (stop) stop.picked = code;
      else state.picked = code;
      tell(stop ? 'plan' : 'place');
      return { ok: true, say: t().sayPicked(card.name), card };
    },

    /** What the page says about the open place. */
    result(lang = state.lang) {
      if (!state.world || state.checking) return { ok: false, say: TEXTS[lang].sayBusy };
      const found = here();
      const wider = widerThan(found, state.place);
      return { ok: true, say: sayChoice({ ...found, wider }, state.place, nearM(), lang), ...found, wider };
    },

    /** The same for any place, without showing it. The bridge for other websites uses it, too. */
    check(place, { carM = state.carM, walkM = state.walkM } = {}, lang = state.lang) {
      if (!state.world || state.checking) return { ok: false, say: TEXTS[lang].sayBusy };
      if (!isPlace(place) || !isHeight(carM) || !isWalk(walkM)) return { ok: false, say: TEXTS[lang].sayUnknown('') };
      const found = around(place, { carM, nearM: walkM });
      return { ok: true, say: sayChoice(found, place, walkM, lang), ...found };
    },

    // ---------------------------------------------------------- the plan

    /**
     * Plan the parking for the places that the driver has named.
     *
     * @param {{place: object, at: number|null}[]} stops one to four, at = minute of the day
     * @param {{heard?: ((texts: object) => string)|null, notes?: ((texts: object) => string[])|null, missing?: object[], text?: string, by?: 'code'|'model'}} [about]
     *   heard = writes what the reader found, for the line above the plan. notes = what it could not read. missing, text = the names that are not
     *   in the lists, and the sentence, for the buttons
     */
    planStops(stops, { heard = null, notes = null, missing = [], text = '', by = 'code' } = {}) {
      if (!Array.isArray(stops) || !stops.length || stops.length > MOST_STOPS || !stops.every(({ place, at }) => isPlace(place) && (at === null || (Number.isInteger(at) && at >= 0 && at < 1440)))) return { ok: false, say: t().notHeard };
      if (!state.world || state.checking) return { ok: false, say: t().sayBusy };
      state.plan = { stops: stops.map(({ place, at }, i) => ({ n: i + 1, place, at, picked: null })), heard, notes, missing, text, by };
      tell('plan');
      return page.planResult();
    },

    planResult(lang = state.lang) {
      if (!state.plan) return { ok: false, say: TEXTS[lang].notHeard };
      if (!state.world || state.checking) return { ok: false, say: TEXTS[lang].sayBusy };
      const stops = state.plan.stops.map(stopNow);
      return { ok: true, say: `${page.sayOver(stops.map(({ at }) => at), lang)}${TEXTS[lang].planNote(state.world.at)}`, stops: stops.map((stop) => ({ ...stop, say: sayChoice(stop, stop.place, state.walkM, lang) })) };
    },

    /** A sentence about the times that are over already, or nothing. The numbers are from now, whatever time the driver has named. */
    sayOver(minutes, lang = state.lang) {
      const { world } = state;
      const over = world?.kind === 'live' ? minutes.filter((at) => at !== null && at < minuteOfDay(world.at)).map(hhmm) : [];
      return over.length ? `${TEXTS[lang].sayOver(over, world.at)}${lang === 'zh' ? '' : ' '}` : '';
    },

    closePlan() {
      state.plan = null;
      tell('plan');
    },

    /** The plan as a text for a driver: time, car park, reason, a link to a map. */
    planText() {
      const words = t();
      const { stops } = page.planResult();
      const map = (card) => `https://www.google.com/maps/search/?api=1&query=${card.at.lat},${card.at.lon}`;
      const lines = stops.map((stop) => [`${words.stopAt(stop)} ${words.name(stop.place)}`, stop.say, stop.go && map(stop.go)].filter(Boolean).join('\n'));
      return [`${words.planCopy} (${words.settingsSay(state.carM, state.walkM)})`, ...lines, ...(state.plan.notes?.(words) ?? []), `${page.sayOver(stops.map(({ at }) => at))}${words.planNote(state.world.at)}`].join('\n\n');
    },

    // ---------------------------------------------------------- the past of one number

    /** What our readings say about one car park, with links to the official files. Changes nothing. */
    pastOf(code, lang = state.lang) {
      const words = TEXTS[lang];
      const readings = state.world?.readings.line(code);
      if (!readings || !state.world.carParks[code]) return { ok: false, say: words.sayUnknown('') };
      const known = readings.line.filter(({ value }) => value !== null);
      const since = sinceOf(readings);
      const at = state.world.at;
      const name = nameOf(code, lang);
      if (!since) return { ok: true, code, name, say: words.lookNone, number: null, steps: [], values: readings.line };
      const number = known.at(-1).value;
      const values = known.map(({ value }) => value);
      const same = at - since.since >= 24 * HOUR;
      const said = same
        ? [words.lookSame(number, words.dateText(since.since, at), since.readings), since.before === null ? words.lookNoBefore : words.lookBefore(since.before, words.stampText(since.beforeAt, at)), words.lookUnknown]
        : [words.lookMoves(Math.min(...values), Math.max(...values), values.length)];
      // The dates worth opening: the last other number, the first equal one, one in the middle, the last one. All are readings that we took.
      const old = known.filter((one) => one.at < at && one.at % (15 * MINUTE) === 0);
      const steps = same
        ? [since.beforeAt && { at: since.beforeAt, value: since.before }, { at: since.since, value: number }, old.at(-8), old.at(-1)]
        : [old.at(-5), old.at(-4), old.at(-3), old.at(-2), old.at(-1)];
      const seen = new Set();
      return {
        ok: true, code, name, number, same, since, say: said.join(lang === 'zh' ? '' : ' '), values: readings.line, now: at,
        steps: steps.filter((step) => step && step.at < at && !seen.has(step.at) && seen.add(step.at)).sort((a, b) => a.at - b.at).map((step) => ({ ...step, link: archiveLink(step.at) })),
      };
    },

    /** Show the past of a number, and read the same minutes once more from the official archive. */
    async lookBack(code) {
      const past = page.pastOf(code);
      if (!past.ok) return past;
      const look = { code, asked: past.steps.length, answers: {}, done: past.steps.length === 0 };
      state.look = look;
      tell('look');
      await Promise.all(past.steps.map(async ({ at }) => {
        const read = await feed.readPast(at);
        look.answers[at] = read ? read.numbers[code] ?? null : undefined;
        if (state.look === look) tell('look');
      }));
      look.done = true;
      if (state.look === look) tell('look');
      return { ...past, official: past.steps.filter(({ at, value }) => look.answers[at] === value).length };
    },

    closeLook() {
      state.look = null;
      tell('look');
    },

    // ---------------------------------------------------------- for the assistant

    /** The state in a short form that a model may read. */
    getState(lang = state.lang) {
      const { world } = state;
      const words = TEXTS[lang];
      return {
        ok: Boolean(world) && !state.checking,
        showing: world ? words.at({ kind: world.kind, at: world.at, now: now() }) : words.reading,
        is_live: world?.kind === 'live',
        time: world ? clockText(world.at) : null,
        date: world ? isoHk(world.at).slice(0, 10) : null,
        place: words.name(state.place), car_height_m: state.carM, walk_m: nearM(),
        has_plan: Boolean(state.plan),
      };
    },
    minutesToMetres: (minutes) => Math.min(WALK_M[1], Math.max(WALK_M[0], Math.round(minutes * LINE_M_PER_MIN))),
    /** For tests and for the assistant: a copy of the settings. */
    get settings() { return { carM: state.carM, walkM: state.walkM, place: state.place, mode: state.mode }; },
    get world() { return state.world; },
    /** The time of this moment: the clock of the computer, put right when the numbers showed that it is wrong. */
    now: () => (state.world?.kind === 'live' ? state.world.at + now() - (state.world.read ?? state.world.at) : now()),
    nameOf,
  };
  return page;
}

let store = null;
try { store = globalThis.localStorage ?? null; } catch { /* a browser that keeps nothing */ }

/** The one page object of this site. */
export const page = createPage({ feed: createFeed({ store }) });
