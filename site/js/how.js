// The lower part of the page: how it checks, how often it matters, what nobody can know, where the data come from. The counts come
// from data/facts.json, which src/pack_site.py makes from results/hongkong.json. Without that file the text stands without them.
import { escapeText as safe } from './draw.js';
import { dateText, clockText, parseHk } from './time.js';

const n = (value) => Number(value).toLocaleString('en-US');
const share = (some, of) => `${((100 * some) / of).toFixed(1)}%`;
const list = (items) => items.map((item) => `<li>${item}</li>`).join('');
const link = (href, text) => `<a href="${href}" target="_blank" rel="noopener">${text}</a>`;

const TD = 'https://data.gov.hk/tc-data/dataset/hk-td-tis_5-real-time-parking-vacancy-data';
const TERMS = 'https://data.gov.hk/tc/terms-and-conditions';

const zh = {
  checks: [
    ['數字會變', '過去24小時的官方讀數（每六小時一次）不是全部相同。停在上限或自己最高值的可以通過，但會寫明。'],
    ['更新時間夠新', '一小時之內。'],
    ['空位夠多', '最少顯示5個。'],
    ['夠高', '限高比車高多最少5厘米。沒有列明限高的，不會變成綠色。'],
    ['夠近', '在你選的直線距離之內。通過的停車場之中，選最近的。'],
  ],
  often: (f) => {
    const at = parseHk(f.at);
    return [
      `${dateText(at, 'zh', 0)} ${clockText(at)}，在隨機抽出的學校位置之中，${n(f.places)}個在400米內有數字。只挑最大的數字：<strong>${n(f.biggest_fails)}個（${share(f.biggest_fails, f.places)}）通不過檢查</strong>，大多是因為限高（以2.00米高的客貨車計，要求多5厘米）。`,
      `在香港，停住不動的數字不多：${n(f.still_of)}個大於0而不在上限的數字之中，有${n(f.still)}個。`,
      `我們用${n(f.days)}日的讀數試過這條規則：被說成停住不動的數字，一日後仍然一樣的有${n(f.still_same_next_day.count)}／${n(f.still_same_next_day.of)}次；會變動的數字只有${n(f.moving_same_next_day.count)}／${n(f.moving_same_next_day.of)}次。`,
    ];
  },
  unknown: [
    '數字為何停住。它也可能是對的。',
    '停車場實際有多少空位。我們沒有到過現場，只看公開數據。',
    '「30」和「99」是多少。有一個營辦商的停車場從來不超過30，另有一些最高剛好是99，所以我們讀作「或以上」。這是推斷；官方規格把它定義為實際數字，沒有提到上限。',
    '收費、開放時間和月租安排。出發前請看停車場的告示。',
    '步行的真正路程。這裏的距離都是直線。',
    '沒有參加這套數據的停車場，和其他種類車輛的車位。這裏只看私家車時租車位；按運輸署的說法，客貨車可以使用，但個別停車場可有自己的規定。',
  ],
  sources: [
    `空位、名稱和限高：運輸署「空置車位資訊」，${link(TD, 'DATA.GOV.HK')}。瀏覽器每次直接讀取官方檔案，中間沒有我們的伺服器。`,
    '過去的讀數：DATA.GOV.HK 歷史檔案。每個日期都可以自己打開。',
    '地點：港鐵公司開放數據（站名）、地政總署地點搜尋 API（位置）、教育局學校名單。另有約一百二十個常用地點由我們挑選。',
  ],
  privacy: [
    '這一頁不要求登入，不問你的位置，沒有追蹤程式。瀏覽器只會記住語言、過去24小時的官方數字，以及你儲存的 AI 設定。',
    '政府地址搜尋只在你按下按鈕後才收到你輸入的文字。',
    '有金鑰時，你的句子和這一頁的查核結果會送到你自己選的 AI 供應商。金鑰只存在這個瀏覽器，但同一網域下的其他網頁技術上可以讀到。請用有限額的金鑰，用完清除。',
    '「開地圖」會打開 Google 地圖，並把停車場的位置交給它。',
  ],
  titles: { how: '怎樣查', green: '五項都通過，才會是綠色', often: '有多常見', unknown: '我們不知道的事', sources: '數據從哪裏來', privacy: '什麼會離開這一頁' },
  limits: [
    '沒有通過檢查的停車場，AI 不能選。',
    'AI 不能自行改低車高。你在同一句寫了行多遠，AI 就不能加長。',
    '一次最多四個站。地點要在名單上，時間逐項檢查。',
    'AI 不能把任何東西送到其他網站，也不能替你按政府地址搜尋。',
    '答案裏的數字由程式碼再查一次。找不到來源的，會標出來。',
    'AI 供應商會收到你的句子、地點名稱和停車場的查核結果。',
  ],
  foot: [
    `數據：運輸署、教育局、地政總署，經 ${link(TERMS, 'DATA.GOV.HK')} 提供，知識產權屬香港特別行政區政府及有關機構。站名：港鐵公司。`,
    '這是學生作品，與運輸署、任何營辦商或任何政府部門無關。例句中的司機和行程是虛構的。車位數字是官方的。黃叉和綠色由本頁加上。',
    `程式碼授權：Apache-2.0。智能體執行環境來自 ${link('https://github.com/cognizant-ai-labs/agentic-web', 'Open Agentic Web kit')}（Apache-2.0）。程式碼、測試和文字由 AI 編程工具輔助完成。`,
  ],
};

const en = {
  checks: [
    ['The number moves', 'The official readings of the last 24 hours (one every six hours) are not all equal. A number at its limit or its own highest value may stand, and the bay says so.'],
    ['It is fresh', 'The update time is less than an hour old.'],
    ['There are enough', 'At least 5 free spaces are shown.'],
    ['It is high enough', 'The height limit leaves at least 5 cm. Without a listed limit a bay never turns green.'],
    ['It is near', 'Within the straight-line distance that you choose. Of those that pass, the nearest one is taken.'],
  ],
  often: (f) => {
    const at = parseHk(f.at);
    return [
      `On ${dateText(at, 'en', 0)} at ${clockText(at)} ${n(f.places)} of the places drawn at random from the positions of schools had a number within 400 m. Taking only the biggest one, <strong>${n(f.biggest_fails)} (${share(f.biggest_fails, f.places)}) did not pass</strong>, most of them because of the height limit (for a van of 2.00 m with 5 cm to spare).`,
      `Few numbers in Hong Kong stand still: ${n(f.still)} of ${n(f.still_of)} numbers above 0 that are not at an upper limit.`,
      `We tried the rule on ${n(f.days)} days: of the numbers it called still, ${n(f.still_same_next_day.count)} of ${n(f.still_same_next_day.of)} were the same one day later. Of the moving ones, ${n(f.moving_same_next_day.count)} of ${n(f.moving_same_next_day.of)}.`,
    ];
  },
  unknown: [
    'Why a number stands still. It may even be right.',
    'How many spaces are really free. We have not been there and see only the public data.',
    'What “30” and “99” mean. The car parks of one operator never show more than 30, and some others never more than 99, so we read these numbers as “or more”. That is our reading. The official specification calls it the actual number and names no limit.',
    'Fees, opening hours and spaces for monthly users. Please read the signs of the car park.',
    'The real way on foot. All distances here are straight lines.',
    'Car parks that do not take part in these data, and spaces for other vehicles. We look at hourly spaces for private cars only. By the Transport Department a van may use them, but a car park can have its own rule.',
  ],
  sources: [
    `Free spaces, names and height limits: Transport Department, “Parking vacancy data”, ${link(TD.replace('tc-data', 'en-data'), 'DATA.GOV.HK')}. Your browser reads the official files itself. No server of ours stands in between.`,
    'Past readings: the historical archive of DATA.GOV.HK. You can open every date yourself.',
    'Places: open data of MTR (names of the stations), the Location Search API of the Lands Department (positions), the list of schools of the Education Bureau. About 120 more places were chosen by us.',
  ],
  privacy: [
    'This page has no sign-in, does not ask where you are, and has no trackers. The browser keeps only the language, the official numbers of the last 24 hours and the AI settings that you save.',
    'The government’s address lookup gets what you typed only after you press its button.',
    'With a key, your sentence and the results of this page go to the AI provider that you choose. The key stays in this browser, but other pages under the same domain could read it. Use a key with a spending limit, and remove it afterwards.',
    '“Open map” opens Google Maps and gives it the position of the car park.',
  ],
  titles: { how: 'How it checks', green: 'A bay turns green only when all five pass', often: 'How often it matters', unknown: 'What we do not know', sources: 'Where the data come from', privacy: 'What leaves this page' },
  limits: [
    'The AI cannot choose a car park that did not pass.',
    'It cannot make your van lower by itself. If your sentence says how far you walk, it cannot make that longer.',
    'A plan has at most four stops. Places must be in the lists, and each time is checked.',
    'It cannot send anything to another website, and it cannot press the address lookup for you.',
    'Code looks up every number of its answer again and marks what it cannot trace.',
    'Your AI provider gets your sentence, the names of the places and the results of the checks.',
  ],
  foot: [
    `Data: Transport Department, Education Bureau and Lands Department, provided through ${link(TERMS.replace('/tc/', '/en/'), 'DATA.GOV.HK')}. The intellectual property belongs to the Government of the Hong Kong Special Administrative Region and the organisations concerned. Names of the stations: MTR Corporation.`,
    'This is student work. It is not linked to the Transport Department, to any operator or to any government department. The drivers and trips in the example sentences are invented. The parking numbers are official. The yellow crosses and the green come from this page.',
    `Licence of the code: Apache-2.0. The agent runtime comes from the ${link('https://github.com/cognizant-ai-labs/agentic-web', 'Open Agentic Web kit')} (Apache-2.0). AI coding tools helped with the code, the tests and the texts.`,
  ],
};

const ALL = { zh, en };

/** @param {object|null} facts data/facts.json */
export function howHtml(lang, facts) {
  const t = ALL[lang];
  return `<h2 id="how-title" class="big">${t.titles.how}</h2>
    <p class="lead">${t.titles.green}${lang === 'zh' ? '。' : '.'}</p>
    <ol class="checks">${t.checks.map(([title, text]) => `<li><strong>${safe(title)}</strong> ${safe(text)}</li>`).join('')}</ol>
    <div class="two">
      ${facts ? `<div class="wide"><h3>${t.titles.often}</h3>${t.often(facts).map((text) => `<p>${text}</p>`).join('')}</div>` : ''}
      <div><h3>${t.titles.unknown}</h3><ul>${list(t.unknown.map(safe))}</ul></div>
      <div><h3>${t.titles.sources}</h3><ul>${list(t.sources)}</ul><h3>${t.titles.privacy}</h3><ul>${list(t.privacy.map(safe))}</ul></div>
    </div>`;
}

export const footHtml = (lang) => ALL[lang].foot.map((text) => `<p>${text}</p>`).join('');
export const limitsHtml = (lang) => list(ALL[lang].limits.map(safe));
