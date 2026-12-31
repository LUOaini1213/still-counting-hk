// A driver in a hurry: slips, old spellings, feet, streets, islands, the other side of the border, times in any order. What the fixed rules
// cannot read they have to say. The sentences are invented.
import assert from 'node:assert/strict';
import test from 'node:test';
import { heightIn, readSentence, unclearHeight, walkIn } from '../site/js/read.js';
import { makeIndex, nearName, resolve, search, setSigns } from '../site/js/places.js';
import { carParksOf } from '../site/js/feed.js';
import { besideTheChecks, plainDays, sayByRules } from '../site/js/say.js';
import { pageActions, turn } from '../site/site-actions.js';
import { data, testPage } from './world.mjs';

const places = data('places.json');
setSigns(places.signs);
const index = makeIndex({ places: places.places, carParks: carParksOf(data('carparks.json')), schools: data('schools.json').places });
const clock = (at) => (at === null ? '-' : `${String(Math.floor(at / 60)).padStart(2, '0')}:${String(at % 60).padStart(2, '0')}`);
/** "15:00 觀塘站 | 17:00 沙田站", then what is missing (!), left out (x) and alone (?) */
const stops = (text, now = 14 * 60) => {
  const read = readSentence(text, index, now);
  return [...read.stops.map(({ at, place }) => `${clock(at)} ${place.tc}`), ...read.missing.map(({ at, text: name, outside, maybe }) => `! ${clock(at)} ${name}${outside ? ' outside' : ''}${maybe ? ` = ${maybe.tc}?` : ''}`),
    ...read.left.map(({ place, why }) => `x ${why} ${place.tc}`), ...read.alone.map((at) => `? ${clock(at)}`)].join(' | ');
};
const table = (rows) => { for (const [text, wanted] of rows) assert.equal(stops(text), wanted, text); };

test('typed in one go, with old spellings and wide digits', () => table([
  ['我架客貨車高兩米三點去觀塘跟住五點去沙田唔想行多過五分鐘', '15:00 觀塘站 | 17:00 沙田站'],
  ['架van高2米1，3點去官塘，5點去沙田', '15:00 觀塘站 | 17:00 沙田站'],
  ['去尖沙嘴，跟住去銅羅灣', '- 尖沙咀站 | - 銅鑼灣站'],
  ['３點去觀塘，５點去沙田，車高２米', '15:00 觀塘站 | 17:00 沙田站'],
  ['觀塘3沙田5', '15:00 觀塘站 | 17:00 沙田站'],
  ['1500觀塘 1700沙田', '15:00 觀塘站 | 17:00 沙田站'],
  ['三點去觀塘🚚五點去沙田🅿️', '15:00 觀塘站 | 17:00 沙田站'],
  ['2.1m van 觀塘3pm 沙田5pm', '15:00 觀塘站 | 17:00 沙田站'],
  ['going to tst east 3pm', '15:00 尖東站'],
  ['QEH 3pm then QMH 5pm', '15:00 伊利沙伯醫院 | 17:00 瑪麗醫院'],
]));

test('a name that is not in the lists is said, and no other place takes its time', () => table([
  ['3點去火星基地，5點去沙田', '17:00 沙田站 | ! 15:00 火星基地'],
  ['van 2m kwun tomg 3pm shatin 5pm', '17:00 沙田站 | ! 15:00 kwun tomg = 觀塘站?'],
  ['Mongkok at 3, Causway Bay at 4, TST at 5', '15:00 旺角站 | 17:00 尖沙咀站 | ! 16:00 Causway Bay = 銅鑼灣站?'],
  ['三點去長沙湾，五點去長沙彎', '15:00 長沙灣站 | ! 17:00 長沙彎 = 長沙灣站?'],
  ['去瑪嘉烈', '! - 瑪嘉烈 = 瑪嘉烈醫院?'],
  ['Central at 3', '! 15:00 Central = 中環站?'],
  ['三點開會，五點去沙田', '17:00 沙田站 | ? 15:00'],
]));

test('a street or a building is no station', () => table([
  ['去大埔道', '! - 大埔道'], ['觀塘道418號 3點', '! 15:00 觀塘道418號'], ['Tai Po Road at 3', '! 15:00 Tai Po Road'], ['去利東街', '! - 利東街'], ['彌敦道三點', '! 15:00 彌敦道'],
  ['去太子大廈', '- 太子大廈'], ['去中環廣場', '- 中環廣場'], ['去沙田醫院', '! - 沙田醫院'], ['Austin Road', '! - Austin Road'],
  ['觀塘成業街6號，三點', '! 15:00 觀塘成業街6號 = 觀塘站?'], ['葵芳興芳路223號 4點', '! 16:00 葵芳興芳路223號 = 葵芳站?'],
  ['沙田街市', '- 沙田站'], ['去觀塘行街', '- 觀塘站'], ['沙田圍，三點', '15:00 沙田圍站'], ['去觀塘裕民坊', '- 裕民坊'], ['去將軍澳中心', '- 將軍澳中心(商場)停車場'],
]));

test('islands and the border: what lies in Hong Kong is found, the rest is named as outside', () => {
  table([['去長洲', '- 長洲'], ['去南丫島 三點', '15:00 南丫島'], ['Lamma Island at 3 pm', '15:00 南丫島'], ['去深圳灣口岸，三點', '15:00 深圳灣口岸'], ['去羅湖口岸', '- 羅湖站'],
    ['去深圳羅湖', '! - 深圳羅湖 outside'], ['去澳門', '! - 澳門 outside'], ['Shenzhen at 3 pm', '! 15:00 Shenzhen outside'], ['Macau 3pm, Sha Tin 5pm', '17:00 沙田站 | ! 15:00 Macau outside'], ['由深圳返嚟，三點去觀塘', '15:00 觀塘站']]);
});

test('where he comes from, and where he does not go', () => table([
  ['由沙田去觀塘', '- 觀塘站 | x from 沙田站'], ['沙田去觀塘，三點', '15:00 觀塘站 | x from 沙田站'], ['我喺荃灣，想去觀塘', '- 觀塘站 | x from 荃灣站'],
  ['唔去觀塘，改去沙田', '- 沙田站 | x not 觀塘站'], ['not Kwun Tong, Sha Tin', '- 沙田站 | x not 觀塘站'], ['觀塘→沙田→屯門', '- 觀塘站 | - 沙田站 | - 屯門站'],
]));

test('a district and a place in it are one stop', () => table([['觀塘 apm 3點', '15:00 apm 停車場'], ['沙田威院 3點', '15:00 威爾斯親王醫院'], ['5點去九龍灣MegaBox，之後7點去將軍澳', '17:00 MegaBox | 19:00 將軍澳站'], ['觀塘 沙田 屯門', '- 觀塘站 | - 沙田站 | - 屯門站']]));

test('times: the order of the day, the night, from and until', () => {
  table([['三四點去觀塘', '15:00 觀塘站'], ['九點去觀塘，十一點去沙田，兩點返屯門', '09:00 觀塘站 | 11:00 沙田站 | 14:00 屯門站'], ['Sha Tin at 5 and Kwun Tong at 3', '15:00 觀塘站 | 17:00 沙田站'], ['半夜12點去旺角', '00:00 旺角站'], ['凌晨一點去旺角', '01:00 旺角站'],
    ['夜晚十二點去旺角', '00:00 旺角站'], ['下午三點到五點喺觀塘', '15:00 觀塘站'], ['三點到觀塘四點走，五點到沙田', '15:00 觀塘站 | 17:00 沙田站'], ['高度2000 觀塘', '- 觀塘站'], ['車高 2 觀塘', '- 觀塘站']]);
  assert.equal(stops('九點去觀塘', 8 * 60), '09:00 觀塘站');
  assert.equal(stops('九點去觀塘', 14 * 60), '21:00 觀塘站');
});

test('everyday words are no places', () => table([
  ['三點去接人，然後五點去沙田送貨', '17:00 沙田站 | ? 15:00'], ['返公司，三點去觀塘', '15:00 觀塘站'], ['去攞貨先，三點去觀塘', '15:00 觀塘站'], ['請問三點去觀塘有冇位泊車呢', '15:00 觀塘站'], ['我想去邊度泊車好', ''], ['電話91234567，三點去觀塘', '15:00 觀塘站'],
  ['下星期一早上九點沙田', '09:00 沙田站'], ['12月28日 3點觀塘', '15:00 觀塘站'], ['去IFC mall 3點', '15:00 國際金融中心'], ['5 min walk from Kwun Tong', '- 觀塘站'],
  ['I want to park at Kwun Tong at 3 pm', '15:00 觀塘站'], ['3 box 貨去觀塘', '- 觀塘站'],
]));

test('heights: feet, inches, millimetres, no unit, and never lower than written', () => {
  for (const [text, m] of [['車高七呎', 2.14], ['車高6呎半', 1.99], ["6'10\" van", 2.09], ['My van is 7 ft high', 2.14], ['6 feet 8 tall', 2.04], ['7呎 3點觀塘', 2.14], ['height 2000mm', 2], ['高度2000', 2], ['車高205', 2.05], ['車高2', 2], ['架車高一米九五', 1.95], ['高兩米三五點去沙田', 2.3],
    ['車高二點一，去觀塘', 2.1], ['van 2 m wide and 2.4 m high', 2.4], ['架車長4.4米闊1.8米高2米', 2], ['架車長5米高2米1', 2.1], ['4.4米長2米高', 2], ['車高4.5米', 4.5], ['三架車，高2米、2.3米、1.9米', 2.3]]) {
    assert.equal(heightIn(text), m, text);
    assert.equal(unclearHeight(text), null, text);
  }
});

test('a height that nobody should guess is named', () => {
  for (const [text, words] of [['車高5米', '5米'], ['車高兩尺', '兩尺'], ['兩米幾高', '兩米幾'], ['架車高過兩米少少', '高過兩米少少'], ['car height 16, yuen long', 'height 16'], ['車高兩米，貨架再高半米', '再高半米'], ['my van is over 2 m high', 'over 2 m'], ['車高兩個米，去觀塘', '車高兩個米']]) assert.equal(unclearHeight(text), words, text);
  for (const text of ['唔想行多過300米', '三點去觀塘', '架車長5米', '唔知車高幾多', '行20分鐘以上', '搵限高兩米三以上嘅停車場']) assert.equal(unclearHeight(text), null, text);
});

test('very short walks, long ones, and minutes at the wheel', () => {
  const walk = (text) => { const read = walkIn(text); return read && [read.m, read.minutes, read.cut]; };
  assert.deepEqual(walk('行1分鐘'), [60, 1, false]);
  assert.deepEqual(walk('行半分鐘'), [50, null, false]);
  assert.deepEqual(walk('walk 0 minutes'), [50, null, false]);
  assert.deepEqual(walk('唔想行，去觀塘'), [180, null, false]);
  assert.deepEqual(walk('行兩步就得'), [180, null, false]);
  assert.deepEqual(walk('行七八分鐘都得'), [420, 7, false]);
  assert.deepEqual(walk('行二十分鐘都得'), [800, 20, true]);
  assert.deepEqual(walk('行20分鐘都得'), [800, 20, true]);
  assert.deepEqual(walk('步行一公里都得'), [800, null, true]);
  assert.deepEqual(walk('觀塘200米內有冇停車場'), [200, null, false]);
  assert.deepEqual(walk('within 250 m of Kwun Tong'), [250, null, false]);
  for (const text of ['行車三十分鐘到觀塘', '五分鐘後到觀塘', '唔行高速']) assert.equal(walk(text), null, text);
});

test('the place field: a slip is offered, never taken', () => {
  assert.equal(search('銅鑼彎', index)[0].tc, '銅鑼灣站');
  assert.equal(search('銅鑼彎', index)[0].fit, 'near');
  assert.ok(resolve('kwun tomg', index).choices.length === 1 && !resolve('kwun tomg', index).place);
  assert.equal(nearName('淺水埗', index), null, 'two places are equally near: no question');
  assert.deepEqual(search('觀塘成業街6號', index), []);
});

// ---------------------------------------------------------------- what the page answers

test('the page says what it left out, and offers the way on', async () => {
  const page = await testPage();
  const said = await sayByRules(page, '3點去火星基地，5點去沙田');
  assert.equal(said.kind, 'plan');
  assert.match(said.reply, /15:00 「火星基地」不在名單上，沒有查。/);
  assert.equal(page.view().planned.stops.length, 1);
  assert.deepEqual(page.view().planned.notes, ['15:00 「火星基地」不在名單上，沒有查。'], 'above the plan as well');
  assert.match(page.planText(), /「火星基地」不在名單上/, 'and in the copy for the driver');
  page.setPlace(page.view().planned.stops[0].place);
  assert.equal(page.view().planned.missing.length, 1, 'it stays when another place is opened');
  const slip = await sayByRules(page, 'Causway Bay at 4');
  assert.equal(slip.kind, 'none');
  assert.match(slip.reply, /“Causway Bay” is not in the lists.*Did you mean Causeway Bay Station\?/);
  assert.equal(slip.missing[0].maybe.tc, '銅鑼灣站');
  assert.match((await sayByRules(page, '三點去澳門')).reply, /「澳門」不在香港/);
  assert.match((await sayByRules(page, '由沙田去觀塘')).reply, /沙田站是出發地，沒有查/);
});

test('an unclear height stops the plan, and nothing says that no height was written', async () => {
  const page = await testPage();
  for (const text of ['車高5米，三點去觀塘', '架車兩米幾高，去觀塘', 'car height 16, Kwun Tong at 3 pm']) {
    const said = await sayByRules(page, text);
    assert.equal(said.kind, 'none', text);
    assert.match(said.reply, /讀不到車高|is not clear/, text);
    assert.doesNotMatch(said.reply, /沒有寫車高|no car height/, text);
    assert.equal(page.view().plan, null, text);
  }
  assert.match((await sayByRules(page, '車高七呎，去觀塘')).reply, /車高2\.14米/);
});

test('the model gets no plan for an unclear height, and hears which of the named places it has forgotten', async () => {
  const page = await testPage();
  const plan = async (said, args) => { turn.begin(() => [said]); return pageActions(page).find(({ name }) => name === 'plan_stops').execute(args); };
  const unclear = await plan('架車兩米幾高，三點去觀塘，五點去沙田', { stops: [{ place: '觀塘', at: '15:00' }, { place: '沙田', at: '17:00' }], car_height_m: 2 });
  assert.equal(unclear.ok, false);
  assert.match(unclear.say, /兩米幾/);
  assert.equal(page.view().plan, null);
  const short = await plan('三點去觀塘，四點去旺角，五點去沙田', { stops: [{ place: '觀塘', at: '15:00' }, { place: '沙田', at: '17:00' }] });
  assert.deepEqual(short.driver_named_but_not_in_plan, ['旺角站']);
  const whole = await plan('三點去觀塘，五點去沙田', { stops: [{ place: '觀塘', at: '15:00' }, { place: '沙田', at: '17:00' }] });
  assert.equal(whole.driver_named_but_not_in_plan, undefined);
});

test('words for the day are no places and change no time (fixed rules only)', async () => {
  const page = await testPage(); // Friday, 25 December 2026, 14:34
  const heard = async (text) => { page.closePlan(); return (await sayByRules(page, text)).reply.split('\n'); };
  for (const [text, wanted] of [
    ['明天下午三点去观塘，五点去沙田，车高两米，走路五分钟以内', '讀到：車高2.00米；步行5分鐘，即直線約300米；15:00 觀塘站；17:00 沙田站。'],
    ['聽朝九點去觀塘', '09:00 觀塘站。'], ['听日朝早九点去观塘', '09:00 觀塘站。'], ['明早十點觀塘，明晚八點沙田', '10:00 觀塘站；20:00 沙田站。'], ['後天下午兩點去旺角', '14:00 旺角站。'],
    ['下週一九點去觀塘', '09:00 觀塘站。'], ['禮拜六六點去旺角', '18:00 旺角站。'], ['週二二點去旺角', '14:00 旺角站。'], ['禮拜日十點去沙田', '10:00 沙田站。'], ['明日三點觀塘 五點沙田', '15:00 觀塘站；17:00 沙田站。'],
  ]) {
    const [first, second] = await heard(text);
    assert.ok(first.endsWith(wanted), `${text}: ${first}`);
    assert.equal(second, '你說的是另一日。車位數字是現在的，當日出發前請再查。', text);
    assert.doesNotMatch(first + second, /不在名單上/, text);
  }
  for (const text of ['今天三點去觀塘', '今朝九點去觀塘', '三點去觀塘', '星期五三點去觀塘']) assert.doesNotMatch((await heard(text)).join(), /另一日。車位|不在名單上/, text);
  assert.deepEqual(plainDays('我架客貨車高兩米，三點去觀塘'), { text: '我架客貨車高兩米,三點去觀塘', otherDay: false });
  assert.deepEqual(plainDays('Kwun Tong tomorrow at 3 pm'), { text: 'Kwun Tong tomorrow at 3 pm', otherDay: true });
});

test('what the checks do not hold is said above the plan (fixed rules only)', async () => {
  // the limit of a car park is not the height of his van, and 九龍東 is not 九龍站
  for (const [said, metres] of [['裕民坊限高2.0米，去唔去得？', 2.2], ['裕民坊限高兩米一，去唔去得', 2.2], ['clearance 2.0 m at Yue Man Square', 2.2], ['限高兩米三以上，去觀塘', 2.3], ['車高同限高都係2.1米，去觀塘', 2.1]]) {
    const van = await testPage();
    await sayByRules(van, '車高2.2米，去觀塘');
    await sayByRules(van, said);
    assert.equal(van.settings.carM, metres, said);
  }
  for (const said of ['三點去九龍東', '去東九龍', 'Kowloon East at 3 pm']) assert.match((await sayByRules(await testPage(), said)).reply, /範圍太大|too wide/, said);
  for (const [said, wanted] of [['去九龍站', '九龍站'], ['去西九龍站', '香港西九龍站'], ['朝早九點去數碼港，十一點去中環', '11:00 中環站'], ['朝早九點去觀塘，三點去沙田', '15:00 沙田站']]) assert.ok((await sayByRules(await testPage(), said)).reply.includes(wanted), said);
  const said = (text) => besideTheChecks(text, false)({ otherVehicle: (name) => name, notCovered: 'not covered', otherDay: 'other day' });
  for (const [text, wanted] of [['5.5噸貨車去觀塘', ['5.5噸貨車']], ['電單車去觀塘', ['電單車']], ['輕型貨車，三點去觀塘', ['輕型貨車']], ['去觀塘，要傷殘車位', ['傷殘']], ['My truck to Kwun Tong at 3', ['truck']],
    ['我架客貨車高兩米，三點去觀塘', []], ['去葵涌貨櫃碼頭', []], ['客貨車去觀塘，要充電', ['not covered']], ['apm 停車場幾錢一個鐘？', ['not covered']], ['Kwun Tong at 3 pm, my van is 2 m high', []]]) assert.deepEqual(said(text), wanted, text);
  const page = await testPage();
  const { kind, reply } = await sayByRules(page, '電單車三點去觀塘');
  assert.equal(kind, 'plan');
  assert.match(reply, /這裏只查私家車時租車位，沒有查「電單車」的車位。/);
  assert.deepEqual(page.view().planned.notes, ['這裏只查私家車時租車位，沒有查「電單車」的車位。']);
});
