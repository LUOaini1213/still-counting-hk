// The words of the page: both languages, no word that claims more than we know, nobody blamed, nothing personal, colours that can be read.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { FIRST_PLACE } from '../site/js/page.js';
import { footHtml, howHtml, limitsHtml } from '../site/js/how.js';
import { lineFacts, linePath } from '../site/js/draw.js';
import { TEXTS } from '../site/js/texts.js';
import { DAY } from '../site/js/time.js';
import { WORDS } from '../site/site.js';
import { data } from './world.mjs';

const SITE = fileURLToPath(new URL('../site/', import.meta.url));
const files = (folder) => readdirSync(folder).flatMap((name) => {
  const file = path.join(folder, name);
  return statSync(file).isDirectory() ? (['runtime', 'data'].includes(name) ? [] : files(file)) : /\.(?:js|html|css|hocon|json)$/.test(name) ? [file] : [];
});
const ours = files(SITE).map((file) => [path.relative(SITE, file), readFileSync(file, 'utf8')]);

test('both languages have the same texts', () => {
  assert.deepEqual(Object.keys(TEXTS.zh), Object.keys(TEXTS.en));
  assert.deepEqual(Object.keys(WORDS.zh), Object.keys(WORDS.en));
  for (const key of Object.keys(TEXTS.zh)) assert.equal(typeof TEXTS.zh[key], typeof TEXTS.en[key], key);
  const html = ours.find(([name]) => name === 'index.html')[1];
  assert.equal((html.match(/data-zh="/g) ?? []).length, (html.match(/data-en="/g) ?? []).length);
});

test('no word says that a number or an operator is at fault', () => {
  for (const [name, text] of ours) {
    assert.doesNotMatch(text, /壞|故障|錯誤數據|失效|死咗|造假/, name);
    // "broken off" and the like do not occur either, so the plain words are enough. Words in code (new Error) are no texts.
    assert.doesNotMatch(text.replace(/\/\/.*|\bError\b|error\b[^\n]*/g, ''), /\b(?:faulty|stuck|broken|frozen|wrong data)\b/i, name);
  }
});

test('the caps are called a reading of ours, and no operator is named with them', () => {
  for (const lang of ['zh', 'en']) {
    const text = howHtml(lang, data('facts.json'));
    assert.match(text, lang === 'zh' ? /我們讀作「或以上」。這是推斷；官方規格/ : /we read these numbers as “or more”\. That is our reading/);
    assert.doesNotMatch(text, /tdc14|Link|領展|Wilson|威信/i);
  }
  assert.match(TEXTS.zh.capNote(30), /很可能.*推斷/);
  assert.match(TEXTS.en.capNote(30), /most likely.*our reading/);
});

test('the counts on the page come from the results', () => {
  const results = JSON.parse(readFileSync(new URL('../results/hongkong.json', import.meta.url), 'utf8'));
  const facts = data('facts.json');
  assert.equal(facts.still, results.now.groups.still);
  assert.equal(facts.biggest_fails, results.driver.now.pick_still_or_too_low_or_tight_or_old.count);
  const text = howHtml('zh', facts);
  for (const number of [facts.places, facts.biggest_fails, facts.still, facts.still_of, facts.days]) assert.ok(text.includes(String(number)), String(number));
  assert.ok(howHtml('en', null).length > 1000, 'the text stands without the counts');
});

test('the numbers of the read me are those of the files', () => {
  const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8');
  const [places, schools, parks] = [data('places.json').places.length, data('schools.json').places.length, Object.keys(data('carparks.json').cp).length];
  assert.ok(readme.includes(`${places} places, ${parks} car parks and ${schools.toLocaleString('en-US')} schools`), `${places} ${parks} ${schools}`);
  assert.match(readme, /12,000 lists/);
});

test('nothing personal, no local path, no secret', () => {
  for (const [name, text] of ours) {
    assert.doesNotMatch(text, /\b[A-Z]:[\\/]|\/Users\/|[\w.]+@[\w-]+\.\w+(?!\/)|\bsk-[a-z]+-/, name);
  }
});

test('what is invented is called invented, and nobody official stands behind the page', () => {
  assert.match(footHtml('zh'), /無關。例句中的司機和行程是虛構的。車位數字是官方的/);
  assert.match(footHtml('en'), /not linked to the Transport Department.*invented/s);
  assert.match(limitsHtml('zh'), /AI 不能選/);
});

test('the first place is the row of the list', () => {
  const [, tc, , , dtc, lat, lon] = data('places.json').places.find(([kind, name]) => kind === 'station' && name === '觀塘');
  assert.deepEqual([FIRST_PLACE.tc, FIRST_PLACE.dtc, FIRST_PLACE.lat, FIRST_PLACE.lon], [`${tc}站`, dtc, lat, lon]);
});

test('Hong Kong wording in Traditional Chinese', () => {
  const zh = JSON.stringify([Object.values(TEXTS.zh).map(String), Object.values(WORDS.zh).map(String), howHtml('zh', data('facts.json')), footHtml('zh')]);
  assert.doesNotMatch(zh, /里面|裡|这|数|车|检|为|软件|信息|實時性|停車位置|公尺|公分/);
});

test('the line of 28 days: a flat one is flat, a gap is a gap', () => {
  const now = 100 * DAY;
  const line = Array.from({ length: 28 }, (_, i) => ({ at: now - (27 - i) * DAY, value: i > 9 && i < 16 ? null : 31 }));
  assert.deepEqual(lineFacts(line, now), { count: 22, low: 31, high: 31, flat: true });
  const d = linePath(line, now);
  assert.equal((d.match(/M/g) ?? []).length, 2);
  assert.equal(new Set(d.match(/ (\d+)(?=[ML]|$)/g)).size, 1);
});

/** WCAG contrast of two colours. */
function contrast(a, b) {
  const light = (hex) => {
    const [r, g, blue] = [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * blue;
  };
  const [high, low] = [light(a), light(b)].sort((x, y) => y - x);
  return (high + 0.05) / (low + 0.05);
}

test('every pair of text and ground has a contrast of 4.5 or more, in a light and in a dark room', () => {
  const css = ours.find(([name]) => name === 'styles.css')[1];
  const read = (text) => Object.fromEntries([...text.matchAll(/--([\w-]+): (#[0-9a-f]{6})/g)].map(([, name, value]) => [name, value]));
  const day = read(css.slice(css.indexOf(':root'), css.indexOf('}', css.indexOf(':root'))));
  const night = { ...day, ...read(css.slice(css.indexOf('prefers-color-scheme: dark'), css.indexOf('*, *::before'))) };
  for (const [name, c] of [['light', day], ['dark', night]]) {
    for (const [text, ground] of [['paint', 'asphalt'], ['paint', 'asphalt-deep'], ['paint-soft', 'asphalt'], ['paint-soft', 'asphalt-deep'], ['yellow', 'asphalt'], ['yellow', 'asphalt-deep'], ['go-text', 'asphalt'], ['paint', 'go'], ['ink', 'concrete'], ['ink-soft', 'concrete']]) {
      assert.ok(contrast(c[text], c[ground]) >= 4.5, `${name}: ${text} on ${ground} ${contrast(c[text], c[ground]).toFixed(2)}`);
    }
    assert.ok(contrast('#1d1f22', c.yellow) >= 7, name);
  }
});

test('no text is smaller than 14 px', () => {
  for (const [name, text] of ours.filter(([file]) => file.endsWith('.css'))) for (const [, size] of text.matchAll(/font(?:-size)?:[^;]*?(\d+(?:\.\d+)?)px/g)) assert.ok(Number(size) >= 14, `${name}: ${size}`);
});
