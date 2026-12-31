// The reader of a driver's sentence, and the search for places.
import assert from 'node:assert/strict';
import test from 'node:test';
import { heightIn, lengthsIn, minutesOf, numberOf, readSentence, timesIn, walkIn } from '../site/js/read.js';
import { makeIndex, placesIn, resolve, search, setSigns } from '../site/js/places.js';
import { carParksOf } from '../site/js/feed.js';
import { data } from './world.mjs';

const places = data('places.json');
setSigns(places.signs);
const small = makeIndex({ places: places.places, carParks: carParksOf(data('carparks.json')) });
const index = makeIndex({ places: places.places, carParks: carParksOf(data('carparks.json')), schools: data('schools.json').places });
const NOON = 12 * 60;
/** "2.00 | 300 | 15:00 觀塘站 | 17:00 沙田站" */
const read = (text, now = NOON, from = small) => {
  const { carM, walk, stops } = readSentence(text, from, now);
  return [carM?.toFixed(2) ?? '-', walk?.m ?? '-', ...stops.map(({ place, at }) => `${at === null ? '-' : `${String(Math.floor(at / 60)).padStart(2, '0')}:${String(at % 60).padStart(2, '0')}`} ${place.tc}`)].join(' | ');
};

test('Chinese numbers', () => {
  for (const [text, value] of [['兩', 2], ['十', 10], ['十五', 15], ['二十', 20], ['廿', NaN], ['兩百一十', 210], ['二一〇', 210], ['12', 12]]) assert.equal(numberOf(text), value, text);
});

test('heights as drivers write them', () => {
  for (const [text, m] of [['我架客貨車高兩米', 2], ['車高2.1米', 2.1], ['高二米一', 2.1], ['兩米二高', 2.2], ['兩點一米', 2.1], ['2米05高', 2.05], ['兩米零五高', 2.05], ['兩米半', 2.5], ['架車210厘米高', 2.1], ['车高1.9米', 1.9],
    ['My van is 2 m high', 2], ['my van is 2.35m tall', 2.35], ['height 2.1, please', 2.1], ['a van of two metres', 2], ['高 1.95', 1.95]]) assert.equal(heightIn(text), m, text);
});

test('what is no height of the car', () => {
  for (const text of ['架車長4.4米', '4.2 m long', '行三米', '唔想行多過300米', '三點去觀塘', '步行兩米', '高手', 'I am at 3 m walk']) assert.equal(heightIn(text), null, text);
});

test('of two heights the higher one', () => assert.equal(heightIn('架車高1.9米，加車頂架高2.2米'), 2.2));

test('how far somebody walks', () => {
  for (const [text, m] of [['唔想行多過五分鐘', 300], ['行10分鐘內', 600], ['最多步行3分鐘', 180], ['行唔遠', 300], ['唔行得遠', 300], ['唔想行太遠', 300], ['步行不超過500米', 500], ["I can't walk more than five minutes", 300], ["I can't walk far", 300], ['at most 200 m on foot', 200], ['行一粒鐘', null], ['二十分鐘後到', null], ['行得好遠都得', null]]) assert.equal(walkIn(text)?.m ?? null, m, text);
});

test('times as people say them', () => {
  const times = (text) => minutesOf(timesIn(text), NOON).map((at) => `${Math.floor(at / 60)}:${String(at % 60).padStart(2, '0')}`).join(' ');
  for (const [text, wanted] of [['三點', '15:00'], ['三點半', '15:30'], ['三點九', '15:45'], ['三點三個字', '15:15'], ['三點十分', '15:10'], ['下午3時', '15:00'], ['下午3時20分', '15:20'], ['朝早九點', '9:00'], ['十一點半', '23:30'], ['上午十一點半', '11:30'], ['十二點', '12:00'], ['中午十二點', '12:00'],
    ['夜晚七點', '19:00'], ['15:40', '15:40'], ['3:30 pm', '15:30'], ['3pm then 5pm', '15:00 17:00'], ['at 3, then at five', '15:00 17:00'], ['兩點一米', ''], ['時租車位', ''], ['五分鐘', '']]) {
    assert.equal(times(text), wanted, text);
  }
  assert.deepEqual(minutesOf(timesIn('九點，十一點，兩點'), 8 * 60), [540, 660, 840]);
  assert.deepEqual(minutesOf(timesIn('朝早十點，十二點，四點'), 15 * 60), [600, 720, 960]);
});

test('the sentence of the task', () => {
  assert.equal(read('我架客貨車高兩米，三點去觀塘，之後五點去沙田，唔想行多過五分鐘'), '2.00 | 300 | 15:00 觀塘站 | 17:00 沙田站');
  assert.equal(read('我架客貨車高兩米，三點去觀塘，之後五點去沙田，唔想行多過五分鐘', 22 * 60), '2.00 | 300 | 15:00 觀塘站 | 17:00 沙田站');
  assert.equal(read('我架客货车高两米，三点去观塘，之后五点去沙田，不想走超过五分钟'), '2.00 | 300 | 15:00 觀塘站 | 17:00 沙田站');
  assert.equal(read("My van is 2 m high. Kwun Tong at 3 pm, then Sha Tin at 5. I can't walk more than five minutes."), '2.00 | 300 | 15:00 觀塘站 | 17:00 沙田站');
});

test('other sentences', () => {
  for (const [text, wanted] of [
    ['觀塘三點，沙田五點半', '- | - | 15:00 觀塘站 | 17:30 沙田站'],
    ['由觀塘出發，三點去沙田，五點去大圍', '- | - | 15:00 沙田站 | 17:00 大圍站'],
    ['去威爾斯親王醫院', '- | - | - 威爾斯親王醫院'],
    ['去威院，跟住去又一城', '- | - | - 威爾斯親王醫院 | - 又一城'],
    ['下晝兩點 apm，四點 MegaBox', '- | - | 14:00 apm 停車場 | 16:00 MegaBox'],
    ['去香港仔，之後去香港大學站', '- | - | - 香港仔中心 | - 香港大學站'],
    ['喺香港揸車，九龍灣搵位', '- | - | - 九龍灣站'],
    ['車高2.1米，元朗、屯門、荃灣、葵芳、青衣', '2.10 | - | - 元朗站 | - 屯門站 | - 荃灣站 | - 葵芳站'],
    ['今日天氣好好', '- | -'], ['', '- | -'], ['Austin Road', '- | -'], ['Austin station', '- | - | - 柯士甸站'], ['Caustin', '- | -'],
  ]) assert.equal(read(text), wanted, text);
  assert.equal(readSentence('元朗、屯門、荃灣、葵芳、青衣', small, NOON).more, 1);
});

test('a school in a sentence', () => assert.match(read('四點半去黃大仙官立小學', NOON, index), /16:30 黃大仙官立小學/));

test('the search', () => {
  const first = (text) => search(text, index)[0]?.tc;
  for (const [text, wanted] of [['觀塘', '觀塘站'], ['观塘', '觀塘站'], ['觀塘站', '觀塘站'], ['港鐵觀塘站', '觀塘站'], ['kwun tong', '觀塘站'], ['Kwun Tong MTR', '觀塘站'], ['威院', '威爾斯親王醫院'], ['apm', 'apm 停車場'], ['泓富', '泓富廣場停車場'], ['hku', '香港大學站'], ['尖沙嘴', '尖沙咀站'], ['大埔', '大埔墟站'], ['荔枝角', '荔枝角站'], ['festival walk', '又一城']]) assert.equal(first(text), wanted, text);
  assert.deepEqual(search('觀塘成業街6號', index), []);
  assert.equal(resolve('沙田', index).place.tc, '沙田站');
  assert.ok(resolve('官立小學', index).choices.length > 1);
  assert.deepEqual(resolve('火星', index), { choices: [] });
});

test('every place lies in Hong Kong, and 97 stations are there', () => {
  for (const place of index) assert.ok(place.lat > 22.1 && place.lat < 22.6 && place.lon > 113.8 && place.lon < 114.5, place.tc);
  assert.equal(index.filter(({ kind }) => kind === 'station').length, 97);
});

test('lengths do not eat the times beside them', () => assert.deepEqual(lengthsIn('高兩米 三點').map(({ m }) => m), [2]));
test('nothing but places in the text is found', () => assert.deepEqual(placesIn('我想食飯', index), []));
