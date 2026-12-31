// Mounts the assistant and holds the checks around it. The runtime (runtime/, unchanged, from the Open Agentic Web kit) runs in the
// visitor's browser with the visitor's own key. The page works without it.
//
// Without a key: a sentence is read by fixed rules (js/say.js), and the chat says so.
// With a key: the model understands the sentence and calls the actions of site-actions.js. Code decides, and after each answer this
// file looks up every number again (gate.js), marks what it cannot trace, and names the car parks that did not pass or were not checked.
import { claimsIn, countPieces, countsSpaces, findUntraced, refusedIn, signDecidesIn, uncheckedIn } from './gate.js';
import { page } from './js/page.js';
import { languageOf, sayByRules } from './js/say.js';
import { speakChinese, speakEnglish } from './runtime-words.js';
import { turn } from './site-actions.js';

const HERE = new URL('./', import.meta.url);

export const WORDS = Object.freeze({
  zh: {
    hello: '寫一句就可以，例如「三點去觀塘，五點去沙田，車高兩米」。我會查附近的停車場，告訴你去哪裏和原因。',
    helloNoKey: '寫一句試試。未有 AI 金鑰時，由固定規則讀取地點、時間、車高和步行時間，不是 AI。',
    ready: 'AI 智能體已就緒。模型負責理解，程式碼負責決定。',
    noKey: '未有 AI 金鑰，句子由固定規則讀取。想用 AI：在下面「AI 模型設定」按「用 OpenRouter 連接」（有免費模型），或貼上自己的金鑰。',
    failed: '智能體未能載入。黃色例句和上面的車位仍然可用。',
    byRules: '（沒有用 AI，由固定規則讀取）',
    marked: '有標記的部分：不在本頁的結果裏，或屬於另一個停車場。請以車位圖為準。',
    traced: '數字已由程式碼核對，全部來自本頁的結果。',
    tracedYours: '數字已由程式碼核對。點線下的數字來自你的句子。',
    refused: (names) => `未通過本頁檢查：${names.join('、')}。不要去。`,
    sign: (names) => `官方數據沒有列明限高：${names.join('、')}。先看入口標示，夠高才入。`,
    cause: '本頁不知道數字為何停住，它也可能是對的。',
    promise: '沒有人能保證到時有空位。',
    counted: '幾多個位只是官方數據顯示的數字，我們沒有到場核實。',
    unchecked: (names) => `這次沒有查過：${names.join('、')}。請先在頁面查一查。`,
    unknown: '本頁的檢查沒有給出這個數字。',
    elsewhere: '這個數字屬於另一個停車場。',
    yours: '這個數字來自你的句子。',
    empty: 'AI 模型沒有給出答案。',
    wordsOnly: '我只能用文字回答。請再問一次。',
    offer: 'AI 模型沒有完成。這句話也可以由固定規則讀取。',
    offerButton: '不用 AI，直接安排',
    answers: '智能體回答：',
  },
  en: {
    hello: 'One sentence is enough, such as “Kwun Tong at 3 pm, Sha Tin at 5, my van is 2 m high”. I check the car parks nearby and say where to go and why.',
    helloNoKey: 'Try a sentence. Without an AI key, fixed rules read the places, times, height and walk. That is not AI.',
    ready: 'The AI agent is ready. The model understands, code decides.',
    noKey: 'No AI key yet, so fixed rules read your sentence. For AI: open “AI model settings” below and choose “Connect with OpenRouter” (it has free models), or paste your own key.',
    failed: 'The assistant did not load. The yellow sentences and the bays above still work.',
    byRules: '(Without AI: read by fixed rules)',
    marked: 'Marked parts are not in the results of this page, or belong to another car park. Go by the bays.',
    traced: 'Code has checked the numbers: all of them are in the results of this page.',
    tracedYours: 'Code has checked the numbers. A dotted line means: this number is from your sentence.',
    refused: (names) => `Did not pass the checks of this page: ${names.join(', ')}. Do not go there.`,
    sign: (names) => `The official data list no height limit for ${names.join(', ')}. Read the sign at the entrance before you drive in.`,
    cause: 'This page does not know why a number stands still. It may be right.',
    promise: 'Nobody can promise that a space will be free.',
    counted: 'The number of spaces is what the official data show. We have not checked it on site.',
    unchecked: (names) => `Not checked for this answer: ${names.join(', ')}. Look at the page first.`,
    unknown: 'The checks on this page did not return this number.',
    elsewhere: 'This number belongs to another car park.',
    yours: 'This number is from your sentence.',
    empty: 'The AI model gave no answer.',
    wordsOnly: 'I can answer in words only. Please ask again.',
    offer: 'The AI model did not finish. Fixed rules can read this sentence, too.',
    offerButton: 'Plan without AI',
    answers: 'The assistant answers: ',
  },
});
const words = () => WORDS[page.lang];

let engine = null;
/** The answers that wait for their number check, oldest first. */
const unchecked = [];

const tell = (text) => {
  const status = document.querySelector('#assistant-status');
  if (status) status.textContent = text;
};

/** The same test as the runtime's badge "API key required". */
const needsKey = () => !engine.mockLLM && !engine.publisherFundedLLM && (!engine.byokKey || engine.byokKey === 'demo');

// ---------------------------------------------------------------- the number check after an answer

/** The texts of an answer, one group for each paragraph, list item or table row. A number can run through several pieces of text. */
function textGroups(bubble) {
  const groups = new Map();
  const walker = document.createTreeWalker(bubble, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const node = walker.currentNode;
    const block = node.parentElement.closest('tr, li, p, h1, h2, h3, h4, pre') ?? bubble;
    if (!groups.has(block)) groups.set(block, []);
    groups.get(block).push(node);
  }
  return [...groups.values()];
}

function markPiece(nodes, from, to, why, hint) {
  let at = 0;
  const places = nodes.map((node) => { const place = { node, at }; at += node.data.length; return place; });
  for (const { node, at: start } of places) {
    const low = Math.max(from - start, 0);
    const high = Math.min(to - start, node.data.length);
    if (low >= high) continue;
    const mark = document.createElement('mark');
    mark.className = why === 'yours' ? 'from-you' : 'untraced';
    mark.title = hint;
    const rest = node.splitText(low);
    rest.splitText(high - low);
    rest.replaceWith(mark);
    mark.append(rest);
  }
}

function addLine(bubble, className, text) {
  const line = document.createElement('p');
  line.className = className;
  line.textContent = text;
  bubble.append(line);
}

/**
 * Mark the numbers of an answer that cannot be traced, and say below it what was found. The lines speak for the numbers only, not
 * for the advice. What code can say about the advice is one thing: which car parks in the answer did not pass, and where the sign at the entrance decides.
 *
 * The lines have the language of the driver's sentence, like the answer itself.
 *
 * @param {HTMLElement} bubble
 * @param {{results: object[], spoken: string[]}} check
 */
export function markAnswer(bubble, { results, spoken }) {
  const said = spoken.join(' ').trim();
  const mine = said ? WORDS[languageOf(said)] : words();
  const found = { numbers: 0, marked: 0, yours: 0 };
  const known = JSON.stringify(results);
  for (const link of bubble.querySelectorAll('a')) if (!known.includes(link.getAttribute('href'))) link.replaceWith(...link.childNodes);
  bubble.normalize();
  const texts = [];
  for (const nodes of textGroups(bubble)) {
    const text = nodes.map((node) => node.data).join('');
    texts.push(text);
    found.numbers += countPieces(text);
    for (const { text: piece, index, why } of findUntraced(text, results, spoken).sort((a, b) => b.index - a.index)) {
      markPiece(nodes, index, index + piece.length, why, mine[why]);
      found[why === 'yours' ? 'yours' : 'marked'] += 1;
    }
  }
  const whole = texts.join('\n');
  const refused = refusedIn(whole, results);
  if (refused.length) addLine(bubble, 'answer-verdict', mine.refused(refused));
  const sign = signDecidesIn(whole, results);
  if (sign.length) addLine(bubble, 'answer-verdict', mine.sign(sign));
  const strange = uncheckedIn(whole, [...results, ...spoken], Object.values(page.world?.carParks ?? {}).flatMap(({ tc, en }) => [tc, en]), page.index.filter(({ kind }) => kind === 'station').flatMap(({ short }) => [short.tc, short.en]));
  if (strange.length) addLine(bubble, 'answer-verdict', mine.unchecked(strange));
  const { cause, promise } = claimsIn(whole);
  if (cause) addLine(bubble, 'answer-verdict', mine.cause);
  if (promise) addLine(bubble, 'answer-verdict', mine.promise);
  else if (!found.marked && countsSpaces(whole)) addLine(bubble, 'answer-verdict', mine.counted); // a marked number says it already
  if (found.marked) addLine(bubble, 'answer-check answer-check-open', mine.marked);
  else if (found.yours) addLine(bubble, 'answer-check', mine.tracedYours);
  else if (found.numbers) addLine(bubble, 'answer-check', mine.traced);
  return found;
}

/** Watch the chat and check each finished answer. */
function watchAnswers(messages) {
  new MutationObserver((changes) => {
    for (const node of changes.flatMap(({ addedNodes }) => [...addedNodes])) {
      if (!(node instanceof HTMLElement) || !node.classList.contains('ns-rich') || !unchecked.length) continue;
      markAnswer(node, unchecked.shift());
      const live = document.querySelector('#live');
      if (live) live.textContent = words().answers + node.innerText;
      requestAnimationFrame(() => requestAnimationFrame(() => {
        // A long answer is shown from its first line.
        if (node.offsetHeight > messages.clientHeight) messages.scrollTop += node.getBoundingClientRect().top - messages.getBoundingClientRect().top - 12;
      }));
    }
  }).observe(messages, { childList: true });
}

// ---------------------------------------------------------------- the turns of the model

/**
 * Keep an answer to its words. A model may write tables, forms and buttons as data, and the runtime would draw them. The number check
 * would not see them, and a form could ask for anything. So only text is shown.
 */
function wordsOnly(result) {
  const isEmpty = !result.presentation && !result.text?.trim();
  if (result.presentation || isEmpty) {
    result.presentation = null;
    result.text = isEmpty ? words().empty : result.text || words().wordsOnly;
    const last = engine.history?.at(-1);
    if (last?.role === 'assistant') last.content = result.text;
  }
  return isEmpty;
}

/** Put a sentence and a button at the end of the chat: the model has stopped, and the fixed rules can read the same sentence. */
function offerRules(text) {
  const box = document.createElement('div');
  box.className = 'ns-msg bot offer';
  const line = document.createElement('p');
  line.textContent = words().offer;
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = words().offerButton;
  button.addEventListener('click', () => { box.remove(); readByRules(text, { quiet: true }); }, { once: true });
  box.append(line, button);
  setTimeout(() => { // behind the runtime's own message
    const messages = document.querySelector('#ns-msgs');
    messages.append(box);
    messages.scrollTop = messages.scrollHeight;
  }, 60);
}

function recordTurns() {
  const run = engine.runTurn.bind(engine);
  engine.runTurn = async (text, options) => {
    turn.begin(() => [text, ...(options?._turnControl?.accepted ?? []).map((input) => input.text)]);
    unchecked.length = 0;
    document.querySelectorAll('#ns-msgs .offer').forEach((old) => old.remove());
    let result;
    try {
      result = await run(text, options);
    } catch (problem) {
      if (!turn.results.some(({ ok }) => ok)) offerRules(text);
      throw problem;
    }
    if (wordsOnly(result) && !turn.results.some(({ ok }) => ok)) offerRules(text);
    unchecked.push({ results: [...turn.results], spoken: turn.spoken() });
    return result;
  };
}

// ---------------------------------------------------------------- without a key

/** Write a message into the chat that no model has written. */
function write(who, text) {
  const messages = document.querySelector('#ns-msgs');
  if (!messages) return;
  const bubble = document.createElement('div');
  bubble.className = `ns-msg ${who}`;
  bubble.textContent = text;
  messages.append(bubble);
  messages.scrollTop = messages.scrollHeight;
}

/** Read a sentence with fixed rules, and write the steps into the runtime's own log, which "Developer" shows. */
async function readByRules(text, { quiet = false } = {}) {
  if (!quiet) write('user', text);
  const log = (kind, fields) => engine?.trace.start(kind, { origin: location.host, ...fields });
  const run = log('run', { input: 'A sentence without AI' });
  const step = log('tool_call', { tool: 'read_sentence, plan_stops', toolKind: 'rules in code, no AI', args: { text } });
  const result = await sayByRules(page, text);
  if (step) engine.trace.end(step, { result: { ok: result.ok, kind: result.kind } });
  if (run) engine.trace.end(run);
  write('bot', `${result.reply}\n${WORDS[result.lang].byRules}`);
  document.dispatchEvent(new CustomEvent('said', { detail: result }));
  return result;
}

/** Without a key the field of the chat works, too: the fixed rules get the sentence before the runtime asks for a key. */
function takeSentences(app) {
  const take = (event) => {
    if (!needsKey()) return;
    const field = app.querySelector('#ns-input');
    const text = field.value.trim();
    event.preventDefault();
    event.stopImmediatePropagation();
    if (!text) return;
    field.value = '';
    readByRules(text);
  };
  app.addEventListener('click', (event) => { if (event.target.closest('#ns-send')) take(event); }, true);
  app.addEventListener('keydown', (event) => { if (event.target.id === 'ns-input' && event.key === 'Enter' && !event.isComposing && event.keyCode !== 229) take(event); }, true);
}

// ---------------------------------------------------------------- start

/** A sign-in leaves this page, and a saved key loads it again. Then go back to the chat, so that the visitor sees whether it worked. */
function backToChat(app) {
  const KEY = 'still-counting-hk-back-to-chat';
  app.addEventListener('click', (event) => {
    if (!event.target.closest('#ns-apply, [id^="ns-connect-"]')) return;
    try { sessionStorage.setItem(KEY, 'yes'); } catch { /* the browser keeps nothing */ }
  }, true);
  try {
    if (sessionStorage.getItem(KEY) !== 'yes') return;
    sessionStorage.removeItem(KEY);
    document.querySelector('#assistant').scrollIntoView();
  } catch { /* the same */ }
}

function greet() {
  if (!engine) return;
  const first = document.querySelector('#ns-msgs .ns-msg.bot');
  const noKey = needsKey();
  if (first && !document.querySelector('#ns-msgs .ns-msg.user')) first.textContent = noKey ? words().helloNoKey : words().hello;
  tell(noKey ? words().noKey : words().ready);
}

/** Wait until the first bays are painted, so that the runtime's files do not slow them down. */
const firstScreen = () => new Promise((done) => {
  if (page.view().choice && !page.view().checking) { done(); return; }
  const stop = page.subscribe(() => { if (page.view().choice && !page.view().checking) { stop(); done(); } });
  setTimeout(done, 2500);
});

export async function start() {
  await firstScreen();
  try {
    const { boot } = await import('./runtime/index.js');
    ({ engine } = await boot('#agent-app', { originUrl: HERE.href, sandboxWorkerUrl: new URL('runtime/sandbox-worker.js', HERE).href }));
    // This page asks no other website, so every request of that kind ends here. The published network lists none.
    engine.onConsent = async () => 'decline';
    recordTurns();
    const app = document.querySelector('#agent-app');
    watchAnswers(document.querySelector('#ns-msgs'));
    app.querySelector('.ns-settings')?.removeAttribute('open');
    app.classList.toggle('no-key', needsKey());
    takeSentences(app);
    if (page.lang === 'zh') speakChinese(app);
    greet();
    page.subscribe((what) => { if (what === 'lang') { if (page.lang === 'zh') speakChinese(app); else speakEnglish(); greet(); } });
    backToChat(app);
  } catch (problem) {
    console.warn('The assistant did not start.', problem);
    document.documentElement.classList.add('no-assistant'); // the field beside the examples takes the sentences then
    tell(words().failed);
  }
  return engine;
}

// Node tests import this file too. Only a browser has a window.
if (typeof window !== 'undefined') {
  document.addEventListener('say-sentence', (event) => {
    if (!engine) return; // js/main.js reads it by the same rules
    event.preventDefault();
    const { text, rules } = event.detail;
    if (rules || needsKey()) {
      readByRules(text);
      return;
    }
    document.querySelector('#ns-input').value = text;
    document.querySelector('#ns-send').click();
    document.querySelector('#trip').scrollIntoView({ block: 'start' });
  });
  start();
}
