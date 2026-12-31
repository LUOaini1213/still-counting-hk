// A driver's sentence without an AI model: fixed rules read it (js/read.js), and the page plans with what they found.
// The page says so every time. With an AI key the sentence goes to the assistant instead, see site.js.
import { hasWishes, readSentence, timesIn } from './read.js';
import { TEXTS } from './texts.js';
import { DAY, minuteOfDay } from './time.js';

/** Sentences to try. They are invented. What the page answers is worked out from the numbers of that moment. */
export const SAMPLES = Object.freeze({
  zh: ['我架客貨車高兩米，三點去觀塘，之後五點去沙田，唔想行多過五分鐘', '車高兩米三，朝早十點去威院，十二點去又一城，步行十分鐘內', 'My van is 2.1 m high. Causeway Bay at 2 pm, then Cyberport at 4 pm.'],
  en: ['My van is 2 m high. Kwun Tong at 3 pm, then Sha Tin at 5 pm. I can’t walk more than five minutes.', 'Height 2.3 m. Prince of Wales Hospital at 10 am, Festival Walk at noon, at most 10 minutes on foot.', '我架客貨車高兩米一，兩點去銅鑼灣，四點去數碼港'],
});

/**
 * Words for the day, before the rules read the sentence: 明天下午三點, 聽朝九點, 下週一. They are neither a place nor a part of the time. 聽朝 and
 * 明早 are the morning, 明晚 is the evening, the rest becomes 今日. Only this file uses them, so nothing changes for a model (js/read.js is also
 * the check of the model).
 *
 * @param {string} text
 * @param {number} [weekday] today: 0 = Sunday
 * @returns {{text: string, otherDay: boolean}} otherDay = the driver speaks of another day than today
 */
export function plainDays(text, weekday = -1) {
  let otherDay = false;
  const day = (pattern, word, other = true) => { text = text.replace(pattern, () => { otherDay ||= other; return word; }); };
  text = text.normalize('NFKC');
  day(/(?:聽日|听日|明天|明日|後天|后天|後日|大後日)\s*(?:朝早|早上|一早|早)|聽朝早?|听朝早?|明朝|明早|聽早/g, '朝早');
  day(/今朝早?|今早/g, '朝早', false);
  day(/明晚|後晚|(?:聽日|听日|明天|明日|後天|后天|後日)\s*(?:晚上|夜晚|晚)|聽晚|听晚/g, '今晚');
  day(/今天/g, '今日', false);
  day(/大後日|大后天|大後天|後天|后天|後日|明天|明日|聽日|听日/g, '今日');
  text = text.replace(/(下一?[個个]?|這[個]?|这个?|今個?|本)?(?:星期|禮拜|礼拜|週|周)([一二三四五六日天])/g, (_, which, name) => {
    otherDay ||= Boolean(which?.startsWith('下')) || '日一二三四五六'.indexOf(name === '天' ? '日' : name) !== weekday;
    return '今日';
  });
  if (/\btomorrow\b|\bnext (?:mon|tues|wednes|thurs|fri|satur|sun)day\b/i.test(text)) otherDay = true;
  return { text, otherDay };
}

/** Vehicles whose spaces are not in these checks. 客貨車 is a van and may use a space for private cars, by the Transport Department. */
const OTHER_VEHICLE = /[\d.一二兩两三四五六七八九十半]+\s*噸(?:重)?(?:貨車|车|車)?|(?:輕型|中型|重型)?(?<!客)[貨货]車(?!場|位)|電單車|电单车|綿羊仔|旅遊巴士?|旅巴|貨櫃車|拖頭|復康巴士?|小巴(?!站)|傷殘|残疾|殘疾|輪椅|\b(?:truck|lorry|motor(?:cycle|bike)|coach|minibus|wheelchair|disabled)\b/i;
/** Things that a driver asks for and that this page does not know. */
const NOT_COVERED = /幾錢|幾多錢|几钱|多少錢|多少钱|收費|收费|價錢|价钱|免費|免费|充電|充电|訂位|订位|預訂|预订|預約|\b(?:fees?|prices?|how much|charg(?:e|er|ing)|book(?:ing)?|reserv(?:e|ation))\b/i;

/** The sentence without the word for such a vehicle, which would look like a place without a name in the lists: 電單車三點去觀塘. */
const withoutVehicle = (text) => text.replace(OTHER_VEHICLE, ' ');

/** The height limit of a car park is no height of the van: 裕民坊限高2.0米，去唔去得？ 限高兩米三以上 is what he looks for, so it stays. js/read.js is as it was: it is also the check of the model. */
const LIMIT = /(?<!(?:車高|车高|車身|车身)[^，。,;]{0,6})(?:限高|高限|高度限制|\b(?:height )?limit(?: (?:of|is))?|\bclearance(?: (?:of|is))?)[^\d零一二兩两三四，。,;]{0,6}(?:\d(?:\.\d+)?|[一二兩两三四])\s*(?:米|公尺|m\b|met(?:re|er)s?\b)(?![半零一二三四五六七八九\d]*\s*或?以上)(?:半|[零一二三四五六七八九\d]{1,2})?/gi;
const withoutLimit = (text) => text.replace(LIMIT, ' ');
/** 九龍東 is no station: without this the page would take 九龍站, on the other side of Kowloon. */
const WIDE = /九[龍龙][東东西](?![站華华方洋貢贡頭头])|[東东]九[龍龙]|\b(?:East Kowloon|Kowloon East|West Kowloon(?! Station)|Kowloon West)\b/i;
/** 朝早九點去…，十一點去…: the later hour is the morning, too. */
function morning(text) {
  let hour = 0; let out = ''; let last = 0;
  for (const one of timesIn(text)) {
    if (one.half === 'am' && one.hour < 12) hour = one.hour;
    else if (one.half === null && one.hour < 12 && hour && one.hour > hour) { out += `${text.slice(last, one.from)}朝早`; last = one.from; hour = one.hour; } else hour = 0;
  }
  return out + text.slice(last);
}

/** What stands above the plan about such a sentence: [text for one language, ...]. */
export function besideTheChecks(text, otherDay) {
  const even = text.normalize('NFKC');
  const vehicle = OTHER_VEHICLE.exec(even)?.[0].trim();
  const asks = NOT_COVERED.test(even);
  return (t) => [vehicle && t.otherVehicle(vehicle), asks && t.notCovered, otherDay && t.otherDay].filter(Boolean);
}

/** Chinese for a sentence with Chinese signs, else English. */
export const languageOf = (text) => (/[\u3400-\u9fff]/.test(text) ? 'zh' : 'en');

/**
 * Read a sentence with fixed rules and let the page plan.
 *
 * @param {object} page the page object
 * @param {string} text
 * @returns {Promise<{ok: boolean, kind: 'plan'|'place'|'settings'|'none', lang: 'zh'|'en', reply: string, text: string, missing: object[]}>}
 *   reply = what the chat says, in the language of the sentence. The page itself keeps its own language. missing = names that are not in the
 *   lists, see js/read.js: the page offers a button for each
 */
export async function sayByRules(page, text) {
  const lang = languageOf(text);
  const words = TEXTS[lang];
  let missing = [];
  const answer = (ok, kind, ...said) => ({ ok, kind, lang, reply: said.flat().filter(Boolean).join('\n'), text, missing });
  await page.openPlaces(true);
  if (!page.world) return answer(false, 'none', words.sayBusy);
  if (!page.index.length) return answer(false, 'none', words.noLists);
  const { text: plain, otherDay } = plainDays(text, Math.floor(page.now() / DAY + 1 / 3 + 4) % 7); // 1 January 1970 was a Thursday, and Hong Kong is eight hours ahead
  const beside = besideTheChecks(text, otherDay);
  const wide = WIDE.exec(plain)?.[0];
  if (wide) return answer(false, 'none', words.wideArea(wide));
  const found = readSentence(morning(withoutLimit(withoutVehicle(plain))), page.index, otherDay ? 7 * 60 : minuteOfDay(page.now())); // on another day nothing is over yet: 九點 is the morning, 六點 the evening
  const { carM, unclear, walk, stops, more, left, alone } = found;
  missing = found.missing;
  // A height that nobody can read: no plan, because the next best number could be too low.
  if (unclear) return answer(false, 'none', words.unclearHeight(unclear));
  if (!hasWishes(found)) return answer(false, 'none', missing.length ? missing.map(words.missing) : words.notHeard, beside(words));
  const wished = page.setWishes({ carM, walkM: walk?.m });
  if (!wished.ok) return answer(false, 'none', wished.say);

  const { carM: usedM, walkM } = page.settings;
  const heardIn = (t) => `${t.heard([carM === null ? t.heardCarDefault(usedM) : t.heardCar(carM), walk === null ? t.heardWalkDefault(walkM) : t.heardWalk(walk), ...stops.map((stop) => t.heardStop(stop)), ...left.map((one) => t.heardLeft(one))])}`;
  /** What was not read or did not fit. It stands above the plan, in the chat and in the copy for the driver. */
  const notesIn = (t) => [...missing.map(t.missing), ...alone.map(t.alone), ...(more ? [t.manyStops(more)] : []), ...beside(t)]; // the names first: js/main.js puts a button behind each
  const heard = [heardIn(words), ...notesIn(words)];
  const lines = (result) => result.stops.map((stop) => `${words.stopAt(stop)} ${stop.say}`);
  if (!stops.length) {
    // A sentence with a time speaks of a place, and none was found: a name that is not in the lists, or the lists did not load.
    if (missing.length) return answer(false, 'none', heard);
    if (timesIn(plain).length || left.length) return answer(false, 'none', heard, words.notHeard);
    // "And if my van is 2.3 m high?" about the plan or the place that is on the page already.
    const plan = page.planResult(lang);
    return plan.ok ? answer(true, 'plan', heard, lines(plan)) : answer(true, 'settings', heard, page.result(lang).say);
  }
  if (stops.length === 1 && !missing.length && !alone.length && !beside(words).length) {
    page.setPlace(stops[0].place);
    const result = page.result(lang);
    return answer(result.ok, 'place', heard, result.say, result.ok && `${page.sayOver([stops[0].at], lang)}${words.sayRead(page.world.at)}`);
  }
  const planned = page.planStops(stops, { heard: heardIn, notes: notesIn, missing, text, by: 'code' });
  if (!planned.ok) return answer(false, 'none', planned.say);
  const result = page.planResult(lang);
  return answer(true, 'plan', heard, lines(result), result.say);
}
