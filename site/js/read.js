// Reads a driver's sentence with fixed rules: the height of the car, how far he walks, the places and the times. Chinese and English.
//
// Two jobs. Without an AI key the page plans with what this file finds, and says so. With a key the AI model reads the sentence, and
// this file is the check: the model may not make the van lower or the walk longer than the driver wrote (see site-actions.js).
//
// What it cannot read, it says. A height that it does not understand stops the plan, because a guess could send a van under a low
// entrance. A place that is not in the lists is named in the answer, and no other place takes its time.
import { findPlaces, nearName } from './places.js';
import { metres, RULES } from './rules.js';

/** A minute on foot as metres in a straight line: 4.8 km/h, and a real way that is about a third longer than the line. Our choice, not measured. */
export const LINE_M_PER_MIN = 60;
/** "I can't walk far" */
export const SHORT_WALK_M = 300;
/** "I don't want to walk": the shortest walk that the page offers */
export const NO_WALK_M = 180;
export const WALK_M = Object.freeze([50, 800]);
export const MOST_STOPS = 4;
const MOST_SIGNS = 1000;

const DIGIT = { 零: 0, 〇: 0, 一: 1, 二: 2, 兩: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };
const ZH = '[零〇一二兩两三四五六七八九十百]';
const ONE_TO_NINE = '[一二三四五六七八九]';

/** One spelling for all rules: the wide digits and signs of a Chinese keyboard become narrow ones. */
const even = (text) => String(text ?? '').normalize('NFKC');

/** "十五" → 15, "兩百一十" → 210, "三" → 3, "12" → 12, "2.1" → 2.1 */
export function numberOf(text) {
  if (/^\d/.test(text)) return Number(text);
  if (/^[零〇一二兩两三四五六七八九]{2,}$/.test(text)) return Number([...text].map((sign) => DIGIT[sign]).join('')); // 二一〇
  let total = 0;
  let part = 0;
  for (const sign of text) {
    if (sign === '百' || sign === '十') {
      total += (part || 1) * (sign === '百' ? 100 : 10);
      part = 0;
    } else part = DIGIT[sign] ?? NaN;
  }
  return total + part;
}
/** 七八分鐘, 三四點: two numbers beside each other mean "about". The lower one counts, so nobody has to walk farther than he wrote. */
const about = (text) => (/^[一二兩两三四五六七八]{2}$|^[一二兩两三四五六七八][二三四五六七八九]$/.test(text) && DIGIT[text[1]] === DIGIT[text[0]] + 1 ? DIGIT[text[0]] : /^十[一二三四五六七八][二三四五六七八九]$/.test(text) ? 10 + DIGIT[text[1]] : numberOf(text));
/**
 * 行遠一點, 早一點, 近一點: here 一點 means "a little" and no time. 今晚一點, 最遲一點 and 差不多一點 are times.
 *
 * @param {string} before the text in front of 一點
 */
export const isALittle = (before) => /(?:(?<!最)[遠远早遲迟高低矮細细小大平貴贵]|(?<![最將将接])近|(?<![最今聽听明昨尋寻琴夜當当每])晚|(?<![不最至])[多少])\s*$/.test(before);
/** "零五" → "05", "95" → "95" */
const digits = (text) => [...text].map((sign) => DIGIT[sign] ?? sign).join('');

const WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15 };
const EN = Object.keys(WORDS).join('|');
const METRE = '(?:米|公尺|m(?![a-z])|met(?:re|er)s?)';

/** A number behind the feet counts as inches, but not the hour in "7呎 3點觀塘". */
const FEET = new RegExp(`(?:(\\d{1,2}(?:\\.\\d+)?|${ZH}{1,2})\\s*(?:英尺|呎|尺|feet\\b|foot\\b|ft\\b\\.?|['’′](?=\\s*\\d|[\\s，。,;)]|$))|\\b(${EN})\\s+(?:feet|foot|ft)\\b)`
  + `(?:\\s*(半)|\\s*(\\d{1,2}|${ZH}{1,2})(?![\\d:：]|\\s*(?:[點点時时]|[ap]\\.?m|米|m\\b))(?:\\s*(?:英寸|吋|寸|inch(?:es)?\\b|in\\b|["”]|′′))?)?`, 'gi');

/**
 * Every length in a text, in metres, with its place: 兩米, 二米一, 一米九五, 2.05米, 2米1, 210厘米, 2100mm, 兩點一米, 七呎, 6尺8, 6'10", "2 m",
 * "two metres", "7 ft". Feet are rounded up to the next centimetre.
 *
 * @returns {{m: number, from: number, to: number}[]}
 */
export function lengthsIn(text) {
  const out = [];
  const add = (found, m) => { if (Number.isFinite(m) && !out.some((one) => found.index < one.to && one.from < found.index + found[0].length)) out.push({ m: Math.round(m * 1000) / 1000, from: found.index, to: found.index + found[0].length }); };
  for (const found of text.matchAll(/(?<!\d)(\d{4,5})\s*(?:mm(?![a-z])|毫米)/gi)) add(found, Number(found[1]) / 1000);
  for (const found of text.matchAll(new RegExp(`(\\d{2,3}|${ZH}{2,5})\\s*(?:厘米|公分|cm(?![a-z])|centimet(?:re|er)s?)`, 'gi'))) add(found, numberOf(found[1]) / 100);
  for (const found of text.matchAll(new RegExp(`(\\d+(?:\\.\\d+)?|半|${ZH}{1,2})\\s*(?:公里|km(?![a-z]))`, 'gi'))) add(found, (found[1] === '半' ? 0.5 : numberOf(found[1])) * 1000);
  for (const found of text.matchAll(FEET)) {
    const feet = found[2] ? WORDS[found[2].toLowerCase()] : numberOf(found[1]);
    const inches = found[3] ? 6 : found[4] ? numberOf(found[4]) : 0;
    if (inches < 12) add(found, Math.ceil((feet * 12 + inches) * 2.54 - 1e-9) / 100);
  }
  // 二點一米, 兩點零五米: here 點 is the decimal point
  for (const found of text.matchAll(new RegExp(`(${ZH}|\\d)[點点]([零〇一二兩两三四五六七八九\\d]{1,2})\\s*(?:米|公尺)`, 'g'))) add(found, Number(`${numberOf(found[1])}.${digits(found[2])}`));
  // 二米一, 一米九五, 2米05, 兩米半. In 兩米三五點 the 五 belongs to the time.
  for (const found of text.matchAll(new RegExp(`(${ZH}{1,4}|\\d+(?:[.,]\\d+)?)\\s*(?:米|公尺)(半|零?${ONE_TO_NINE}{2}(?![點点時时分個个十百])|零?${ONE_TO_NINE}(?![點点時时分個个十百])|\\d{1,2}(?![\\d點点時时:：.]|\\s*[ap]m))?`, 'g'))) {
    const whole = numberOf(found[1].replace(',', '.'));
    const rest = found[2];
    add(found, whole + (!rest ? 0 : rest === '半' ? 0.5 : Number(`0.${digits(rest)}`)));
  }
  for (const found of text.matchAll(new RegExp(`(\\d+(?:[.,]\\d+)?)\\s*${METRE}`, 'gi'))) add(found, Number(found[1].replace(',', '.')));
  for (const found of text.matchAll(new RegExp(`\\b(${EN})\\s+met(?:re|er)s?`, 'gi'))) add(found, WORDS[found[1].toLowerCase()]);
  return out.sort((a, b) => a.from - b.from);
}

const ENDS = /[，。；！？、,;!?\n]|\.(?=\s|$)/g;
/** The part of the sentence around a place, up to the next comma or stop. */
function clause(text, from, to) {
  let start = 0;
  let stop = text.length;
  for (const end of text.matchAll(ENDS)) {
    if (end.index < from) start = end.index + end[0].length;
    else if (end.index >= to) { stop = end.index; break; }
  }
  return { before: text.slice(start, from), after: text.slice(to, stop), all: text.slice(start, stop), start, stop };
}

// ---------------------------------------------------------------- the height

const HIGH = /高|\b(?:high|height|tall|clearance)\b/i;
const SIZES = '高|長|长|闊|阔|寬|宽|\\b(?:high|height|tall|clearance|long|length|wide|width)\\b';
/** 行車, 行程, 行李 and 銀行 are no walk. */
const ON_FOOT = /(?<!銀)行(?![車程李])|步(?!驟)|走|\b(?:walk|walking|on foot)\b/i;
const HEIGHT_WORD = '(?:車高|车高|高度|高|\\bheight\\b|\\bhigh\\b|\\btall\\b)';
const IS = '\\s*(?:[:=]|係|是|為|为|有|大約|大约|約|约|about|around|of|is)?\\s*';
/** What may stand behind a number that is no height: a unit of its own, a time, a floor. */
const OTHER_NUMBER = "[\\d.]*\\d|\\s*(?:米|公尺|m\\b|met|英尺|呎|尺|f(?:ee|oo)?t\\b|cm|厘米|公分|mm|毫米|[點点時时:：樓楼層层座號号]|['’′])";

const RIGHT_BEHIND = new RegExp(`^\\s*(${SIZES})(?!\\s*(?:\\d|${ZH}))`, 'i');

/** Which size a length is: the word right behind it, as in "2.4 m high", else the last one before it, else the first one behind it. */
function sizeOf({ before, after }) {
  const word = RIGHT_BEHIND.exec(after)?.[1] ?? [...before.slice(-9).matchAll(new RegExp(SIZES, 'gi'))].at(-1)?.[0] ?? new RegExp(`^.{0,4}?(${SIZES})`, 'i').exec(after)?.[1];
  return !word ? '' : HIGH.test(word) ? 'height' : 'other';
}

/** Every height that a text names: {m, from, to}. m can lie outside of what this page can check. */
function heightsIn(text) {
  const could = (m) => m >= RULES.lowestM && m <= RULES.highestM;
  const found = lengthsIn(text).filter(({ m, from, to }) => {
    const around = clause(text, from, to);
    const size = sizeOf(around);
    if (size === 'other' || (ON_FOOT.test(around.all) && size !== 'height')) return false;
    return size === 'height' || could(m);
  });
  const add = (one, m) => { if (!found.some(({ from, to }) => one.index < to && from < one.index + one[0].length)) found.push({ m, from: one.index, to: one.index + one[0].length }); };
  // "高 2.1", "height: 2.1", 車高大概2.1: no unit, but the word stands beside it
  for (const one of text.matchAll(new RegExp(`${HEIGHT_WORD}[^\\d，。,;\\n]{0,6}(\\d\\.\\d{1,3})(?!${OTHER_NUMBER})|(\\d\\.\\d{1,3})\\s*(?:high|tall)\\b`, 'gi'))) add(one, Number(one[1] ?? one[2]));
  // 車高2, "height 205" in centimetres, 高度2000 in millimetres
  for (const one of text.matchAll(new RegExp(`${HEIGHT_WORD}${IS}(\\d{1,5})(?!${OTHER_NUMBER})`, 'gi'))) {
    const n = Number(one[1]);
    add(one, n >= 1000 ? n / 1000 : n >= 100 ? n / 100 : n);
  }
  // 高二點一 without 米: only at the end of its part, because 高三點 could be a time
  for (const one of text.matchAll(new RegExp(`(?:車高|车高|高度|高)\\s*(${ZH})[點点]([零〇一二三四五六七八九]{1,2})(?=\\s*(?:$|[，。,;]))`, 'g'))) add(one, Number(`${numberOf(one[1])}.${digits(one[2])}`));
  return found;
}

/**
 * The height of the car that a text names, in metres. Two heights: the higher one, because under an entrance that is the safe one.
 *
 * @returns {number|null}
 */
export function heightIn(text) {
  const fit = heightsIn(even(text)).map(({ m }) => m).filter((m) => m >= RULES.lowestM && m <= RULES.highestM);
  return fit.length ? Math.max(...fit) : null;
}

/**
 * The words of a height that nobody should guess: 車高5米, 兩米幾高, "height 16". null when there is none.
 *
 * @returns {string|null}
 */
export function unclearHeight(text) {
  const words = even(text);
  const wrong = heightsIn(words).find(({ m }) => !(m >= RULES.lowestM && m <= RULES.highestM));
  if (wrong) return words.slice(wrong.from, wrong.to).trim();
  const extra = /(?:再高|加高|仲高|另加|再加)\s*(?:多)?\s*[\d半零〇一二兩两三四五六七八九十]+\s*(?:米|厘米|公分|cm|呎|尺|吋|寸)?/.exec(words);
  if (extra && lengthsIn(words).length) return extra[0];
  // "2 m and a bit": more than the number, and nobody has said how much more
  for (const { from, to } of lengthsIn(words)) {
    const { all, before, after } = clause(words, from, to);
    if (!HIGH.test(all) && (ON_FOOT.test(all) || !/^\s*幾|^\s*几/.test(after))) continue;
    const more = /^\s*(?:幾|几|有多|多(?=高|啲|$)|有突|少少|以上)/.exec(after)?.[0];
    const over = /(?:高過|高过|超過|超过|\bover|\bmore than|\babove)\s*$/i.exec(before)?.[0];
    if (/限高[^，。,;]{0,3}$/.test(before)) continue; // 限高兩米三以上: the limit that he looks for, so 2.30 m is right
    if (more || over) return `${over ?? ''}${words.slice(from, to)}${more ?? ''}`.trim();
  }
  // 車高兩個米: a height word with a number behind it, and no rule has understood it
  return heightIn(words) === null ? /(?:車高|车高|高度|\bheight\b)[^，。,;\n]{0,6}?[\d零〇一二兩两三四五六七八九十][^，。,;\s]{0,3}/i.exec(words)?.[0] ?? null : null;
}

// ---------------------------------------------------------------- the walk

/** 唔想行遠, 行得唔遠, 唔行得遠, 不想走太遠, "can't walk far", "short walk" */
const NOT_FAR = /[唔不冇無无][^，。,;]{0,5}[行走][^，。,;]{0,4}[遠远耐久]|[行走]得?[唔不][^，。,;]{0,2}[遠远耐久]|\b(?:can(?:no|['’])?t|can not|don['’]?t|do not|not)\b[^.,;!?]{0,30}\bwalk\b[^.,;!?]{0,15}\b(?:far|long|much)\b|\bshort walk\b/i;
/** 唔想行, 行兩步就得, "no walking" */
const NOT_AT_ALL = /(?:唔想|唔要|唔可以|唔使|不想|不要|不能|冇得|懶得|費事)\s*[行走]路?(?=\s*(?:$|[，。,;；！!?？、]))|[行走]得?(?:兩三|两三|一兩|一两|幾|几|兩|两)步|\b(?:no|without|not)\s+walking\b|\bwalk at all\b/i;

/**
 * How far the driver walks, as metres in a straight line.
 *
 * @returns {{m: number, minutes: number|null, cut: boolean}|null} minutes = when he gave whole minutes. cut = he would walk farther than this page looks
 */
export function walkIn(text) {
  const words = even(text);
  const wide = (m) => Math.min(WALK_M[1], Math.max(WALK_M[0], Math.round(m)));
  for (const found of words.matchAll(new RegExp(`(半|\\d{1,2}|${ZH}{1,3}|\\bhalf an?\\b|\\b(?:${EN})\\b)[\\s-]*(?:分鐘|分钟|mins?\\b|minutes?\\b)`, 'gi'))) {
    if (!ON_FOOT.test(clause(words, found.index, found.index + found[0].length).all)) continue;
    const minutes = /^(?:半|half)/i.test(found[1]) ? 0.5 : WORDS[found[1].toLowerCase()] ?? about(found[1]);
    if (minutes >= 0 && minutes <= 60) return { m: wide(minutes * LINE_M_PER_MIN), minutes: minutes >= 1 ? minutes : null, cut: minutes * LINE_M_PER_MIN > WALK_M[1] };
  }
  for (const { m, from, to } of lengthsIn(words)) if (m >= 20 && m <= 3000 && ON_FOOT.test(clause(words, from, to).all)) return { m: wide(m), minutes: null, cut: m > WALK_M[1] };
  // 觀塘200米內, "within 200 m of Kwun Tong"
  for (const { m, from, to } of lengthsIn(words)) if (m >= 20 && m <= 3000 && (/^\s*(?:以)?[內内]/.test(words.slice(to)) || /\bwithin\s*$/i.test(words.slice(0, from)))) return { m: wide(m), minutes: null, cut: m > WALK_M[1] };
  if (NOT_AT_ALL.test(words)) return { m: NO_WALK_M, minutes: null, cut: false };
  return NOT_FAR.test(words) ? { m: SHORT_WALK_M, minutes: null, cut: false } : null;
}

// ---------------------------------------------------------------- the times

const MORNING = /朝早|早上|上晝|上午|早晨|清晨|凌晨|\bmorning\b/i;
/** Words of the night: with twelve and the small hours they mean the time behind midnight. */
const NIGHT = /半夜|深夜|午夜|夜晚|晚上|今晚|聽晚|晚間/;
const PART = '(凌晨|半夜|深夜|午夜|朝早|早上|上晝|上午|早晨|清晨|中午|正午|中晝|晏晝|下晝|下午|傍晚|夜晚|晚上|今晚|聽晚|晚間)?\\s*';

/** Every time of the day in a text, and `kept`: those that can be the time of a stop. */
function allTimes(text) {
  const out = [];
  const lengths = [...lengthsIn(text), ...heightsIn(text)];
  const add = (from, to, hour, minute, half) => {
    if (hour > 23 || minute > 59 || !Number.isInteger(hour) || !Number.isInteger(minute)) return;
    if (lengths.some((one) => from < one.to && one.from < to) || out.some((one) => from < one.to && one.from < to)) return;
    out.push({ hour, minute, half: hour > 12 || hour === 0 ? null : half, sure: hour > 12 || hour === 0 || half !== null, from, to });
  };
  const halfOf = (word, hour) => (!word ? null : MORNING.test(word) || (NIGHT.test(word) && (hour === 12 || hour < 5)) ? 'am' : 'pm');
  for (const one of text.matchAll(new RegExp(`${PART}(\\d{1,2})[:：]([0-5]\\d)(?:\\s*([ap])\\.?m\\b\\.?)?`, 'gi'))) {
    add(one.index, one.index + one[0].length, Number(one[2]), Number(one[3]), one[4] ? `${one[4].toLowerCase()}m` : halfOf(one[1], Number(one[2])) ?? (one[2].length === 2 && Number(one[2]) < 12 ? 'am' : null));
  }
  for (const one of text.matchAll(new RegExp(`${PART}(\\d{1,2}|${ZH}{1,3})\\s*[點点時时](?!間|间|候|租)\\s*(半|搭?[一二三四五六七八九十]{1,2}個字|[一二三四五六七八九十]{1,3}分|\\d{1,2}\\s*分|搭?(?:十一|[一二三四五六七八九十]|1[01]|[1-9])(?![\\d分零個十點点米:：])|\\d{2}(?!\\d))?`, 'g'))) {
    if (/^[一1]$/.test(one[2]) && !one[1] && !one[3] && isALittle(text.slice(0, one.index))) continue;
    const said = (one[3] ?? '').replace('搭', '');
    let minute = 0;
    if (said === '半') minute = 30;
    else if (/個字$/.test(said)) minute = numberOf(said.slice(0, -2)) * 5;
    else if (/分$/.test(said)) minute = numberOf(said.replace(/\s*分$/, ''));
    else if (said) minute = numberOf(said) <= 11 ? numberOf(said) * 5 : numberOf(said); // 三點九 = 3:45
    add(one.index, one.index + one[0].length, about(one[2]), minute, halfOf(one[1], about(one[2])));
  }
  // half past four, a quarter to five, ten past two. "ten to four" could be a span, so it is not read.
  for (const one of text.matchAll(new RegExp(`\\b(?:(half|(?:a\\s+)?quarter|${EN}|twenty|\\d{1,2})(?:\\s+min(?:ute)?s?)?\\s+past|(?:a\\s+)?quarter\\s+to)\\s+(\\d{1,2}|${EN})\\b(?:\\s*o['’]clock)?(?:\\s*([ap])\\.?m\\b\\.?|(\\s+in the (?:morning|afternoon|evening)))?`, 'gi'))) {
    const hour = WORDS[one[2].toLowerCase()] ?? Number(one[2]);
    const part = one[1]?.toLowerCase();
    const minute = !part ? 45 : part === 'half' ? 30 : /quarter$/.test(part) ? 15 : part === 'twenty' ? 20 : WORDS[part] ?? Number(part);
    add(one.index, one.index + one[0].length, part ? hour : hour === 1 ? 12 : hour - 1, minute, one[3] ? `${one[3].toLowerCase()}m` : one[4] ? (/morning/i.test(one[4]) ? 'am' : 'pm') : null);
  }
  for (const one of text.matchAll(/\b(\d{1,2})(?:[.:]([0-5]\d))?\s*([ap])\.?m\b\.?/gi)) add(one.index, one.index + one[0].length, Number(one[1]), Number(one[2] ?? 0), `${one[3].toLowerCase()}m`);
  for (const one of text.matchAll(new RegExp(`\\b(?:at|by|around|before|then)\\s+(\\d{1,2}|${EN})(?:\\s*o['’]clock)?(?!\\s*(?:m\\b|met|min|cm|km|f(?:ee|oo)?t\\b|\\d|[.:]\\d))\\b(\\s+in the (?:morning|afternoon|evening))?`, 'gi'))) {
    add(one.index, one.index + one[0].length, WORDS[one[1].toLowerCase()] ?? Number(one[1]), 0, one[2] ? (/morning/i.test(one[2]) ? 'am' : 'pm') : null);
  }
  for (const one of text.matchAll(/\b(?:at |around )?(noon|midday)\b/gi)) add(one.index, one.index + one[0].length, 12, 0, 'pm');
  // 1500觀塘, "1730 Sha Tin": four digits right before a name
  for (const one of text.matchAll(/(?<![\d.高])\b([01]\d|2[0-3])([0-5]\d)(?=\s*(?:去|到|返|喺)?\s*[A-Z\u3400-\u9fff])(?!\s*(?:年|米|毫米|蚊|元|個|个|號|号))/g)) add(one.index, one.index + one[0].length, Number(one[1]), Number(one[2]), null);
  out.sort((a, b) => a.from - b.from);
  // 三點到五點: the first one counts. 四點走: then he leaves, that is no stop.
  const kept = out.filter((one, i) => !(i > 0 && /^\s*(?:到|至|-|–|~|to|until|till)\s*$/i.test(text.slice(out[i - 1].to, one.from))) && !/^\s*(?:就|要)?\s*(?:走(?![去到])|離開|离开|撤)/.test(text.slice(one.to)));
  return { all: out, kept: kept.length ? kept : out };
}

/**
 * Every time of the day in a text that can be the time of a stop.
 *
 * @returns {{hour: number, minute: number, half: 'am'|'pm'|null, from: number, to: number}[]} half null = the text does not say which half of the day
 */
export const timesIn = (text) => allTimes(text).kept;

/**
 * Give each time its half of the day. 三點 means the afternoon. For 七點 that half counts which keeps the stops in their order, then the one
 * that is still to come.
 *
 * @param {object[]} times from timesIn(), in the order of the stops
 * @param {number} now minute of the day
 * @returns {number[]} minutes of the day
 */
export function minutesOf(times, now) {
  const choices = times.map(({ hour, minute, half, sure }) => {
    if (hour > 12 || hour === 0) return [hour * 60 + minute];
    const am = (hour % 12) * 60 + minute;
    if (sure) return [half === 'pm' ? am + 720 : am];
    return hour === 12 || hour < 6 ? [am + 720] : [am, am + 720];
  });
  // Every way is kept for each last time: [steps back in time, times that are over, the sum]. The smallest wins.
  const less = (a, b) => { const at = a.findIndex((value, i) => value !== b[i]); return at >= 0 && a[at] < b[at]; };
  let ways = [{ chosen: [], cost: [0, 0, 0] }];
  for (const [i, some] of choices.entries()) {
    ways = some.map((at) => ways.map(({ chosen, cost }) => ({ chosen: [...chosen, at], cost: [cost[0] + (i > 0 && at < chosen[i - 1]), cost[1] + (at < now), cost[2] + at] })).reduce((best, way) => (less(way.cost, best.cost) ? way : best)));
  }
  return ways.reduce((best, way) => (less(way.cost, best.cost) ? way : best)).chosen;
}

// ---------------------------------------------------------------- the places

const FROM = /(?:由|從|从|(?<!\b(?:walk|walking|minutes?|mins?|away|far|m|metres|meters)\s)\bfrom|\bleaving|(?:我|人|車|车|而家|依家|宜家|現在|现在)\s*(?:係|喺|在)|\bI['’]?\s*a?m\s+(?:in|at))\s*$/i;
const LEAVE = /^\s*(?:出發|出发|開出|开出|出嚟|出來|出来)/;
const NOT_THERE = /(?:唔好|唔使|唔洗|唔駛|唔係|唔去|不用|不要|不去|無需|避開|避开|取消|\bnot|\bskip|\bcancel|\bavoid|\bdon['’]?t go)\s*(?:再)?\s*(?:去|到|返|to)?\s*$/i;
/** Names outside of Hong Kong. 深圳灣口岸 and 珠海學院 lie in Hong Kong. */
const OUTSIDE = /深圳(?![灣湾])|福田|皇崗|皇岗|前海|橫琴|横琴|拱北|廣州|广州|珠海(?![學学書书])|澳門|澳门|東莞|东莞|佛山|惠州|內地|内地|大陸|大陆|\b(?:Shenzhen(?! Bay)|Guangzhou|Zhuhai|Macau|Macao|Dongguan|Foshan|Huizhou)\b/gi;

/** Does a name lie outside of Hong Kong? For names that the lists do not have. */
export const isOutside = (name) => even(name).search(OUTSIDE) >= 0;

/** Words around a name that do not belong to it. */
const HEAD = /^(?:\s|(?:下個?|今個?)?(?:星期|禮拜)[一二三四五六日天]|\d{1,2}月\d{1,2}[日號号]|\d{1,2}[/-]\d{1,2}(?!\d)|後日|(?:next |on )?(?:mon|tues|wednes|thurs|fri|satur|sun)day\b|tomorrow\b|today\b|請問|想問|麻煩|唔該|我|要|想|會|就|先|再|即刻|而家|依家|宜家|今日|聽日|听日|大約|大约|大概|差不多|最遲|最早|約|左右|之前|前|內|嗰陣|鐘|跟住|跟手|之後|之后|然後|然后|最後|最后|同埋|同|and\b|then\b|after that\b|next\b|also\b|around\b|please\b)+/i;
const GO = /^(?:送貨去|送貨到|送去|去到|去|到|返去|返|喺|在|to\b|at\b|in\b|near\b|for\b)\s*/i;
const TAIL = /(?:\s|送貨|攞貨|交貨|落貨|上貨|接人|搵位|搵車位|泊車|停車|有冇位|有位|附近|嗰邊|個邊|嗰度|先|啦|呀|喇|吖|嘅|的|\bplease|\bpls|\bthanks|\bparking|\band|\bthen|\bat|\bby|\bnear)+$/i;
/** Verbs and things that follow 去 or a time without being a place. */
const NO_NAME = /^(?:mall\b|car ?park|parking|送|攞|接|搵|食|飲|買|睇|見|等|開|放|收|做|泊|停|拎|取|交|落|搬|裝|瞓|休|唔|不|冇|無|有|行|走|步|車|架|揸|邊|哪|公司|屋企|家|工|學|客|貨|時|咗|the\b|my\b|a\b|an\b|it\b|i\b|we\b|be\b|park\b|drop\b|pick\b|deliver|stop\b|see\b|get\b|go\b|leave\b|eat\b|meet|home\b|work\b|noon\b|night\b|least\b|most\b|once\b|high\b|tall\b|height\b|van\b|car\b|truck\b|walk|with\b|no\b)/i;

/**
 * Names of places that the lists do not have, taken from the parts of the sentence that hold a time or 去 and no known place.
 *
 * @param {string} words
 * @param {{from: number, to: number}[]} known everything that was read already
 * @param {{from: number, to: number}[]} times
 * @returns {{text: string, from: number, to: number}[]}
 */
function strangers(words, known, times) {
  const out = [];
  const ends = [...words.matchAll(/[，。；！？、,;!?\n()「」"“”/|>→]|\.(?=\s|$)|(?:跟住|跟手|之後|之后|然後|然后|最後|最后|\bthen\b|\band\b)/gi)].map((end) => ({ from: end.index, to: end.index + end[0].length, end: true }));
  const cuts = [...known.map((one) => ({ ...one, end: false })), ...ends].sort((a, b) => a.from - b.from);
  let at = 0;
  let last = null;
  for (const cut of [...cuts, { from: words.length, to: words.length, end: true }]) {
    if (cut.from > at) {
      let [from, text] = [at, words.slice(at, cut.from)];
      const drop = (pattern) => { const head = pattern.exec(text)?.[0] ?? ''; from += head.length; text = text.slice(head.length); return Boolean(head); };
      drop(HEAD);
      const go = drop(GO);
      drop(HEAD);
      text = text.replace(TAIL, '');
      const besideTime = times.some((time) => (last && time.from === last.from) || time.from === cut.from);
      const size = [...text.replace(/\s/g, '')].length;
      const isName = /^[A-Za-z][A-Za-z0-9 .'’&-]*$/.test(text) ? size >= 3 && size <= 30 : /^[\u3400-\u9fffA-Za-z0-9 ]+$/.test(text) && /[\u3400-\u9fff]/.test(text) && size >= 2 && size <= 12;
      if ((go || besideTime) && isName && !NO_NAME.test(text) && !HIGH.test(text) && !ON_FOOT.test(text)) out.push({ text, from, to: from + text.length });
    }
    if (cut.to > at) { at = cut.to; last = cut.end ? null : cut; }
  }
  return out;
}

/** 觀塘 apm, 沙田威院: the station only says in which district the place behind it lies. */
const isDistrictOf = (words, one, next) => Boolean(next) && one.place.kind === 'station' && next.place.kind !== 'station' && /^\s*[的嘅]?\s*$/.test(words.slice(one.to, next.from)) && metres(one.place, next.place) < 2500;

/**
 * Read the whole sentence.
 *
 * @param {string} text what the driver wrote
 * @param {object[]} index the places, from makeIndex()
 * @param {number} now minute of the day in Hong Kong
 * @returns {{carM: number|null, unclear: string|null, walk: object|null, stops: {place: object, at: number|null, sure: boolean}[], more: number,
 *   missing: {text: string, at: number|null, outside: boolean, maybe: object|null}[], left: {place: object, why: 'from'|'not'}[], alone: number[]}}
 *   at = minute of the day. sure = the driver said which half of the day. more = how many places did not fit into the plan. unclear = a height
 *   that could not be read. missing = names that the lists do not have, maybe = the one place that is written almost like it. left = places
 *   where he starts or does not go. alone = times without any place
 */
export function readSentence(text, index, now) {
  const words = even(text).slice(0, MOST_SIGNS);
  const { places, longer } = findPlaces(words, index);
  const { all, kept } = allTimes(words);
  let times = kept;
  const sizes = [...lengthsIn(words), ...heightsIn(words)];

  const outside = [];
  for (const one of words.matchAll(OUTSIDE)) {
    const last = outside.at(-1);
    const to = one.index + one[0].length;
    if (last && /^\s*[的嘅]?\s*$/.test(words.slice(last.to, one.index))) Object.assign(last, { text: words.slice(last.from, to), to }); // 深圳福田 is one name
    else outside.push({ text: one[0], from: one.index, to, outside: true });
  }
  const left = [];
  const named = places.filter((one, i) => {
    if (places.slice(0, i).some((before) => isDistrictOf(words, before, one) && before.gone)) return true;
    if (isDistrictOf(words, one, places[i + 1])) { one.gone = true; return false; }
    const before = words.slice(Math.max(0, one.from - 12), one.from);
    // 深圳羅湖 is on the other side of the border.
    const border = outside.find(({ to }) => to === one.from);
    if (border) { Object.assign(border, { text: words.slice(border.from, one.to), to: one.to }); return false; }
    const why = NOT_THERE.test(before) ? 'not' : FROM.test(before) || LEAVE.test(words.slice(one.to)) ? 'from' : null;
    // 沙田去觀塘: he comes from the first one, unless it has a time of its own.
    const comes = !why && i === 0 && places[1] && /^\s*(?:去|到|過|过|to|返)\s*$/i.test(words.slice(one.to, places[1].from)) && !times.some((time) => time.to <= one.from && /^\s*(?:去|到|返|喺)?\s*$/.test(words.slice(time.to, one.from)));
    if (why || comes) { left.push({ place: one.place, why: why ?? 'from' }); return false; }
    return true;
  });
  const borders = outside.filter((one) => !FROM.test(words.slice(Math.max(0, one.from - 9), one.from)) && !longer.some((other) => one.from < other.to && other.from < one.to));
  const known = [...places, ...longer, ...outside, ...all, ...sizes].sort((a, b) => a.from - b.from);
  const absent = [...longer, ...borders, ...strangers(words, known, times)];

  const items = [...named, ...absent].sort((a, b) => a.from - b.from);
  if (!times.length && items.length) {
    // 觀塘3 沙田5: a bare hour right beside each name
    const hours = [...words.matchAll(/(?<![\d.:A-Za-z])(\d{1,2})(?![\d.:A-Za-z%]|\s*(?:米|分|個|号|號|樓|座|噸|呎|尺|年|月|日|小時))/g)].map((one) => ({ from: one.index, to: one.index + one[0].length, hour: Number(one[1]), minute: 0, half: null, sure: Number(one[1]) > 12 }))
      .filter((one) => one.hour > 0 && one.hour < 24 && !sizes.some(({ from, to }) => one.from < to && from < one.to) && items.some(({ from, to }) => /^ ?$/.test(words.slice(Math.min(one.to, to), Math.max(one.from, from)))));
    if (hours.length === items.length) times = hours;
  }
  const mine = items.map(() => null);
  const free = new Set(times);
  if (times.length === items.length) times.forEach((time, i) => { mine[i] = time; free.delete(time); });
  else {
    // A time belongs to the place in the same part of the sentence, else to the next place behind it.
    const take = (i, time) => { if (time && mine[i] === null) { mine[i] = time; free.delete(time); } };
    const gap = (one, time) => (time.to <= one.from ? one.from - time.to : time.from - one.to);
    items.forEach((one, i) => {
      const { start, stop } = clause(words, one.from, one.to);
      take(i, [...free].filter((time) => time.from >= start && time.to <= stop).sort((a, b) => gap(one, a) - gap(one, b))[0]);
    });
    items.forEach(({ from }, i) => take(i, [...free].filter((time) => time.to <= from && !items.some((other) => other.from < from && other.from > time.to)).at(-1)));
  }
  const given = mine.filter(Boolean);
  const minutes = given.length ? minutesOf(given, now) : [];
  const at = items.map((_, i) => (mine[i] ? minutes[given.indexOf(mine[i])] : null));
  const stops = items.flatMap((one, i) => (one.place ? [{ place: one.place, at: at[i], sure: mine[i]?.sure ?? false }] : []));
  if (stops.every((stop) => stop.at !== null)) stops.sort((a, b) => a.at - b.at);
  return {
    carM: heightIn(words), unclear: unclearHeight(words), walk: walkIn(words), stops: stops.slice(0, MOST_STOPS), more: Math.max(0, stops.length - MOST_STOPS), left,
    missing: items.flatMap((one, i) => (one.place ? [] : [{ text: one.text, at: at[i], outside: Boolean(one.outside), maybe: one.outside ? null : longer.includes(one) ? one.near : nearName(one.text, index) }])),
    alone: free.size ? minutesOf([...free], now) : [],
  };
}

/** Is there anything in the sentence that this page can use? "And if my van is 2.3 m high?" has no place and is a question all the same. */
export const hasWishes = ({ carM, walk, stops }) => carM !== null || walk !== null || stops.length > 0;
