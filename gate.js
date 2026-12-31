// The number check: every number in an answer of the AI model must come from a result of this page, and it must stand beside the
// right car park. Works for Chinese and English answers. Plain functions: no page, no network, no import of the page's state.
//
// The model writes an answer. findUntraced() reads it from left to right and takes out every date, time, length, walking time, number
// of spaces and other number. Each one is looked up in the results that the model has read in this turn. "14個" is also compared with the
// car park named in the same sentence: the number of another one is marked. What this cannot see: a true number in a wrong sentence and
// most wrong claims without any number. So site.js adds one line of its own about each car park of the answer that did not pass.
import { isALittle, numberOf } from './js/read.js';
import { RULES } from './js/rules.js';

const ZH = '[零〇一二兩两三四五六七八九十百]';
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const MONTH = '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
const NUMBER = `(?:\\d+(?:,\\d{3})+|\\d+(?:\\.\\d+)?|${ZH}{1,4})`;

/** What an answer can hold, in the order in which it is tried at each place. */
const PIECES = new RegExp([
  '(?<url>https?://[^\\s<>"「」]+)',
  '(?<iso>\\d{4}-\\d\\d-\\d\\d)',
  `(?:(?<year>\\d{4})\\s*年\\s*)?(?<month>\\d{1,2}|${ZH}{1,2})\\s*月\\s*(?<day>\\d{1,2}|${ZH}{1,3})\\s*[日號号]`,
  `\\b(?<day1>\\d{1,2})(?:st|nd|rd|th)?(?: of)? (?<month1>${MONTH})\\b(?:,? (?<year1>\\d{4}))?`,
  `\\b(?<month2>${MONTH})\\.? (?<day2>\\d{1,2})(?:st|nd|rd|th)?\\b(?:,? (?<year2>\\d{4}))?`,
  '(?<hour>[01]?\\d|2[0-3])[:：](?<minute>[0-5]\\d)(?:\\s?(?<half>[ap])\\.?m\\b)?',
  '\\b(?<hour1>1[0-2]|[1-9])\\s?(?<half1>[ap])\\.?m\\b',
  `(?<part>朝早|早上|上晝|上午|中午|晏晝|下晝|下午|傍晚|夜晚|晚上|今晚)?(?<hour2>\\d{1,2}|${ZH}{1,3})\\s*[點点時时](?![間间候租])(?<rest>半|${ZH}{1,3}分|\\d{1,2}分)?`,
  `(?<metres>${NUMBER})\\s*-?(?<unit>米|公尺|厘米|公分|cm\\b|km\\b|公里|met(?:re|er)s?\\b|m\\b)`,
  `(?<minutes>${NUMBER})\\s*-?(?:分鐘|分钟|min(?:ute)?s?\\b)`,
  `(?<count>${NUMBER})\\s*(?<plus>或以上|\\+)?\\s*(?=個空位|个空位|個車位|个车位|個位|個|个|free\\b|spaces?\\b|空位)`,
  '(?<number>\\d+(?:,\\d{3})+|\\d+(?:\\.\\d+)?)(?<plus2>\\+)?(?![\\d.]*[A-Za-z])',
].join('|'), 'giu');

const value = (text) => Number(/^\d/.test(text) ? text.replace(/,(?=\d{3})/g, '') : numberOf(text));

/** Read one match into a piece {kind, value...}, or null when it is no fact. */
function pieceOf(found) {
  const g = found.groups;
  if (g.url) return { kind: 'url', value: g.url.replace(/[.,;:!?)。，]+$/u, '') };
  if (g.iso) return { kind: 'date', day: g.iso.slice(5) };
  const month = g.month ? value(g.month) : g.month1 || g.month2 ? MONTHS.indexOf((g.month1 ?? g.month2).slice(0, 3).toLowerCase()) + 1 : 0;
  if (month) return { kind: 'date', day: `${String(month).padStart(2, '0')}-${String(value(g.day ?? g.day1 ?? g.day2)).padStart(2, '0')}` };
  if (g.hour ?? g.hour1 ?? g.hour2) {
    const hour = value(g.hour ?? g.hour1 ?? g.hour2);
    const half = g.half ?? g.half1;
    const minute = g.minute ? Number(g.minute) : g.rest === '半' ? 30 : g.rest ? value(g.rest.slice(0, -1)) : 0;
    const early = /朝早|早上|上晝|上午/.test(g.part ?? '') || /a/i.test(half ?? '');
    const at = ((hour % 12) + (hour >= 12 && !half ? 12 : 0)) * 60 + minute;
    // "三點" and "3:00" may mean the afternoon.
    const times = hour > 12 ? [hour * 60 + minute] : early ? [(hour % 12) * 60 + minute] : half || g.part ? [(hour % 12) * 60 + 720 + minute] : [at, (hour % 12) * 60 + 720 + minute, (hour % 12) * 60 + minute];
    return { kind: 'time', times, loose: Boolean(g.hour2) };
  }
  if (g.metres) {
    const unit = g.unit.toLowerCase();
    const m = value(g.metres) * (/厘米|公分|cm/.test(unit) ? 0.01 : /km|公里/.test(unit) ? 1000 : 1);
    return { kind: 'length', value: Math.round(m * 1000) / 1000 };
  }
  if (g.minutes) return { kind: 'minutes', value: value(g.minutes) };
  if (g.count) return { kind: 'count', value: value(g.count), plus: Boolean(g.plus) };
  return { kind: 'number', value: value(g.number), plus: Boolean(g.plus2) };
}

/** Numbers of the rules themselves: 24 hours, 28 days, 5 cm, one hour. They need no result. "5" counts only behind "at least" and the like. */
const RULE = { numbers: new Set([24, 28]), lengths: new Set([0.05, 800]), minutes: new Set([60]) };
const AT_LEAST = /(?:最少|至少|少於|少于|不足|多於|at least|fewer than|less than|under)\s*$/i;
const SPACES = /^\s*(?:或以上|\+)?\s*[個个]?\s*(?:空位|車位|车位|位|free\b|(?:parking )?spaces?\b)/iu;

/** Every piece of a text with its place. */
export function piecesOf(text) {
  const out = [];
  for (const found of String(text).matchAll(PIECES)) {
    const piece = pieceOf(found);
    if (!piece) continue;
    // "1." and "2)" at the start of a line only number the lines of a list, "第2站" and "stop 2" only name a stop.
    const before = text.slice(Math.max(0, found.index - 6), found.index);
    const after = text.slice(found.index + found[0].length, found.index + found[0].length + 2);
    if (piece.kind === 'number' && ((/(?:^|\n)\s*$/.test(before) && /^[.)、]/.test(after)) || /(?:第|stop )$/i.test(before))) continue;
    // "一個" and "兩個" in Chinese are mostly no counts of spaces: 一個停車場, 兩個站.
    if (piece.kind === 'count' && !/^\d/.test(found[0]) && !/^[個个]?(?:空|車位|车位|位)/u.test(text.slice(found.index + found[0].trimEnd().length).trimStart())) continue;
    // 行遠一點 is no time.
    if (piece.loose && /^[一1]\s*[點点]$/.test(found[0].trim()) && isALittle(text.slice(0, found.index))) continue;
    const words = found[0].trimEnd();
    out.push({ ...piece, text: words, index: found.index, spaces: SPACES.test(text.slice(found.index + words.length)), least: AT_LEAST.test(text.slice(Math.max(0, found.index - 14), found.index)) });
  }
  return out;
}

/**
 * Everything that the results hold: numbers by kind, and the car parks with their own numbers.
 *
 * @param {(object|string)[]} results
 * @param {boolean} [loose] the words of the driver: his 三點 is 03:00 or 15:00. In a result each time stands with its hour of 24
 */
function knownFrom(results, loose = false) {
  const known = { days: new Set(), times: new Set(), lengths: new Set(), minutes: new Set(), numbers: new Set(), counts: new Set(), urls: new Set(), parks: new Map() };
  const addText = (text) => {
    for (const piece of piecesOf(text)) {
      if (piece.kind === 'url') known.urls.add(piece.value);
      else if (piece.kind === 'date') known.days.add(piece.day);
      else if (piece.kind === 'time') (loose ? piece.times : piece.times.slice(0, 1)).forEach((time) => known.times.add(time));
      else if (piece.kind === 'length') known.lengths.add(piece.value);
      else if (piece.kind === 'minutes') known.minutes.add(piece.value);
      else known.numbers.add(piece.value);
    }
  };
  const add = (item, key) => {
    if (typeof item === 'number') {
      if (/_m$/.test(key)) known.lengths.add(item);
      else if (/minutes/.test(key)) known.minutes.add(item);
      else known.numbers.add(item);
    } else if (typeof item === 'string') addText(item);
    else if (Array.isArray(item)) {
      known.counts.add(item.length); // "two stops"
      item.forEach((one) => add(one, key));
    }
    else if (item && typeof item === 'object') {
      if (typeof item.name === 'string' && 'free' in item) {
        for (const name of [item.name, item.name_other].filter(Boolean)) known.parks.set(name, { free: item.free, metres: item.straight_line_m, limit: item.height_limit_m, passed: item.passed, sign: Boolean(item.sign_decides) });
      }
      for (const [name, one] of Object.entries(item)) add(one, name);
    }
  };
  results.forEach((one) => add(one, ''));
  return known;
}

/** Names as they are compared: small letters, no spaces, and without the word car park at the end. */
export const bareName = (name) => name.toLowerCase().replace(/\s+/g, '').replace(/(?:停車場|停车场|carpark)$/u, '');

/** The car parks that a text names, with the place of each name. */
function parksIn(text, parks) {
  const out = [];
  const low = text.toLowerCase();
  for (const [name, facts] of parks) {
    // The name may be written with or without its spaces.
    const letters = [...bareName(name)].map((sign) => sign.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s*');
    if (bareName(name).length < 2) continue;
    for (const found of low.matchAll(new RegExp(letters, 'gu'))) out.push({ name, facts, from: found.index, to: found.index + found[0].length });
  }
  // "apm" inside a longer name does not count.
  return out.filter((one) => !out.some((other) => other !== one && other.from <= one.from && other.to >= one.to && other.to - other.from > one.to - one.from)).sort((a, b) => a.from - b.from);
}

const SENTENCE_END = /[。！？；\n]|[.!?;](?=\s|$)/gu;

/**
 * Find the numbers of an answer that the results do not hold, or that belong to another car park than the one beside them.
 *
 * @param {string} answer what the model wrote
 * @param {object[]} results the results of this turn, as the model read them
 * @param {string[]} [spoken] the driver's own words: a number from them is no invention
 * @returns {{text: string, index: number, why: 'unknown'|'elsewhere'|'yours'}[]}
 */
export function findUntraced(answer, results, spoken = []) {
  const known = knownFrom(results);
  const own = knownFrom(spoken, true);
  /** 請寫一個數字，例如2.3米: an example in a question. Only where the page has refused and no result has a car park, so that it can hide no limit. */
  const isExample = (piece) => piece.kind === 'length' && results.length > 0 && results.every((one) => one?.ok === false) && piece.value >= RULES.lowestM && piece.value <= RULES.highestM && /(?:例如|譬如|比如|好似|\be\.g\.|\bsuch as|\bfor example,?|\blike)\s*(?:車高|高)?\s*$/i.test(answer.slice(0, piece.index));
  const ends = [...answer.matchAll(SENTENCE_END)].map((end) => end.index);
  const parks = parksIn(answer, known.parks);
  const sentence = (index) => ends.filter((end) => end < index).length;
  const holds = (from, piece) => {
    switch (piece.kind) {
      case 'url': return from.urls.has(piece.value);
      case 'date': return from.days.has(piece.day);
      case 'time': return piece.times.some((time) => from.times.has(time));
      case 'length': return from.lengths.has(piece.value) || RULE.lengths.has(piece.value);
      case 'minutes': return from.minutes.has(piece.value) || RULE.minutes.has(piece.value);
      default: return from.numbers.has(piece.value) || (!piece.spaces && (from.counts.has(piece.value) || from.lengths.has(piece.value) || RULE.numbers.has(piece.value))) || (piece.least && piece.value === 5);
    }
  };
  /** 豐利中心：離泓富廣場停車場直線188米: here 泓富廣場 is the place of the check itself (0 m away), so the distance is that of the other one. */
  const isStart = (one) => one.facts.metres === 0 && /(?:離|离|距離?|距离?|\bfrom)\s*$/i.test(answer.slice(0, one.from));
  /** The car park that a value stands beside: the last one named before it in the sentence, else the first one behind it. */
  const beside = (piece) => {
    const here = parks.filter((one) => sentence(one.from) === sentence(piece.index) && !(piece.kind === 'length' && isStart(one)));
    return (here.findLast((one) => one.to <= piece.index) ?? here[0])?.facts ?? null;
  };
  const out = [];
  for (const piece of piecesOf(answer)) {
    const inside = parks.some((one) => piece.index >= one.from && piece.index < one.to); // 創紀之城 5 is a name
    if (inside) continue;
    const add = (why) => out.push({ text: piece.text, index: piece.index, why });
    if (piece.kind === 'count' || (piece.kind === 'number' && piece.plus)) {
      const facts = beside(piece);
      const others = [...known.parks.values()].some(({ free }) => free === piece.value);
      if (facts && typeof facts.free === 'number' && facts.free !== piece.value && others) { add('elsewhere'); continue; }
    }
    if (piece.kind === 'length') {
      const facts = beside(piece);
      const mine = facts && [facts.metres, facts.limit].includes(piece.value);
      const others = [...known.parks.values()].some(({ metres, limit }) => metres === piece.value || limit === piece.value);
      const general = own.lengths.has(piece.value) || results.some((one) => [one?.car_height_m, one?.walk_m].includes(piece.value));
      if (facts && !mine && others && !general) { add('elsewhere'); continue; }
    }
    if (holds(known, piece) || isExample(piece)) continue;
    add(holds(own, piece) ? 'yours' : 'unknown');
  }
  return out;
}

/** How many numbers an answer has at all. */
export const countPieces = (answer) => piecesOf(answer).length;

/** The names in an answer of the car parks that did not pass in these results: those where only the listed limit is missing, or the others. */
function notPassed(answer, results, sign) {
  const { parks } = knownFrom(results);
  return [...new Set(parksIn(answer, parks).filter(({ facts }) => !facts.passed && facts.sign === sign).map(({ name }) => name))];
}

/**
 * The car parks that an answer names and that did not pass in these results.
 *
 * @returns {string[]} their names
 */
export const refusedIn = (answer, results) => notPassed(answer, results, false);

/**
 * The car parks of an answer that have a question mark on the page: nothing speaks against them but the height limit that the official data
 * do not list. "Do not go there" would be too much, silence too little: the sign at the entrance decides.
 *
 * @returns {string[]} their names
 */
export const signDecidesIn = (answer, results) => notPassed(answer, results, true);

/**
 * Car parks of the official list that an answer names although no result of this turn holds them: nobody has checked them for this answer.
 *
 * @param {string} answer
 * @param {(object|string)[]} results the results of this turn, and the driver's own words
 * @param {string[]} official every name of the official list, in both languages
 * @param {string[]} [places] names of the stations: 葵芳 is one, also when a car park is called 葵芳停車場
 * @returns {string[]}
 */
export function uncheckedIn(answer, results, official, places = []) {
  const known = bareName(JSON.stringify(results));
  const said = bareName(answer);
  const others = new Set(places.map(bareName));
  const long = (name) => name.length >= (/^[\x00-\x7f]+$/.test(name) ? 6 : 3);
  const found = official.filter((name) => { const bare = bareName(name); return long(bare) && said.includes(bare) && !known.includes(bare) && !others.has(bare); });
  // Of 創紀之城 and 創紀之城 5 only the longer one was meant.
  return [...new Set(found)].filter((name) => !found.some((other) => other !== name && bareName(other).includes(bareName(name)) && bareName(other) !== bareName(name)));
}

/** Words for a fault or a lie, and words that promise a space. The signs are written as codes, because no text of this site may hold them. */
const FAULT = /\u58de|\u6545\u969c|\u5931\u6548|\u51fa\u54a9?\u932f|\u6b7b\u5497|\u9020\u5047|\u5047\u6578|\u6709\u554f\u984c|\b(?:b[r]oken|f[a]ulty|st[u]ck|fr[o]zen|malfunction\w*|fake)\b/i;
const PROMISE = /(?:一定|肯定|保證|保证|必定)(?:會|会)?有[^，。]{0,3}位|\b(?:guarantee\w*|certainly|definitely)\b[^.]{0,30}\b(?:space|spot|place|free)/i;

/** 不能說是…, 不代表…: the answer itself says that it does not know. Only words of the same part of the sentence count, right in front of the claim. */
const NOT_SAID = /(?:(?:不能|不可以|唔可以|唔能夠|未能|無法)[說話讲講]|(?:不|唔|並不)(?:代表|等於|表示)|(?:不知道|唔知道?)(?:是否|是不是|係咪|係唔係)|\bcan(?:not| not|['’]t) say|\b(?:does|do) not (?:mean|know (?:if|whether))|\b(?:doesn|don)['’]t (?:mean|know (?:if|whether)))[^，。；！？,;.!?\n]{0,24}$/i;
/** 不保證…, 沒有人能保證…, 不一定… */
const NOT_PROMISED = /(?:不|唔|冇|沒有?|無|没有?|无|難以|难以|未必)(?:人|法)?(?:能夠?|能够|可以|會|会|敢|是|係|代表|等於|表示)*\s*$|\b(?:not|never|no|nobody|cannot|can['’]t|don['’]t|without)(?:\s+(?:can|a|any))*\s*$/i;
const said = (pattern, denied, text) => [...text.matchAll(new RegExp(pattern.source, `${pattern.flags}g`))].some((found) => !denied.test(text.slice(0, found.index)));

/**
 * Two claims that nobody can make here: why a number stands still, and that a space will be free.
 *
 * @returns {{cause: boolean, promise: boolean}}
 */
export const claimsIn = (answer) => ({ cause: said(FAULT, NOT_SAID, answer), promise: said(PROMISE, NOT_PROMISED, answer) });

/** 有47個位, "there are 47 spaces": the data show 47, and we have not checked it on site. 顯示有47個位 is right. */
const COUNTED = /(?<!(?:顯示|顯示住|寫|寫住|說|話|稱|数据|數據|數字)[^，。；！？\n]{0,4}|[沒没])有\s*(?:\d+|[一二兩三四五六七八九十百]{2,4})\s*個(?:空|車)?位|\bthere (?:are|is) \d+ (?:free |empty |available )?(?:parking )?(?:spaces?|spots?)\b|\bhas \d+ (?:free|empty|available)\b/i;
/** Does an answer make spaces out of a number? */
export const countsSpaces = (answer) => COUNTED.test(answer);
