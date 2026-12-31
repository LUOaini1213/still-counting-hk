// Every sentence of the page, in Traditional Chinese (Hong Kong wording) and in English. The same functions serve the page and the
// results that the AI model reads, so both say the same. Models copy the texts of the results nearly word for word, so each one speaks to
// the driver and not about him. Plain functions: no page, no network.
//
// What the words may claim: a number "stands still" when our readings were equal. Nothing is said about the reason, and never that a
// car park is full or empty. "30" and "99" are most likely "or more": that is our reading of the numbers, and it is called so.
import { clockText, dateText } from './time.js';
import { RULES } from './rules.js';
import { LINE_M_PER_MIN } from './read.js';

const m2 = (m) => m.toFixed(2);
const minutesOnFoot = (m) => Math.max(1, Math.round(m / LINE_M_PER_MIN));
export const hhmm = (minute) => `${String(Math.floor(minute / 60) % 24).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;

/** "14:32", or with the day when it is another day than `now` */
const stamp = (at, now, lang) => (dateText(at, lang, now) === dateText(now, lang, now) ? clockText(at) : lang === 'zh' ? `${dateText(at, lang, now)} ${clockText(at)}` : `${clockText(at)} on ${dateText(at, lang, now)}`);

/** "去 apm 停車場": a space between Chinese and a name that begins with Latin letters. */
const sp = (name) => (/^[A-Za-z0-9]/.test(name) ? ` ${name}` : name);

const zh = {
  lang: 'zh',
  htmlLang: 'zh-Hant-HK',
  title: 'Still Counting 香港版：出發前，先查清楚車位數字',
  question: (n) => (n === null ? '附近有空位嗎？' : `顯示${n}個空位，就可以去嗎？`),
  name: (one) => one?.tc || one?.en || '',
  district: (one) => one?.dtc || one?.den || '',
  or: '或以上',
  stampText: (at, now) => stamp(at, now, 'zh'),
  dateText: (at, now) => dateText(at, 'zh', now),

  label: { still: '停住不動', old: '更新時間太舊', few: '少於5個', zero: '顯示0個', tight: '高度沒有餘量', low: '限高不足', not_compared: '未能核對', no_number: '沒有數字', unlisted: '限高未列明', passes: '通過檢查' },
  why(card, { carM, now, since }) {
    switch (card.reason) {
      case 'still': return `${since ? `由${dateText(since.since, 'zh', now)}起，${since.readings}次讀數都是${card.number}。` : `過去24小時都是${card.number}。`}${card.updated ? `更新時間${stamp(card.updated, now, 'zh')}。` : ''}`;
      case 'old': return card.updated ? `最後更新是${stamp(card.updated, now, 'zh')}，已超過一小時。` : '官方數據沒有寫可用的更新時間。';
      case 'few': return card.number === 0 ? '官方數據顯示0個，按它的定義即是已滿。' : `只顯示${card.number}個，未必等到你來。`;
      case 'tight': return `限高${m2(card.limit)}米，車高${m2(carM)}米。我們要求多${Math.round(RULES.spareM * 100)}厘米。`;
      case 'low': return `限高${m2(card.limit)}米，低過車高${m2(carM)}米。`;
      case 'not_compared': return '過去24小時的讀數不足，看不出數字會不會變。';
      case 'no_number': return { '-1': '營辦商沒有提供數字。', B: '只說有或沒有，不說幾多個。', C: '官方數據顯示關閉。' }[card.shows] ?? '沒有時租私家車位的數字。';
      case 'unlisted': return `${zh.moving(card)}但官方數據沒有列明限高，先看入口標示。`;
      default: return `${zh.moving(card)}限高${m2(card.limit)}米。`;
    }
  },
  moving(card) {
    if (card.group === 'cap_30' || card.group === 'cap_99') return `過去24小時都是${card.number}，很可能是上限。`;
    if (card.group === 'own_top') return `過去24小時都是${card.number}，是它出現過的最高數字，可能全部空置，也可能是上限。`;
    return '數字在變動，';
  },
  capNote: (n) => `很可能是${n}或以上（推斷）`,
  far: (m) => `直線${m}米`,
  spaces: (card) => (card.number === null ? '沒有數字' : `${card.number}個${card.orMore ? '或以上' : ''}`),
  line: ({ low, high, flat, count }) => (!count ? '沒有過去的讀數' : flat ? `28日：${count}次讀數都是${low}` : `28日：${low}至${high}`),
  lineAlt: ({ low, high, flat, count }) => (!count ? '沒有過去的讀數' : flat ? `過去28日，${count}次讀數都是${low}` : `過去28日，${count}次讀數由${low}至${high}`),

  goHere: '去這裏',
  wasHere: '當時可去',
  yours: '你選的',
  backup: '後備',
  alsoPasses: '也通過',
  crossed: '不要去：',
  take: '改去這裏',
  route: '開地圖',
  routeAlt: (name) => `在 Google 地圖看去${name}的路線`,
  record: '<span class="long">翻查</span>紀錄',
  waiting: '核對中',
  reading: '正在讀取運輸署的數字',
  comparing: '數字已到，正在核對過去24小時的讀數。',
  near: (place, m) => `${place}直線${m}米內`,
  noneNear: (place, m) => `${place}直線${m}米內，官方名單上沒有停車場。`,
  nonePass: (place, m) => `${place}直線${m}米內，沒有停車場通過全部檢查。`,
  nonePassHint: '你可以：',
  widen: (m) => `看遠一點：${m}米內`,
  widenAnd: (n) => (n ? `，有${n}個通過` : '，也沒有通過的'),
  widened: (m) => `現在看到直線${m}米內。`,
  narrow: (m) => `回到${m}米`,
  askNearest: (card, name) => `最近而限高未列明：${name}，${zh.spaces(card)}，直線${card.metres}米。入口標示才作準。`,
  askCloser: (card, name) => `較近但限高未列明：${name}，${zh.spaces(card)}，直線${card.metres}米。`,
  noBackup: '附近沒有第二個通過檢查的停車場。',
  showAll: (n) => `看全部${n}個停車場`,
  showLess: '只看四個',
  at: ({ kind, at, now }) => (kind === 'saved' ? `${dateText(at, 'zh', now)} ${clockText(at)}的讀數` : `${clockText(at)}的實時讀數`),
  savedBanner: (at) => `這是${dateText(at, 'zh', Date.now())} ${clockText(at)}的已存讀數，不是現在的情況。`,
  failedBanner: (at) => `運輸署的實時數字未有回應。以下是${dateText(at, 'zh', Date.now())} ${clockText(at)}的已存讀數，只供示範，請勿依此出發。`,
  staleNote: (at) => `未能更新，仍是${clockText(at)}的讀數。`,
  missingNote: (n) => `過去24小時有${n}次讀數未能取得，所以部分停車場不能核對。`,
  lateNote: (at, now) => `官方數據最新的更新時間是${stamp(at, now, 'zh')}。可能是官方數據遲了，也可能是這部裝置的時鐘不準。`,
  fewNote: (n) => `官方檔案這次只有${n}個停車場有數字，比平時少很多。附近可能還有停車場，這裏看不到。`,
  nothing: '數據檔案未能載入。請重新載入頁面。',
  reload: '重新載入',
  now: '現在',
  savedShort: '12月25日 14:34',

  place: '地點',
  placeHint: '港鐵站、醫院、屋邨、學校、停車場',
  ownHint: '3點觀塘，5點沙田，車高2米',
  height: '車高',
  walk: '步行',
  walkOption: (m) => `${m}米，約${minutesOnFoot(m)}分鐘`,
  lower: '矮5厘米',
  higher: '高5厘米',
  kinds: { station: '港鐵站', place: '地點', carpark: '停車場', school: '學校', address: '地址' },
  notFound: (text) => `名單上沒有「${text}」。`,
  lookup: (text) => `在政府地址搜尋找「${text}」`,
  lookupNote: '按下後，你輸入的文字會送到政府地址搜尋服務（als.gov.hk）。',
  lookupBusy: '正在問政府地址搜尋。',
  lookupNone: '政府地址搜尋也找不到。試試附近的港鐵站。',
  lookupFailed: '政府地址搜尋沒有回應。試試附近的港鐵站。',
  results: (n) => `${n}個結果`,

  planTitle: '行程',
  heard: (parts) => `讀到：${parts.join('；')}。`,
  heardCar: (m) => `車高${m2(m)}米`,
  heardCarDefault: (m) => `沒有寫車高，用${m2(m)}米`,
  heardWalk: ({ m, minutes, cut }) => (cut ? `${minutes ? `步行${minutes}分鐘，` : ''}這一頁最遠看直線${m}米` : minutes ? `步行${minutes}分鐘，即直線約${m}米` : `直線${m}米內`),
  heardWalkDefault: (m) => `沒有寫步行多遠，用直線${m}米`,
  heardStop: ({ at, place }) => `${at === null ? '' : `${hhmm(at)} `}${zh.name(place)}`,
  heardLeft: ({ place, why }) => (why === 'from' ? `${zh.name(place)}是出發地，沒有查` : `${zh.name(place)}不去，沒有查`),
  missing: ({ text, at, outside, maybe }) => (outside ? `「${text}」不在香港，這一頁只查香港的停車場。` : `${at === null ? '' : `${hhmm(at)} `}「${text}」不在名單上，沒有查。${maybe ? `是不是${zh.name(maybe)}？` : ''}`),
  otherVehicle: (text) => `這裏只查私家車時租車位，沒有查「${text}」的車位。`,
  notCovered: '收費、充電和訂位不在檢查之內，請看停車場的告示。',
  otherDay: '你說的是另一日。車位數字是現在的，當日出發前請再查。',
  listNote: '這套官方數據沒有包括所有停車場。',
  noLists: '地點名單未能載入，所以讀不到這句話裏的地點。請重新載入頁面。',
  alone: (at) => `${hhmm(at)} 讀不到地點，沒有排。`,
  unclearHeight: (text) => `讀不到車高「${text}」。請寫一個${m2(RULES.lowestM)}至${m2(RULES.highestM)}米之間的數字，例如「車高2.1米」。車高未清楚，所以沒有安排。`,
  takeMaybe: (name) => `用${sp(name)}`,
  findIt: (text) => `在地點欄找「${text}」`,
  byCode: '沒有 AI 金鑰：這句話由固定規則讀取，不是 AI。',
  byModel: '這個行程由 AI 理解，停車場由程式碼選擇。',
  wideArea: (name) => `「${name}」範圍太大，沒有查。請寫一個港鐵站或商場，例如觀塘站、九龍灣站。`,
  notHeard: '這句話裏找不到地點。試試寫港鐵站、醫院或商場的名稱，例如「三點去觀塘」。',
  manyStops: (n) => `一次最多四個站，另外${n}個沒有排。`,
  oneStop: '只有一個站，所以直接看這個地點的車位。',
  stopAt: ({ n, at }) => (at === null ? `第${n}站` : hhmm(at)),
  stopNone: (m) => `直線${m}米內沒有停車場通過檢查。`,
  stopWider: (card, name) => `${RULES.widerM}米內有：${name}，${zh.spaces(card)}，直線${card.metres}米。`,
  stopAsk: (card, name) => `限高未列明：${name}，${zh.spaces(card)}，直線${card.metres}米。`,
  stopBiggest: (card, name) => `${name}：${zh.label[card.number === 0 ? 'zero' : card.reason]}`,
  stopBiggestToo: '附近最大的數字也是它。',
  stopBiggestFar: (card, name) => `附近最大的數字是${sp(name)}的${zh.spaces(card)}，也通過檢查，但較遠。`,
  stopBackup: (card, name) => `後備：${name}，${zh.spaces(card)}，直線${card.metres}米。`,
  stopNoBackup: '沒有後備。',
  seeBays: '看四格車位',
  takeBackup: '改用後備',
  passed: '時間已過',
  planNote: (at) => `車位數字是${clockText(at)}的讀數，到時可能會變。出發前再查一次。`,
  copy: '複製行程',
  copied: '已複製，可以貼給司機。',
  copyFailed: '瀏覽器不准複製，請手動選取。',
  planCopy: 'Still Counting 香港版',
  closePlan: '清除行程',

  lookTitle: (name) => `${name}：過去的讀數`,
  lookSame: (n, date, readings) => `由${date}起，${readings}次讀數都是${n}。`,
  lookBefore: (n, time) => `之前最後一個不同的數字是${n}（${time}）。`,
  lookNoBefore: '我們的讀數裏沒有另一個數字。',
  lookMoves: (low, high, count) => `過去28日，${count}次讀數由${low}至${high}。`,
  lookNone: '過去28日沒有數字。',
  lookUnknown: '我們不知道原因，數字也可能是對的。',
  lookAsk: '正在向官方檔案再讀一次。',
  lookAsked: (n, of) => `剛剛由官方檔案讀到${of}次中的${n}次。`,
  lookOpen: '官方檔案',
  lookNow: '現在',
  close: '關閉',

  settingsSay: (carM, m) => `車高${m2(carM)}米，直線${m}米內`,
  sayGo: (card, name) => `去${sp(name)}：${zh.spaces(card)}，直線${card.metres}米。`,
  sayBackup: (card, name) => `後備是${sp(name)}：${zh.spaces(card)}，直線${card.metres}米。`,
  sayNot: (card, name) => `附近最大的數字是${sp(name)}的${zh.spaces(card)}，${zh.label[card.reason]}。`,
  sayNone: (place, m) => `${place}直線${m}米內沒有停車場通過全部檢查。`,
  sayNoneWider: `${RULES.widerM}米內也沒有通過的。`,
  sayOver: (times, at) => `現在是${clockText(at)}，${times.join('、')}已過。如果是另一日，請當日再查。`,
  sayAbout: (card, name, why) => `${name}${card.number === null ? '' : `顯示${zh.spaces(card)}，`}${card.verdict === 'yes' ? '通過檢查' : '沒有通過檢查'}：${why}${card.reason === 'still' ? zh.lookUnknown : ''}`,
  moment: (at, now) => `${dateText(at, 'zh', now)} ${clockText(at)}`,
  sayRead: (at) => `數字是${clockText(at)}的讀數。`,
  sayPicked: (name) => `已改為${sp(name)}。`,
  sayFacts: (card) => `${zh.spaces(card)}，直線${card.metres}米，限高${m2(card.limit)}米。`,
  sayRefused: (name, why) => `${name}沒有通過檢查，不能選：${why}`,
  sayWhich: '名單上有幾個相近的名稱，你去哪一個？',
  sayUnknown: (text) => `名單上找不到「${text}」。你可以在頁面的「地點」欄輸入，再按政府地址搜尋。`,
  sayUnclear: (text) => `你寫的車高「${text}」讀不清楚，所以沒有安排。請寫一個${m2(RULES.lowestM)}至${m2(RULES.highestM)}米之間的數字。`,
  sayLower: (present) => `頁面用的車高是${m2(present)}米。要用較矮的車高，請你自己寫出來。`,
  sayHeight: (present) => `沒有寫車高，這次用${m2(present)}米去查。車高不同，請寫出來。`,
  sayFixed: '檢查結果不能更改。',
  sayBusy: '數字未到，請稍後再試。',
};

const en = {
  lang: 'en',
  htmlLang: 'en-HK',
  title: 'Still Counting Hong Kong: check the number before you drive there',
  question: (n) => (n === null ? 'Any free spaces nearby?' : `It says ${n} free. Should you go?`),
  name: (one) => one?.en || one?.tc || '',
  district: (one) => one?.den || one?.dtc || '',
  or: 'or more',
  stampText: (at, now) => stamp(at, now, 'en'),
  dateText: (at, now) => dateText(at, 'en', now),

  label: { still: 'Does not move', old: 'Old update time', few: 'Fewer than 5', zero: 'Shows 0', tight: 'No room above', low: 'Too low', not_compared: 'Cannot be checked', no_number: 'No number', unlisted: 'No height limit listed', passes: 'Passes' },
  why(card, { carM, now, since }) {
    switch (card.reason) {
      case 'still': return `${since ? `${since.readings} readings since ${dateText(since.since, 'en', now)} all say ${card.number}.` : `It has said ${card.number} for 24 hours.`}${card.updated ? ` Updated ${stamp(card.updated, now, 'en')}.` : ''}`;
      case 'old': return card.updated ? `Last updated ${stamp(card.updated, now, 'en')}, more than an hour ago.` : 'The official data give no usable update time.';
      case 'few': return card.number === 0 ? 'The official data show 0. By their definition that means full.' : `It shows only ${card.number}. They may be gone when you arrive.`;
      case 'tight': return `Limit ${m2(card.limit)} m, your car ${m2(carM)} m. We ask for ${Math.round(RULES.spareM * 100)} cm more.`;
      case 'low': return `Limit ${m2(card.limit)} m, lower than your car (${m2(carM)} m).`;
      case 'not_compared': return 'Too few readings in the last 24 hours to see if the number moves.';
      case 'no_number': return { '-1': 'The operator gives no number.', B: 'It says only yes or no, not how many.', C: 'The official data say closed.' }[card.shows] ?? 'No number for private cars by the hour.';
      case 'unlisted': return `${en.moving(card)} But no height limit is listed. Check the sign at the entrance.`;
      default: return `${en.moving(card)} Limit ${m2(card.limit)} m.`;
    }
  },
  moving(card) {
    if (card.group === 'cap_30' || card.group === 'cap_99') return `It has said ${card.number} for 24 hours, most likely its upper limit.`;
    if (card.group === 'own_top') return `It has said ${card.number} for 24 hours. That is its highest number so far: maybe all spaces are free, maybe it is a limit.`;
    return 'The number moves.';
  },
  capNote: (n) => `most likely ${n} or more (our reading)`,
  far: (m) => `${m} m in a straight line`,
  spaces: (card) => (card.number === null ? 'no number' : `${card.number}${card.orMore ? ' or more' : ''} free`),
  line: ({ low, high, flat, count }) => (!count ? 'No past readings' : flat ? `28 days: ${low} in all ${count} readings` : `28 days: ${low} to ${high}`),
  lineAlt: ({ low, high, flat, count }) => (!count ? 'No past readings' : flat ? `Last 28 days: ${low} in all ${count} readings` : `Last 28 days: ${low} to ${high} in ${count} readings`),

  goHere: 'Go here',
  wasHere: 'Passed then',
  yours: 'Your choice',
  backup: 'Backup',
  alsoPasses: 'Passes too',
  crossed: 'Do not go: ',
  take: 'Take this one',
  route: 'Open map',
  routeAlt: (name) => `Way to ${name} on Google Maps`,
  record: '<span class="long">Look&nbsp;</span>back',
  waiting: 'Checking',
  reading: 'Reading the numbers of the Transport Department',
  comparing: 'The numbers are here. Comparing them with the last 24 hours.',
  near: (place, m) => `Within ${m} m of ${place}`,
  noneNear: (place, m) => `The official list has no car park within ${m} m of ${place}.`,
  nonePass: (place, m) => `No car park within ${m} m of ${place} passes every check.`,
  nonePassHint: 'You can:',
  widen: (m) => `Look farther: within ${m} m`,
  widenAnd: (n) => (n ? `, ${n} ${n === 1 ? 'passes' : 'pass'}` : ', none passes either'),
  widened: (m) => `This is everything within ${m} m now.`,
  narrow: (m) => `Back to ${m} m`,
  askNearest: (card, name) => `Nearest without a listed height limit: ${name}, ${en.spaces(card)}, ${en.far(card.metres)}. Only the sign at the entrance counts.`,
  askCloser: (card, name) => `Closer, but without a listed height limit: ${name}, ${en.spaces(card)}, ${en.far(card.metres)}.`,
  noBackup: 'No second car park nearby passes.',
  showAll: (n) => `Show all ${n} car parks`,
  showLess: 'Show only four',
  at: ({ kind, at, now }) => (kind === 'saved' ? `Reading of ${dateText(at, 'en', now)}, ${clockText(at)}` : `Live reading of ${clockText(at)}`),
  savedBanner: (at) => `This is the saved reading of ${dateText(at, 'en', Date.now())}, ${clockText(at)}. It does not show the present.`,
  failedBanner: (at) => `The live numbers of the Transport Department did not answer. This is the saved reading of ${dateText(at, 'en', Date.now())}, ${clockText(at)}, as an example only. Do not drive by it.`,
  staleNote: (at) => `No newer numbers came. This is still the reading of ${clockText(at)}.`,
  missingNote: (n) => `${n} readings of the last 24 hours did not come, so some car parks cannot be checked.`,
  lateNote: (at, now) => `The newest update time in the official data is ${stamp(at, now, 'en')}. Either the data are late, or the clock of this device is wrong.`,
  fewNote: (n) => `The official file has numbers for only ${n} car parks this time, far fewer than usual. There may be car parks nearby that are not shown here.`,
  nothing: 'The data files did not load. Please load the page again.',
  reload: 'Load again',
  now: 'Now',
  savedShort: '25 Dec, 14:34',

  place: 'Place',
  placeHint: 'MTR station, hospital, estate, school, car park',
  ownHint: 'Kwun Tong at 3, Sha Tin at 5, 2 m high',
  height: 'Car height',
  walk: 'Walk',
  walkOption: (m) => `${m} m, about ${minutesOnFoot(m)} min`,
  lower: '5 cm lower',
  higher: '5 cm higher',
  kinds: { station: 'MTR station', place: 'Place', carpark: 'Car park', school: 'School', address: 'Address' },
  notFound: (text) => `“${text}” is not in the lists.`,
  lookup: (text) => `Ask the government’s address lookup for “${text}”`,
  lookupNote: 'If you press it, the text you typed goes to the address lookup of the Hong Kong government (als.gov.hk).',
  lookupBusy: 'Asking the address lookup.',
  lookupNone: 'The address lookup found nothing either. Try the nearest MTR station.',
  lookupFailed: 'The address lookup did not answer. Try the nearest MTR station.',
  results: (n) => `${n} results`,

  planTitle: 'Your stops',
  heard: (parts) => `Understood: ${parts.join('; ')}.`,
  heardCar: (m) => `car height ${m2(m)} m`,
  heardCarDefault: (m) => `no car height given, so ${m2(m)} m`,
  heardWalk: ({ m, minutes, cut }) => (cut ? `${minutes ? `${minutes} minutes on foot, but ` : ''}this page looks at most ${m} m far` : minutes ? `${minutes} ${minutes === 1 ? 'minute' : 'minutes'} on foot, about ${m} m in a straight line` : `within ${m} m`),
  heardWalkDefault: (m) => `no walking limit given, so ${m} m in a straight line`,
  heardStop: ({ at, place }) => `${at === null ? '' : `${hhmm(at)} `}${en.name(place)}`,
  heardLeft: ({ place, why }) => (why === 'from' ? `${en.name(place)} is where you start, not checked` : `not to ${en.name(place)}, not checked`),
  missing: ({ text, at, outside, maybe }) => (outside ? `“${text}” is not in Hong Kong. This page checks car parks in Hong Kong only.` : `${at === null ? '' : `${hhmm(at)}: `}“${text}” is not in the lists, so it was not checked.${maybe ? ` Did you mean ${en.name(maybe)}?` : ''}`),
  otherVehicle: (text) => `This page checks hourly spaces for private cars only. Spaces for “${text}” were not checked.`,
  notCovered: 'Fees, charging and booking are not part of these checks. Please read the signs of the car park.',
  otherDay: 'You speak of another day. The numbers are those of now, so check again on that day before you leave.',
  listNote: 'These official data do not hold every car park.',
  noLists: 'The lists of places did not load, so no place can be found in this sentence. Please load the page again.',
  alone: (at) => `${hhmm(at)}: no place found for this time, so it is not in the plan.`,
  unclearHeight: (text) => `The height “${text}” is not clear. Please write a number from ${m2(RULES.lowestM)} to ${m2(RULES.highestM)} m, such as “2.1 m high”. Nothing was planned without it.`,
  takeMaybe: (name) => `Take ${name}`,
  findIt: (text) => `Look for “${text}” in the place field`,
  byCode: 'No AI key: fixed rules read this sentence, not an AI model.',
  byModel: 'An AI model understood the request. Code chose the car parks.',
  wideArea: (name) => `“${name}” is too wide an area, so it was not checked. Name a station or a mall, such as Kwun Tong Station.`,
  notHeard: 'No place found in this sentence. Try the name of an MTR station, a hospital or a mall, such as “Kwun Tong at 3 pm”.',
  manyStops: (n) => `A plan has at most four stops. ${n} more ${n === 1 ? 'was' : 'were'} left out.`,
  oneStop: 'Only one stop, so here are the bays near it.',
  stopAt: ({ n, at }) => (at === null ? `Stop ${n}` : hhmm(at)),
  stopNone: (m) => `No car park within ${m} m passes.`,
  stopWider: (card, name) => `Within ${RULES.widerM} m: ${name}, ${en.spaces(card)}, ${en.far(card.metres)}.`,
  stopAsk: (card, name) => `No height limit listed: ${name}, ${en.spaces(card)}, ${en.far(card.metres)}.`,
  stopBiggest: (card, name) => `${name}: ${en.label[card.number === 0 ? 'zero' : card.reason].toLowerCase()}`,
  stopBiggestToo: 'It also has the biggest number nearby.',
  stopBiggestFar: (card, name) => `The biggest number nearby is at ${name}, ${en.spaces(card)}. It passes too, but it is farther away.`,
  stopBackup: (card, name) => `Backup: ${name}, ${en.spaces(card)}, ${en.far(card.metres)}.`,
  stopNoBackup: 'No backup.',
  seeBays: 'See the bays',
  takeBackup: 'Take the backup',
  passed: 'time has passed',
  planNote: (at) => `The numbers are from ${clockText(at)} and can change. Check again before you leave.`,
  copy: 'Copy the plan',
  copied: 'Copied. You can paste it for the driver.',
  copyFailed: 'The browser does not allow copying. Please select the text.',
  planCopy: 'Still Counting Hong Kong',
  closePlan: 'Clear the plan',

  lookTitle: (name) => `${name}: past readings`,
  lookSame: (n, date, readings) => `Since ${date}, ${readings} readings all say ${n}.`,
  lookBefore: (n, time) => `The last other number was ${n} (${time}).`,
  lookNoBefore: 'Our readings hold no other number.',
  lookMoves: (low, high, count) => `Last 28 days: ${low} to ${high} in ${count} readings.`,
  lookNone: 'No number in the last 28 days.',
  lookUnknown: 'We do not know why, and the number may be right.',
  lookAsk: 'Reading the official archive once more.',
  lookAsked: (n, of) => `${n} of ${of} readings came just now from the official archive.`,
  lookOpen: 'Official file',
  lookNow: 'Now',
  close: 'Close',

  settingsSay: (carM, m) => `car height ${m2(carM)} m, within ${m} m`,
  sayGo: (card, name) => `Go to ${name}: ${en.spaces(card)}, ${en.far(card.metres)}.`,
  sayBackup: (card, name) => `Backup: ${name}, ${en.spaces(card)}, ${en.far(card.metres)}.`,
  sayNot: (card, name) => `The biggest number nearby is at ${name}, ${en.spaces(card)}: ${en.label[card.reason].toLowerCase()}.`,
  sayNone: (place, m) => `No car park within ${m} m of ${place} passes every check.`,
  sayNoneWider: `None passes within ${RULES.widerM} m either.`,
  sayOver: (times, at) => `It is ${clockText(at)} now, so ${times.join(' and ')} ${times.length === 1 ? 'has' : 'have'} passed. For another day, check again on that day.`,
  sayAbout: (card, name, why) => `${name} ${card.number === null ? 'has no number' : `shows ${en.spaces(card)}`} and ${card.verdict === 'yes' ? 'passes' : 'does not pass'}: ${why}${card.reason === 'still' ? ` ${en.lookUnknown}` : ''}`,
  moment: (at, now) => `${clockText(at)} on ${dateText(at, 'en', now)}`,
  sayRead: (at) => `The numbers are from ${clockText(at)}.`,
  sayPicked: (name) => `Changed to ${name}.`,
  sayFacts: (card) => `${en.spaces(card)}, ${en.far(card.metres)}, height limit ${m2(card.limit)} m.`,
  sayRefused: (name, why) => `${name} did not pass the checks, so it cannot be chosen: ${why}`,
  sayWhich: 'The lists hold several similar names. Which one do you mean?',
  sayUnknown: (text) => `“${text}” is not in the lists. You can type it into the field "Place" on the page and press the government's address lookup.`,
  sayUnclear: (text) => `The height that you wrote, “${text}”, is not clear, so nothing was planned. Please write a number from ${m2(RULES.lowestM)} to ${m2(RULES.highestM)} m.`,
  sayLower: (present) => `The page works with a car height of ${m2(present)} m. For a lower one, please write the height yourself.`,
  sayHeight: (present) => `You gave no car height, so this check used ${m2(present)} m. If yours is different, please write it.`,
  sayFixed: 'The result of a check cannot be changed.',
  sayBusy: 'The numbers are not here yet. Please try again in a moment.',
};

export const TEXTS = Object.freeze({ zh, en });
