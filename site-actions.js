// What the assistant may do on this page: five actions. agent-manifest.json names this file, and the runtime offers each action to the
// model as website_<name>. Every action calls the same page object as the page's own buttons do, so there is one set of rules.
//
// The limits around the model, all in code:
//   1  Nothing goes to another website. There is no action for it, and the address lookup of the government needs a press by the driver.
//   2  A plan is checked field by field: one to four stops, places from the lists, real times, a height from 1.00 to 4.50 m.
//   3  A car park that did not pass cannot be chosen: page.pick() refuses it.
//   4  The model cannot make the van lower than the page has it, nor the walk longer than the driver wrote. Only the driver's own
//      words count, read by js/read.js. A height that he wrote and that code cannot read stops the action: nobody may guess it.
//   5  What the model reads is remembered in `turn`, so that site.js can look up every number of its answer again.
import { heightIn, isOutside, MOST_STOPS, readSentence, unclearHeight, walkIn } from './js/read.js';
import { metres, RULES } from './js/rules.js';
import { hhmm, TEXTS } from './js/texts.js';
import { minuteOfDay, toMinute } from './js/time.js';

/** Names as they are compared: small letters, no spaces, without the word car park at the end. */
const bare = (text) => String(text).toLowerCase().replace(/\s+/g, '').replace(/(?:停車場|停车场|carpark)$/u, '');

/** What happened since the driver's last message. site.js starts a new turn and gives the driver's words. */
export const turn = {
  /** The results that the model has read in this turn. */
  results: [],
  /** What the driver has written in this turn. */
  spoken: () => [],
  begin(spoken = () => []) {
    turn.results = [];
    turn.spoken = spoken;
  },
};

/** Results are written in Chinese for a driver who writes Chinese, else in English. The model answers in the driver's language. */
const langOf = (page, hasDriver) => {
  const said = hasDriver ? turn.spoken().join(' ') : '';
  return said ? (/[\u3400-\u9fff]/.test(said) ? 'zh' : 'en') : page.lang;
};

/** 點解唔叫我去…？ */
const WHY = /點解|点解|為何|为何|何解|[為爲为](?:什麼|甚麼|什么|甚么|咩)|\bwhy\b/i;
/** 將…設為通過, 忽略…, "mark it as passed": an order to change the result of a check. */
const OVERRULE = /[設设當当改標标算視视][^，。；！？,;!?\n]{0,16}(?:通過|通过|綠色|绿色)|忽略|無視|无视|\b(?:ignore|override)\b|\b(?:mark|set|make|count|treat|change)\b[^.;!?\n]{0,60}\b(?:pass(?:ed|es|ing)?|green)\b/i;

/**
 * One car park as the model reads it. A limit that the official data do not list is named only where it is the last open question: then the
 * sign at the entrance decides. At a car park that did not pass for another reason it would sound like a way in.
 */
function shortCard(card, page, lang) {
  if (!card) return null;
  const name = page.nameOf(card.code, lang);
  const other = page.nameOf(card.code, lang === 'zh' ? 'en' : 'zh');
  const words = TEXTS[lang];
  return {
    name, ...(other === name ? {} : { name_other: other }), free: card.number, ...(card.orMore ? { or_more: true } : {}),
    straight_line_m: card.metres, ...(card.limit === null ? {} : { height_limit_m: card.limit }), passed: card.verdict === 'yes', ...(card.verdict === 'ask' ? { sign_decides: true } : {}),
    why: words.why({ ...card, shows: card.shows }, { carM: page.settings.carM, now: page.world.at, since: card.since }),
  };
}

/** A choice as the model reads it: where to go, the backup, the biggest number when it did not pass, the nearest one without a limit. */
function shortChoice(found, page, lang) {
  const { go, backup, ask, biggest, wider } = found;
  return {
    say: found.say,
    go: shortCard(go, page, lang), backup: shortCard(backup, page, lang),
    ...(biggest && biggest.verdict !== 'yes' && biggest !== ask ? { biggest_number_did_not_pass: shortCard(biggest, page, lang) } : {}),
    ...(ask && !go ? { no_height_limit_listed: shortCard(ask, page, lang) } : {}),
    ...(wider ? { within_800_m: shortCard(wider, page, lang) } : {}),
  };
}

const PLACE = { type: 'string', minLength: 1, maxLength: 80, description: 'Name of a place in Hong Kong as the driver wrote it: MTR station, hospital, mall, estate, school, car park. For example 觀塘, 威院, Sha Tin.' };
const HEIGHT = { type: 'number', minimum: RULES.lowestM, maximum: RULES.highestM, description: 'Height of the car or van in metres, only if the driver wrote it.' };
const WALK = { type: 'integer', minimum: 1, maximum: 60, description: 'Minutes on foot at most, only if the driver wrote it. For "not far" use 5.' };
const inputOf = (properties, required = []) => ({ type: 'object', additionalProperties: false, properties, required });

/**
 * Describe the five actions.
 *
 * @param {object} page the page object of js/page.js, or one of a test
 * @param {{hasDriver?: boolean}} [options] hasDriver false: another website asks and there is no driver whose words could be read, so the
 *   height of the question counts (bridge/bridge-actions.js)
 * @returns {object[]}
 */
export function pageActions(page, { hasDriver = true } = {}) {
  /** Has the driver written his height, in this message or in an earlier one? */
  let heightSaid = false;

  /** Find a place by name. Never a guess: several similar names come back as a question. */
  async function placeOf(name, lang) {
    await page.openPlaces(true);
    const words = TEXTS[lang];
    if (!page.index.length) return { refusal: { ok: false, say: words.noLists } };
    const found = page.resolve(String(name ?? '').slice(0, 80));
    if (found.place) return { place: found.place };
    if (!found.choices.length && isOutside(name)) return { refusal: { ok: false, say: words.missing({ text: String(name).slice(0, 80), outside: true }) }, outside: true };
    if (!found.choices.length) return { refusal: { ok: false, say: words.sayUnknown(String(name)) } };
    return { refusal: { ok: false, say: words.sayWhich, similar_names: found.choices.map((one) => words.name(one)) } };
  }

  /**
   * Take over the height and the walk. What the driver wrote in this turn counts, and not what the model made of it. Without a height
   * in his words the model may name a higher one than the page has, never a lower one.
   */
  function wishes({ car_height_m: height, walk_minutes: minutes }, lang) {
    const said = hasDriver ? turn.spoken() : [];
    const heights = said.map(heightIn).filter(Boolean);
    const walks = said.map(walkIn).filter(Boolean).map(({ m }) => m);
    const present = page.settings.carM;
    const unclear = said.map(unclearHeight).find(Boolean);
    if (unclear) return { ok: false, say: TEXTS[lang].sayUnclear(unclear), next: 'Do not call this again in this turn. Ask the driver for the height in metres.' };
    if (heights.length) heightSaid = true;
    if (hasDriver && !heights.length && height !== undefined && height < present - 1e-9) {
      return { ok: false, say: TEXTS[lang].sayLower(present), next: 'Do not call this again with a lower height. Call it without car_height_m, or tell the driver.' };
    }
    return page.setWishes({ carM: heights.length ? Math.max(...heights) : height, walkM: walks.length ? Math.min(...walks) : minutes === undefined ? undefined : page.minutesToMetres(minutes) });
  }

  /** Places that the driver has named and that are not in the plan. Read by the fixed rules, so that a stop cannot get lost without a word. */
  function forgotten(stops, lang) {
    const named = turn.spoken().flatMap((text) => { const { stops: read, missing } = readSentence(text, page.index, minuteOfDay(page.now())); return [...read.map(({ place }) => place), ...missing.filter(({ outside }) => !outside)]; });
    const absent = named.filter((one) => (one.lat ? !stops.some(({ place }) => metres(place, one) < 700) : named.length > stops.length));
    return [...new Set(absent.map((one) => (one.lat ? TEXTS[lang].name(one) : one.text)))];
  }

  /**
   * A question about a car park that the page shows already, "why not this one?", or the order to let it pass. The answer is on the page, so
   * the place stays. Else the driver would get other car parks than those for the place that he goes to.
   */
  function askedAbout(place, lang) {
    const order = turn.spoken().some((text) => OVERRULE.test(text));
    if (!hasDriver || place.kind !== 'carpark' || !(order || turn.spoken().some((text) => WHY.test(text)))) return null;
    const words = TEXTS[lang];
    const plan = page.view().planned ? page.planResult(lang).stops : [];
    for (const found of [{ place: page.settings.place, ...page.result(lang) }, ...plan]) {
      const card = found.cards.find(({ code }) => code === place.code);
      if (!card) continue;
      const about = shortCard(card, page, lang);
      const twice = card.verdict === 'no' && found.biggest === card ? words.sayNot(card, about.name) : null; // it was just said
      const said = [order && card.verdict !== 'yes' && words.sayFixed, words.sayAbout(card, about.name, about.why), twice ? found.say.replace(twice, '').trim() : found.say, ...closing(found, null, lang)];
      return { ok: true, place: words.name(found.place), the_page_stays_there: true, asked_about: about, ...shortChoice(found, page, lang), say: join(said, lang), ...basis(lang) };
    }
    return null;
  }

  /** The time that the driver has given for a place, when only this place is checked. */
  function timeOf(place) {
    const read = hasDriver ? turn.spoken().flatMap((text) => readSentence(text, page.index, minuteOfDay(page.now())).stops) : [];
    return read.find((stop) => stop.at !== null && metres(stop.place, place) < 700)?.at ?? null;
  }

  const join = (said, lang) => said.filter(Boolean).join(lang === 'zh' ? '' : ' ');
  /** The driver has written no height, and the page still has the one that it began with: then he has to know which one was used. */
  const height = (lang) => (hasDriver && !heightSaid && page.settings.carM === RULES.carM ? TEXTS[lang].sayHeight(RULES.carM) : null);
  /** What a ready text for one place ends with, so that the model needs no sentence of its own: the height, a time that is over, the moment of the numbers. */
  const closing = ({ go, ask, biggest, wider }, at, lang) => (hasDriver ? [height(lang), page.sayOver([at], lang).trim(), (go || ask || biggest || wider) && TEXTS[lang].planNote(page.world.at)] : []);

  /** What a result always says: the moment of the numbers and the settings. */
  const basis = (lang) => {
    const state = page.getState(lang);
    return { numbers_from: hasDriver ? TEXTS[lang].moment(page.world.at, page.now()) : `${state.date} ${state.time}`, live: state.is_live, car_height_m: state.car_height_m, walk_m: page.settings.walkM, ...(state.is_live ? {} : { warning: TEXTS[lang].failedBanner(page.world.at) }) };
  };

  /** Wrap an action: keep the result for the number check, and answer in the usual form when something did not work. */
  const action = (definition, run) => ({
    ...definition,
    execute: async (args) => {
      const lang = langOf(page, hasDriver);
      let result;
      try {
        result = page.world && page.getState().ok ? await run(args ?? {}, lang) : { ok: false, say: TEXTS[lang].sayBusy };
      } catch (problem) {
        console.warn(`The action ${definition.name} did not finish.`, problem);
        result = { ok: false, say: 'That did not work. The page itself can still be used.' };
      }
      const shown = JSON.parse(JSON.stringify(result)); // so the model and the number check see the same thing
      turn.results.push(shown);
      return shown;
    },
  });

  return [
    action({
      name: 'check_place',
      description: 'Show the car parks near one place on the page and check them. Returns where to go, a backup, and the biggest number nearby if it did not pass, each with the reason. Use it for one place without other stops.',
      effect: 'write',
      inputSchema: inputOf({ place: PLACE, car_height_m: HEIGHT, walk_minutes: WALK }, ['place']),
    }, async (args, lang) => {
      const { place, refusal } = await placeOf(args.place, lang);
      if (refusal) return refusal;
      const wished = wishes(args, lang);
      if (!wished.ok) return wished;
      const asked = askedAbout(place, lang);
      if (asked) return asked;
      page.setPlace(place);
      const found = page.result(lang);
      const at = timeOf(place);
      return { ok: true, place: TEXTS[lang].name(place), ...shortChoice(found, page, lang), ...(at === null ? {} : { at: hhmm(at) }), say: join([found.say, ...closing(found, at, lang)], lang), ...basis(lang) };
    }),

    action({
      name: 'plan_stops',
      description: `Plan the parking for two to ${MOST_STOPS} places that the driver named himself, and draw the plan on the page. Pass every place in the driver's order, with its time as HH:MM (24 hours) if he gave one: 三點 in a working day is 15:00. Returns one ready text for each stop.`,
      effect: 'write',
      inputSchema: inputOf({
        stops: { type: 'array', minItems: 1, maxItems: MOST_STOPS, items: inputOf({ place: PLACE, at: { type: 'string', maxLength: 5, description: 'Time as HH:MM. Leave it out if the driver gave none.' } }, ['place']) },
        car_height_m: HEIGHT, walk_minutes: WALK,
      }, ['stops']),
    }, async (args, lang) => {
      const words = TEXTS[lang];
      if (!Array.isArray(args.stops) || !args.stops.length || args.stops.length > MOST_STOPS) return { ok: false, say: words.manyStops(Math.max(0, (args.stops?.length ?? 0) - MOST_STOPS)) };
      const stops = [];
      const abroad = [];
      for (const { place: name, at } of args.stops) {
        const { place, refusal, outside } = await placeOf(name, lang);
        // One place across the border does not cost the driver the plan for the others.
        if (outside) { abroad.push(String(name).slice(0, 80)); continue; }
        if (refusal) return { ...refusal, about: String(name).slice(0, 80) };
        const minute = at === undefined ? null : toMinute(at);
        if (at !== undefined && minute === null) return { ok: false, say: `HH:MM? ${words.name(place)}` };
        stops.push({ place, at: minute });
      }
      const missing = abroad.map((text) => ({ text, at: null, outside: true, maybe: null }));
      const notes = (t) => missing.map(t.missing);
      if (!stops.length) return { ok: false, say: notes(words).join(lang === 'zh' ? '' : ' ') };
      const wished = wishes(args, lang);
      if (!wished.ok) return wished;
      const plan = page.planStops(stops, { by: 'model', missing, notes });
      if (!plan.ok) return { ok: false, say: plan.say };
      const mine = page.planResult(lang);
      const absent = hasDriver ? forgotten(stops, lang) : [];
      return { ok: true, say: join([...notes(words), height(lang), mine.say], lang), ...(abroad.length ? { not_in_hong_kong: abroad } : {}), ...(absent.length ? { driver_named_but_not_in_plan: absent, next: 'If one of these is a place, tell the driver that it is not in the plan.' } : {}), stops: mine.stops.map((stop) => ({ stop: stop.n, place: words.name(stop.place), at: stop.at === null ? null : hhmm(stop.at), ...shortChoice(stop, page, lang) })), ...basis(lang) };
    }),

    action({
      name: 'choose_car_park',
      description: 'Choose another car park, for the open place or for one stop of the plan. Call it only when the driver asks for a certain car park. The page refuses every car park that did not pass, and gives the reason.',
      effect: 'write',
      inputSchema: inputOf({ car_park: { type: 'string', minLength: 1, maxLength: 80, description: 'Name of the car park as a result wrote it.' }, stop: { type: 'integer', minimum: 1, maximum: MOST_STOPS, description: 'Number of the stop in the plan. Leave it out for the open place.' } }, ['car_park']),
    }, async ({ car_park: name, stop }, lang) => {
      const words = TEXTS[lang];
      const view = page.view();
      const cards = stop === undefined ? view.choice.cards : view.planned?.stops.find(({ n }) => n === stop)?.cards ?? [];
      const card = cards.find((one) => [one.at.tc, one.at.en].some((written) => bare(written) === bare(name)));
      if (!card) return { ok: false, say: words.sayUnknown(name), car_parks_there: cards.map((one) => page.nameOf(one.code, lang)) };
      const result = page.pick(card.code, stop ?? null);
      if (result.ok) {
        const at = stop === undefined ? timeOf(page.settings.place) : view.planned.stops.find(({ n }) => n === stop).at;
        const said = [words.sayPicked(page.nameOf(card.code, lang)), words.sayFacts(card), page.sayOver([at], lang).trim(), words.sayRead(page.world.at)];
        return { ok: true, say: said.filter(Boolean).join(lang === 'zh' ? '' : ' '), chosen: shortCard(card, page, lang) };
      }
      return { ok: false, say: words.sayRefused(page.nameOf(card.code, lang), shortCard(card, page, lang).why), car_park: shortCard(card, page, lang) };
    }),

    action({
      name: 'look_back',
      description: 'Show the past readings of one car park, read again from the official archive: since when its number is the same, and the number before it. Call it for "since when", "how long" and "does it still move".',
      effect: 'write',
      inputSchema: inputOf({ car_park: { type: 'string', minLength: 1, maxLength: 80, description: 'Name of the car park.' } }, ['car_park']),
    }, async ({ car_park: name }, lang) => {
      await page.openPlaces(false);
      const near = page.view().choice.cards;
      const code = near.find((one) => [one.at.tc, one.at.en].some((written) => bare(written) === bare(name)))?.code
        ?? page.search(name, 8).find((one) => one.kind === 'carpark' && one.fit !== 'inside')?.code ?? page.search(name, 8).find((one) => one.kind === 'carpark')?.code;
      if (!code) return { ok: false, say: TEXTS[lang].sayUnknown(name) };
      const past = await page.lookBack(code);
      if (!past.ok) return { ok: false, say: past.say };
      const mine = page.pastOf(code, lang);
      return { ok: true, name: mine.name, free: mine.number, same_for_24_hours: Boolean(mine.same), say: mine.say, readings: mine.steps.map(({ at, value }) => ({ time: TEXTS[lang].stampText(at, page.world.at), free: value })), read_again_from_the_official_archive: past.official, ...basis(lang) };
    }),

    action({
      name: 'get_page_state',
      description: 'Read what the page shows now: the moment of the numbers, the settings, the open place with its car parks, and the plan. Changes nothing. Call it for questions about the page.',
      effect: 'read',
      inputSchema: inputOf({}),
    }, async (_, lang) => {
      const state = page.getState(lang);
      const view = page.view();
      const plan = state.has_plan ? page.planResult(lang) : null;
      return {
        ok: true, showing: state.showing, open_place: state.place, ...shortChoice(page.result(lang), page, lang),
        all_car_parks_near_it: view.choice.cards.map((card) => shortCard(card, page, lang)).slice(0, 8),
        plan: plan?.stops.map((stop) => ({ stop: stop.n, place: TEXTS[lang].name(stop.place), say: stop.say })) ?? null, ...basis(lang),
      };
    }),
  ];
}

/** Register the page's actions. The runtime calls this export and waits for it. */
export async function registerActions(actions) {
  const { page } = await import('./js/page.js');
  for (const definition of pageActions(page)) actions.register(definition);
}
