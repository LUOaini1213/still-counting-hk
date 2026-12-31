// Finds a place in Hong Kong by its name, without asking anybody: MTR stations, well-known places, the car parks themselves and all
// schools and kindergartens. The names come from open lists, see data/places.json and data/schools.json.
//
// Only when somebody presses the button, askGovernment() sends the typed text to the government's address lookup.

/** Traditional and simplified signs that differ, from the names that the official list gives in both. Both sides of a search go through it. */
let simple = new Map();
export function setSigns(pairs) {
  simple = new Map();
  for (let i = 0; i + 1 < pairs.length; i += 2) simple.set(pairs[i], pairs[i + 1]);
}
const toSimple = (text) => [...text].map((sign) => simple.get(sign) ?? sign).join('');

/** One spelling for a comparison: small letters, simplified signs, no spaces and no signs in between. */
export const plain = (text) => toSimple(String(text ?? '').normalize('NFKC').toLowerCase()).replace(/[^\p{L}\p{N}]/gu, '');

/** The 18 districts, for the lists that name them in Chinese only. */
const DISTRICTS = { 中西區: 'Central and Western', 灣仔區: 'Wan Chai', 東區: 'Eastern', 南區: 'Southern', 油尖旺區: 'Yau Tsim Mong', 深水埗區: 'Sham Shui Po', 九龍城區: 'Kowloon City', 黃大仙區: 'Wong Tai Sin', 觀塘區: 'Kwun Tong',
  葵青區: 'Kwai Tsing', 荃灣區: 'Tsuen Wan', 屯門區: 'Tuen Mun', 元朗區: 'Yuen Long', 北區: 'North', 大埔區: 'Tai Po', 沙田區: 'Sha Tin', 西貢區: 'Sai Kung', 離島區: 'Islands' };

const STATION_WORDS = /(?:港[鐵铁]|地[鐵铁]|\bmtr\b|\bstation\b|\bstn\b|站)/giu;
const CAR_PARK_WORDS = /(?:時租|时租|公眾|公众)?停[車车][場场]|\bcar ?parks?\b|\bparking\b/giu;
const BONUS = { station: 9, place: 7, carpark: 4, school: 0, address: 0 };

/**
 * Bring all lists into one.
 *
 * @param {{places?: any[][], schools?: any[][], carParks?: object}} lists rows as in the data files
 * @returns {object[]} {kind, tc, en, dtc, den, lat, lon, names} names = every spelling to compare with
 */
export function makeIndex({ places = [], schools = [], carParks = {} }) {
  const out = [];
  const add = (place, names) => out.push({ ...place, names: [...new Set(names.map(plain))].filter(Boolean) });
  for (const [kind, tc, en, others, dtc, lat, lon] of places) {
    const more = others ? others.split(' ') : [];
    add({ kind, tc: kind === 'station' ? `${tc}站` : tc, en: kind === 'station' ? `${en} Station` : en, short: { tc, en }, dtc, den: DISTRICTS[dtc] ?? '', lat, lon, more }, [tc, en, ...more, ...(kind === 'station' ? [`${tc}站`, `港鐵${tc}站`, `${en} station`, `mtr ${en}`] : [])]);
  }
  for (const [code, one] of Object.entries(carParks)) {
    add({ kind: 'carpark', code, tc: one.tc, en: one.en, dtc: one.dtc, den: one.den, lat: one.lat, lon: one.lon }, [one.tc, one.en, ...[one.tc, one.en].flatMap((name) => [name.replace(CAR_PARK_WORDS, ''), name.replace(/[(（][^)）]*[)）]/g, '').replace(CAR_PARK_WORDS, '')])]);
  }
  for (const [tc, en, dtc, den, lat, lon] of schools) add({ kind: 'school', tc, en, dtc, den, lat, lon }, [tc, en]);
  return out;
}

/**
 * The places whose name fits what somebody types, the best one first.
 *
 * @param {string} query
 * @param {object[]} index from makeIndex()
 * @param {number} [limit]
 * @returns {(object & {fit: 'same'|'starts'|'inside'|'near'})[]} near = nothing fits, but one station or well-known place is written almost like this
 */
export function search(query, index, limit = 6) {
  const asked = plain(query);
  if (!asked) return [];
  const isStation = STATION_WORDS.test(query);
  STATION_WORDS.lastIndex = 0;
  const short = plain(String(query).replace(STATION_WORDS, ''));
  const found = [];
  for (const place of index) {
    let best = null;
    for (const name of place.names) {
      const fit = name === asked || (place.kind === 'station' && isStation && name === short) ? 'same' : name.startsWith(asked) ? 'starts' : asked.length > 1 && name.includes(asked) ? 'inside' : null;
      const score = { same: 100, starts: 70, inside: 45 }[fit];
      if (score && score - name.length / 8 > (best?.score ?? 0)) best = { fit, score: score - name.length / 8 };
    }
    if (best) found.push({ place, fit: best.fit, score: best.score + BONUS[place.kind] });
  }
  found.sort((a, b) => b.score - a.score || (a.place.tc < b.place.tc ? -1 : 1));
  const near = found.length ? null : nearName(query, index);
  if (near) return [{ ...near, fit: 'near' }];
  const out = [];
  for (const { place, fit } of found) {
    // The same name at the same spot stands in two lists now and then.
    if (!out.some((one) => one.tc === place.tc && Math.abs(one.lat - place.lat) + Math.abs(one.lon - place.lon) < 0.002)) out.push({ ...place, fit });
    if (out.length === limit) break;
  }
  return out;
}

/**
 * One place for a name, or a short list to choose from. Never a guess: a name that only stands inside a longer text is a choice.
 *
 * @returns {{place: object}|{choices: object[]}}
 */
export function resolve(name, index) {
  const found = search(name, index, 6);
  const same = found.filter(({ fit }) => fit === 'same');
  // "沙田" is the station and nothing else: the station comes first, and it is the middle of the district.
  if (same.length === 1 || (same.length && ['station', 'place'].includes(same[0].kind))) return { place: same[0] };
  const starts = found.filter(({ fit }) => fit === 'starts');
  if (!same.length && starts.length === 1 && found.length === 1) return { place: starts[0] };
  return { choices: found.slice(0, 5) };
}

/** How many signs must change to make one text of the other: a wrong sign, a missing one, one too many, or two that changed places. */
function slips(a, b) {
  let [older, old] = [[], Array.from({ length: b.length + 1 }, (_, i) => i)];
  for (let i = 1; i <= a.length; i += 1) {
    const row = [i];
    for (let k = 1; k <= b.length; k += 1) {
      row[k] = Math.min(old[k] + 1, row[k - 1] + 1, old[k - 1] + (a[i - 1] === b[k - 1] ? 0 : 1));
      if (i > 1 && k > 1 && a[i - 1] === b[k - 2] && a[i - 2] === b[k - 1]) row[k] = Math.min(row[k], older[k - 2] + 1);
    }
    [older, old] = [old, row];
  }
  return old[b.length];
}

/**
 * The one station or well-known place that is written almost like this: 銅羅灣, Causway Bay. It is only ever a question, never an answer.
 *
 * @returns {object|null} null when nothing or more than one fits
 */
export function nearName(text, index) {
  const asked = plain(String(text).replace(STATION_WORDS, ''));
  const latin = /^[a-z0-9]+$/.test(asked);
  const most = latin ? (asked.length < 5 ? 0 : asked.length < 11 ? 1 : 2) : asked.length < 3 || asked.length > 12 ? 0 : 1;
  let best = most + 1;
  let found = new Set();
  for (const place of index) {
    if (place.kind !== 'station' && place.kind !== 'place') continue;
    for (const name of place.names) {
      if (/^[a-z0-9]+$/.test(name) !== latin || /(?:站|station)$/.test(name)) continue;
      const count = Math.abs(name.length - asked.length) > most ? 99 : slips(asked, name);
      if (count < best) { best = count; found = new Set(); }
      if (count === best && count <= most) found.add(place);
    }
  }
  if (!found.size && asked.length > 1) found = new Set(index.filter(({ kind, names }) => (kind === 'station' || kind === 'place') && names.some((name) => name.startsWith(asked) && !name.endsWith('站'))));
  return found.size === 1 ? [...found][0] : null;
}

/**
 * What can stand behind the name of a district so that the two together name something else, often far away: 大埔道 is in 深水埗, 太子大廈 in
 * 中環, Tai Po Road in Sham Shui Po. Such a longer name is not in our lists (one that is wins by its length), so nobody is sent to the station.
 */
const LONGER_ZH = /^[正新舊甲乙丙東南西北中上下前後海濱]{0,2}(?:道|街(?![市位邊口坊頭])|路(?![邊口程上線])|徑|里(?!面)|巷(?!口)|大廈|大樓|廣場|中心(?![點地])|花園|工業|商業[大中]|新?村|邨|苑|坊(?!眾)|隧道|公園|碼頭|酒店|大學|學校|中學|小學|醫院|診所|泳池|遊樂場|運動場|體育館|城(?!市)|廟)[東南西北]?(?:\s*\d+[A-Za-z]?\s*[號号]?)?/;
/** 觀塘成業街6號, 旺角彌敦道700號: a street inside of the district. The station is near, and the page asks if it will do. */
const STREET_ZH = /^\s*(?!附近)[^\s\d\p{P}行去到返過食買送接係喺在同和與及有條個呢嗰搵泊停]{1,4}(?:道|街(?![市位邊口坊頭])|路(?![邊口程上線])|徑|里(?!面)|巷(?!口))[東南西北中]?(?:\s*\d+[A-Za-z]?\s*[號号]?)?/u;
const LONGER_EN = /^\s+(?:(?:north|south|east|west|main|new|old|industrial)\s+)?(?:road|rd|street|st|avenue|ave|lane|path|drive|terrace|court|house|building|bldg|plaza|centre|center|gardens?|estate|tower|mansions?|tunnel|pier|village|hospital|school|university|hotel)\b\.?/i;

/** Names that mean something else in a sentence. They count only with 站 or "station" behind them. */
const COMMON = new Set(['香港', '九龍', '大學', '機場', 'hong kong', 'kowloon', 'university', 'airport', 'central', 'olympic'].map(plain));

/**
 * All places that a sentence names, in their order.
 *
 * @param {string} text
 * @param {object[]} index
 * @returns {{places: {place: object, from: number, to: number}[], longer: {text: string, from: number, to: number, near: object|null}[]}} longer = names
 *   that only begin like a place of the lists: 大埔道. near = the place, when the longer name is a street in it: 觀塘成業街6號
 */
export function findPlaces(text, index) {
  const signs = [...String(text)];
  // Each sign keeps its place, so the text is made plain sign by sign.
  const kept = [];
  let at = 0;
  for (const sign of signs) {
    for (const one of plain(sign)) kept.push({ sign: one, from: at, to: at + sign.length });
    at += sign.length;
  }
  const line = kept.map(({ sign }) => sign).join('');
  const isLatin = (sign) => sign !== undefined && /[a-z0-9]/.test(sign);
  const hits = [];
  for (const place of index) {
    for (const name of place.names) {
      if (name.length < 2 || (/^[a-z0-9]+$/.test(name) && name.length < 3)) continue;
      for (let start = line.indexOf(name); start >= 0; start = line.indexOf(name, start + 1)) {
        const end = start + name.length;
        const [first, last] = [kept[start], kept[end - 1]];
        // "austin" must not be found in "Kwun Tong at Austin's"? A Latin name begins and ends at a word.
        if (isLatin(line[start]) && isLatin(text[first.from - 1]?.toLowerCase())) continue;
        if (isLatin(line[end - 1]) && isLatin(text[last.to]?.toLowerCase())) continue;
        const behind = text.slice(last.to, last.to + 9);
        const withStation = /^\s*(?:港[鐵铁]|地[鐵铁])?站/.test(behind) || /^\s*(?:mtr )?station/i.test(behind);
        if (COMMON.has(name) && !withStation) continue;
        const rest = place.kind === 'station' || place.kind === 'place' ? text.slice(last.to) : '';
        const [more, street] = isLatin(line[end - 1]) ? [LONGER_EN.exec(rest), null] : [LONGER_ZH.exec(rest), STREET_ZH.exec(rest)];
        hits.push({ place, from: first.from, to: last.to + (more ?? street ?? [''])[0].length, size: name.length, rank: BONUS[place.kind], longer: Boolean(more ?? street), near: !more && street ? place : null });
      }
    }
  }
  // The longest name of the lists wins, and of equal ones the station: 葵芳 is the station, not 葵芳停車場.
  hits.sort((a, b) => b.size - a.size || b.rank - a.rank);
  const taken = [];
  for (const hit of hits) {
    const second = hits.some((one) => one.from === hit.from && one.size === hit.size && one.rank > hit.rank);
    if (!second && !taken.some((one) => hit.from < one.to && one.from < hit.to)) taken.push(hit);
  }
  taken.sort((a, b) => a.from - b.from);
  return {
    places: taken.filter(({ longer }) => !longer).map(({ place, from, to }) => ({ place, from, to })),
    longer: taken.filter(({ longer }) => longer).map(({ from, to, near }) => ({ text: text.slice(from, to).trim(), from, to, near })),
  };
}

export const placesIn = (text, index) => findPlaces(text, index).places;

// ---------------------------------------------------------------- the government's address lookup, only after a press

export const LOOKUP = 'https://www.als.gov.hk/lookup';

/** The address that would be asked. The typed text is in it, nothing else. */
export const lookupUrl = (text) => `${LOOKUP}?q=${encodeURIComponent(String(text).trim().slice(0, 100))}&n=8`;

/** Read an answer of the lookup: {tc|en label, lat, lon}, the best ones first. */
export function readLookup(json, lang) {
  const out = [];
  for (const { Address, ValidationInformation } of json?.SuggestedAddress ?? []) {
    const found = Address?.PremisesAddress;
    const zh = found?.ChiPremisesAddress;
    const en = found?.EngPremisesAddress;
    const lat = Number(found?.GeospatialInformation?.Latitude ?? zh?.GeospatialInformation?.Latitude ?? en?.GeospatialInformation?.Latitude);
    const lon = Number(found?.GeospatialInformation?.Longitude ?? zh?.GeospatialInformation?.Longitude ?? en?.GeospatialInformation?.Longitude);
    if (!(lat > 22.1 && lat < 22.6 && lon > 113.8 && lon < 114.5)) continue;
    const part = zh ?? en ?? {};
    const street = part.ChiStreet ?? part.EngStreet;
    const estate = (part.ChiEstate ?? part.EngEstate)?.EstateName;
    const district = (part.ChiDistrict ?? part.EngDistrict)?.DcDistrict ?? '';
    const number = street?.BuildingNoFrom ? `${street.BuildingNoFrom}${street.BuildingNoTo ? `-${street.BuildingNoTo}` : ''}` : '';
    const where = zh ? [street?.StreetName, number && `${number}號`].filter(Boolean).join('') : [number, street?.StreetName].filter(Boolean).join(' ');
    const label = [part.BuildingName, estate, where].filter(Boolean).filter((one, i, all) => all.indexOf(one) === i).join(lang === 'zh' ? '，' : ', ');
    if (label && !out.some((one) => one.tc === label)) out.push({ kind: 'address', tc: label, en: label, dtc: district, den: district, lat, lon, score: ValidationInformation?.Score ?? 0 });
  }
  return out.slice(0, 5);
}

/**
 * Send the typed text to the address lookup of the Hong Kong government. Called only by a press on its button.
 *
 * @returns {Promise<object[]|null>} null when it did not answer
 */
export async function askGovernment(text, lang = 'zh', fetch = globalThis.fetch) {
  const control = new AbortController();
  const timer = setTimeout(() => control.abort(), 8_000);
  try {
    // These two headers are on the browser's safe list, so it asks no permission first.
    const answer = await fetch(lookupUrl(text), { signal: control.signal, credentials: 'omit', referrerPolicy: 'no-referrer', headers: { Accept: 'application/json', 'Accept-Language': lang === 'zh' ? 'zh-Hant' : 'en' } });
    return answer.ok ? readLookup(await answer.json(), lang) : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
