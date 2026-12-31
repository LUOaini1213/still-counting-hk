// Draws the page and connects its buttons to the page object of js/page.js. Names from the official files are escaped before they
// become HTML. The assistant does not touch this file: it calls the same page object, and the page is drawn again.
import { crossSvg, escapeText as safe, floorSvg, lineFacts, lineSvg, wearPaint } from './draw.js';
import { page } from './page.js';
import { languageOf, SAMPLES, sayByRules } from './say.js';
import { howHtml, footHtml, limitsHtml } from './how.js';
import { RULES } from './rules.js';
import { TEXTS } from './texts.js';
import { DAY } from './time.js';

const $ = (selector) => document.querySelector(selector);
const WALKS = [180, 300, 400, 600, 800];
const LANG_KEY = 'still-counting-hk-lang';

/** What this file remembers about the drawing itself. */
const drawn = { bays: '', plan: '', heard: '', said: '', text: '', missing: [], all: false, first: true, facts: null, byHand: -Infinity };
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const goTo = (part, block = 'start') => part.scrollIntoView({ behavior: calm() ? 'auto' : 'smooth', block });
/** A sentence as HTML: a number and its unit stay on one line. */
const line = (text) => safe(text).replace(/(\d) (m|min|cm|free)\b/g, '$1\u00a0$2').replace(/(\d)(?=[米個次日月分])/g, '$1\u2060').replace(/直線(?=\d)/g, '直\u2060線\u2060');
/** Two sentences beside each other: English needs a space between them. */
const both = (a, b) => `${a}${page.lang === 'zh' ? '' : ' '}${b}`;
const mapLink = ({ lat, lon }) => `https://www.google.com/maps/dir/?api=1&amp;destination=${lat},${lon}`;
const read = (key) => { try { return localStorage.getItem(key); } catch { return null; } };
const keep = (key, value) => { try { localStorage.setItem(key, value); } catch { /* the browser keeps nothing */ } };

// ------------------------------------------------------------------ language

function drawLang() {
  const t = page.texts;
  const { lang } = t;
  document.documentElement.lang = t.htmlLang;
  document.title = t.title;
  for (const part of document.querySelectorAll('[data-zh]')) part.textContent = part.dataset[lang];
  for (const part of document.querySelectorAll('[data-zh-label]')) part.setAttribute('aria-label', part.dataset[`${lang}Label`]);
  const button = $('#lang');
  button.textContent = lang === 'zh' ? 'English' : '繁體中文';
  button.lang = lang === 'zh' ? 'en' : 'zh-Hant-HK';
  $('#place').placeholder = t.placeHint;
  $('#own-words').placeholder = t.ownHint;
  $('#lower').setAttribute('aria-label', t.lower);
  $('#higher').setAttribute('aria-label', t.higher);
  $('#mode-live').textContent = t.now;
  $('#mode-saved').textContent = t.savedShort;
  document.querySelectorAll('.say button').forEach((one) => { one.textContent = lang === 'zh' ? `「${SAMPLES.zh[0]}」` : `“${SAMPLES.en[0]}”`; });
  $('#samples').innerHTML = SAMPLES[lang].map((text, i) => `<button type="button" data-say="${i}"${/[\u4e00-\u9fff]/.test(text) === (lang === 'zh') ? '' : ` lang="${lang === 'zh' ? 'en' : 'zh-Hant-HK'}"`}>${safe(text)}</button>`).join('');
  $('#how-text').innerHTML = howHtml(lang, drawn.facts);
  $('#foot').innerHTML = footHtml(lang);
  $('#limits-of-ai').innerHTML = limitsHtml(lang);
  Object.assign(drawn, { bays: '', plan: '', heard: '' });
  draw();
}

// ------------------------------------------------------------------ the head

function drawHead(view) {
  const t = page.texts;
  const { choice, world } = view;
  // The question is about the biggest number among the bays that stands still, if there is one: this page was made for it. Else it is about
  // the biggest number that does not pass, which a driver would go for, and should not. When all pass, it is about the biggest one. The
  // question of the first picture stays until there are numbers.
  const biggest = (cards) => cards.reduce((best, card) => (card.number > (best?.number ?? 0) ? card : best), null);
  const still = choice && biggest(view.shown.filter(({ reason, number }) => reason === 'still' && number >= RULES.enough));
  const failed = choice && biggest(choice.cards.filter(({ verdict, number }) => verdict === 'no' && number > 0));
  const about = still ?? (failed && failed.number >= (choice.go?.number ?? 0) / 2 ? failed : choice?.biggest);
  $('#question').textContent = t.question(!choice ? 31 : about ? about.number : null);
  $('#mode-live').setAttribute('aria-pressed', String(view.mode === 'live'));
  $('#mode-saved').setAttribute('aria-pressed', String(view.mode === 'saved'));
  const moment = !world ? (view.status === 'failed' ? '' : t.reading) : view.checking ? t.comparing : [t.at({ kind: world.kind, at: world.at, now: Date.now() }), view.stale && t.staleNote(world.at)].filter(Boolean).join(t.lang === 'zh' ? '。' : '. ');
  if ($('#moment').textContent !== moment) $('#moment').textContent = moment;
  const banner = $('#banner');
  const text = view.status === 'failed' ? t.nothing : view.forced ? t.failedBanner(world.at) : world?.kind === 'saved' ? t.savedBanner(world.at) : '';
  banner.hidden = !text;
  banner.innerHTML = text ? `${safe(text)}${view.status === 'failed' || view.forced ? ` <button type="button" data-again>${safe(t.reload)}</button>` : ''}` : '';
}

function drawWishes(view) {
  const t = page.texts;
  const height = $('#height');
  if (document.activeElement !== height) height.value = view.carM.toFixed(2);
  $('#lower').disabled = view.carM <= RULES.lowestM;
  $('#higher').disabled = view.carM >= RULES.highestM;
  const walks = [...new Set([...WALKS, view.walkM])].sort((a, b) => a - b);
  $('#walk').innerHTML = walks.map((m) => `<option value="${m}"${m === view.walkM ? ' selected' : ''}>${safe(t.walkOption(m))}</option>`).join('');
  const place = $('#place');
  if (document.activeElement !== place || !box.open) place.value = t.name(view.place);
}

// ------------------------------------------------------------------ the bays

/** Start the painting of the crosses and the green floor. */
function paint() {
  const bays = $('#bays');
  bays.classList.remove('play', 'waiting');
  void bays.offsetWidth;
  bays.classList.add('play');
}

function numberHtml(card) {
  if (card.number === null) return '<span class="none">–</span>';
  return `${card.number}${card.orMore ? '<span class="plus">+</span>' : ''}`;
}

function bayHtml(card, view, delay) {
  const t = page.texts;
  const { choice, world, now } = view;
  const saved = world.kind === 'saved';
  const role = view.checking ? 'wait' : card.code === choice.go?.code ? 'go' : card.code === choice.backup?.code ? 'spare' : { yes: 'fine', ask: 'ask', no: 'no' }[card.verdict];
  const readings = world.readings.line(card.code).line;
  const facts = lineFacts(readings, now);
  const name = safe(card.name);
  const map = `<a href="${mapLink(card.at)}" target="_blank" rel="noopener" aria-label="${safe(t.routeAlt(card.name))}">${safe(t.route)}</a>`;
  const look = facts.count ? `<button type="button" data-look="${safe(card.code)}">${t.record}<span class="unseen"> ${name}</span></button>` : '';
  const take = `<button type="button" data-pick="${safe(card.code)}">${safe(t.take)}<span class="unseen"> ${name}</span></button>`;
  const cap = card.orMore ? `<p class="fact cap">${safe(t.capNote(card.number))}</p>` : '';
  const label = safe(t.label[card.number === 0 ? 'zero' : card.reason]);
  const far = `<p class="fact">${line(t.far(card.metres))}${t.lang === 'zh' ? '。' : '.'}</p>`;
  const body = {
    wait: `<p class="fact">${safe(t.waiting)}</p>`,
    go: `<p class="go-here">${safe(choice.picked ? t.yours : saved ? t.wasHere : t.goHere)}</p><p class="fact">${line(both(card.why, t.far(card.metres)))}${t.lang === 'zh' ? '。' : '.'}</p>${cap}`,
    spare: `<p class="second">${safe(t.backup)}</p><p class="fact">${line(both(card.why, t.far(card.metres)))}${t.lang === 'zh' ? '。' : '.'}</p>${cap}`,
    fine: `<p class="second">${safe(t.alsoPasses)}</p><p class="fact">${line(card.why)}</p>${far}${cap}`,
    ask: `<p class="reason">${label}</p><p class="fact">${line(card.why)}</p>${far}${cap}`,
    no: `<p class="reason"><span class="unseen">${safe(t.crossed)}</span>${label}</p><p class="fact">${line(card.why)}</p>${cap}`,
  }[role];
  const act = { wait: '', go: map + look, spare: take + look, fine: take + look, ask: map + look, no: look }[role];
  return `<li class="bay ${role}" style="--t:${delay}" data-code="${safe(card.code)}">
    <span class="stopper"></span>${role === 'go' ? floorSvg(card.code) : ''}
    <h3 class="place">${name}</h3>
    <div class="left"><div class="mark" style="--n:${String(card.number ?? '-').length + (card.orMore ? 0.6 : 0)}">
      <p class="number paint" aria-label="${safe(t.spaces(card))}">${numberHtml(card)}</p>${role === 'ask' ? '<span class="query paint" aria-hidden="true">?</span>' : ''}
      ${lineSvg(readings, now, t.lineAlt(facts))}
      ${role === 'no' ? crossSvg(card.code) : ''}
    </div>
    <p class="days">${line(t.line(facts))}</p></div>
    <div class="why">${body}</div>
    <div class="act">${act}</div>
  </li>`;
}

function drawBays(view) {
  const { choice, shown, world } = view;
  const list = $('#bays');
  if (!choice) {
    list.hidden = view.status === 'failed';
    return;
  }
  const t = page.texts;
  list.hidden = !shown.length;
  list.setAttribute('aria-label', t.near(t.name(view.place), view.nearM));
  const key = JSON.stringify([t.lang, view.checking, world.kind, choice.picked, choice.go?.code, choice.backup?.code, shown.map((card) => [card.code, card.number, card.reason, card.why])]);
  if (key !== drawn.bays) {
    const before = drawn.bays && JSON.parse(drawn.bays);
    drawn.bays = key;
    // First the numbers stand alone, then the crosses go over them one after the other, and the green floor comes last.
    let delay = drawn.first ? 500 : 260;
    const times = new Map();
    for (const card of shown.filter(({ verdict }) => verdict === 'no')) { times.set(card.code, delay); delay += 220; }
    list.className = `bays of-${shown.length}`;
    list.innerHTML = shown.map((card) => bayHtml(card, view, times.get(card.code) ?? delay)).join('');
    // The same bays with a new update time are not painted once more.
    const same = before && JSON.stringify(before.slice(0, 6).concat([before[6].map((card) => card.slice(0, 3))])) === JSON.stringify(JSON.parse(key).slice(0, 6).concat([shown.map((card) => [card.code, card.number, card.reason])]));
    if (!same) paint();
    if (!view.checking) drawn.first = false;
  }
  drawAfter(view);
}

const row = (card, t) => `<li><b class="paint">${numberHtml(card)}</b><span><strong>${safe(card.name)}</strong> ${line(t.far(card.metres))}<br>${safe(t.label[card.number === 0 ? 'zero' : card.reason])}${t.lang === 'zh' ? '：' : ': '}${line(card.why)}</span></li>`;

function drawAfter(view) {
  const t = page.texts;
  const { choice, shown, world } = view;
  const out = [];
  const place = t.name(view.place);
  const ways = [];
  if (!view.checking && !choice.go) {
    out.push(`<p class="none-pass"><strong>${safe(choice.cards.length ? t.nonePass(place, view.nearM) : t.noneNear(place, view.nearM))}</strong>${choice.cards.length ? '' : `<br>${safe(t.listNote)}`}</p>`);
    if (view.wider) ways.push(`<button type="button" class="button${view.wider.pass ? '' : ' plain'}" data-wide>${safe(t.widen(RULES.widerM))}${safe(t.widenAnd(view.wider.pass))}</button>`);
    if (choice.ask) ways.push(`<p class="ask-line"><span class="mark-ask" aria-hidden="true">?</span> ${line(t.askNearest(choice.ask, choice.ask.name))} <a href="${mapLink(choice.ask.at)}" target="_blank" rel="noopener">${safe(t.route)}</a></p>`);
  } else if (!view.checking && choice.ask && choice.ask.metres < choice.go.metres && !shown.includes(choice.ask)) {
    out.push(`<p class="ask-line"><span class="mark-ask" aria-hidden="true">?</span> ${line(t.askCloser(choice.ask, choice.ask.name))}</p>`);
  }
  if (!view.checking && choice.go && !choice.backup) out.push(`<p>${safe(t.noBackup)}</p>`);
  if (view.wide) ways.push(`<p>${safe(t.widened(view.nearM))} <button type="button" class="link" data-narrow>${safe(t.narrow(view.walkM))}</button></p>`);
  if (ways.length) out.push(`<div class="ways">${ways.join('')}</div>`);
  if (!view.checking && world.missing > 1) out.push(`<p>${safe(t.missingNote(world.missing))}</p>`);
  if (world.few) out.push(`<p>${safe(t.fewNote(world.few))}</p>`);
  if (world.late) out.push(`<p>${safe(t.lateNote(world.late, world.at))}</p>`);
  const rest = choice.cards.filter((card) => !shown.includes(card));
  if (rest.length && !view.checking) {
    out.push(`<button type="button" class="link" data-all aria-expanded="${drawn.all}">${safe(drawn.all ? t.showLess : t.showAll(choice.cards.length))}</button>`);
    if (drawn.all) out.push(`<ul class="rest" role="list">${rest.map((card) => row(card, t)).join('')}</ul>`);
  }
  const html = out.join('');
  if ($('#after').dataset.html !== html) {
    $('#after').dataset.html = html;
    const had = document.activeElement?.matches?.('[data-all]');
    $('#after').innerHTML = html;
    if (had) $('[data-all]')?.focus();
  }
}

// ------------------------------------------------------------------ the past of one number

function drawLook(view) {
  const panel = $('#look');
  const { look, lookInfo } = view;
  if (!look || !lookInfo?.ok) {
    panel.hidden = true;
    return;
  }
  const t = page.texts;
  const wasHidden = panel.hidden;
  // The panel is written again when an answer of the archive arrives. The focus must not fall out of it.
  const held = panel.contains(document.activeElement) ? (document.activeElement.id ? '#look-title' : '[data-close-look]') : '';
  const got = Object.values(look.answers).filter((value) => value !== undefined).length;
  const source = !lookInfo.steps.length ? '' : look.done ? t.lookAsked(got, look.asked) : t.lookAsk;
  const steps = lookInfo.steps.map(({ at, value, link }) => {
    const answer = look.answers[at];
    const shownValue = answer === undefined ? value : answer;
    return `<li class="${value === lookInfo.number ? '' : 'other'}"><span class="when">${safe(t.dateText(at, lookInfo.now))}<br>${safe(t.stampText(at, at))}</span><span class="number paint ${look.done || answer !== undefined ? '' : 'wait'}">${shownValue ?? '–'}</span><a href="${safe(link)}" target="_blank" rel="noopener">${safe(t.lookOpen)}<span class="unseen"> ${safe(t.dateText(at, lookInfo.now))}</span></a></li>`;
  }).join('');
  const last = lookInfo.number === null ? '' : `<li><span class="when">${safe(view.world.kind === 'saved' ? t.savedShort : t.lookNow)}<br>${safe(t.stampText(lookInfo.now, lookInfo.now))}</span><span class="number paint">${lookInfo.number}</span></li>`;
  panel.innerHTML = `<div class="look-head"><h2 class="big" id="look-title" tabindex="-1">${safe(t.lookTitle(lookInfo.name))}</h2><button type="button" class="link" data-close-look>${safe(t.close)}</button></div>
    <p>${line(lookInfo.say)}</p>
    ${lineSvg(lookInfo.values, view.now, t.lineAlt(lineFacts(lookInfo.values, view.now)))}
    <ol class="dates" role="list">${steps}${last}</ol><p class="quiet" role="status">${safe(source)}</p>`;
  panel.hidden = false;
  if (held) panel.querySelector(held).focus({ preventScroll: true });
  if (wasHidden) {
    panel.querySelector('h2').focus({ preventScroll: true });
    goTo(panel, 'nearest');
  }
}

// ------------------------------------------------------------------ the plan

function stopHtml(stop, view) {
  const t = page.texts;
  const { go, backup, ask, biggest, wider } = stop;
  const minute = view.mode === 'live' && stop.at !== null && Math.floor(((view.now + 8 * 3_600_000) % DAY) / 60_000) > stop.at;
  const take = go
    ? `<div class="take"><p class="number paint">${numberHtml(go)}</p><p><b>${safe(go.name)}</b><br>${line(both(go.why, t.far(go.metres)))}${stop.picked ? `${t.lang === 'zh' ? '，' : ', '}${safe(t.yours)}` : ''}${t.lang === 'zh' ? '。' : '.'}</p></div>`
    : `<div class="take none"><p><b>${safe(stop.cards.length ? t.stopNone(view.walkM) : t.noneNear(t.name(stop.place), view.walkM))}</b></p></div>`;
  let leave = '';
  if (biggest?.verdict === 'no') leave = `<span class="gone paint">${numberHtml(biggest)}</span> ${line(t.stopBiggest(biggest, biggest.name))}${t.lang === 'zh' ? '。' : '. '}${line(biggest.why)}`;
  else if (biggest && biggest.code === go?.code) leave = safe(t.stopBiggestToo);
  else if (biggest?.verdict === 'yes') leave = line(t.stopBiggestFar(biggest, biggest.name));
  const more = [
    go && backup && line(t.stopBackup(backup, backup.name)),
    go && !backup && safe(t.stopNoBackup),
    !go && wider && `${line(t.stopWider(wider, wider.name))} <a href="${mapLink(wider.at)}" target="_blank" rel="noopener" aria-label="${safe(t.routeAlt(wider.name))}">${safe(t.route)}</a>`,
    !go && !wider && view.walkM < RULES.widerM && safe(t.sayNoneWider),
    ask && (!go || ask.metres < go.metres) && `<span class="mark-ask" aria-hidden="true">?</span> ${line(t.stopAsk(ask, ask.name))}`,
  ].filter(Boolean).map((text) => `<p>${text}</p>`).join('');
  const act = [
    go && `<a href="${mapLink(go.at)}" target="_blank" rel="noopener" aria-label="${safe(t.routeAlt(go.name))}">${safe(t.route)}</a>`,
    go && backup && `<button type="button" data-pick="${safe(backup.code)}" data-stop="${stop.n}">${safe(t.takeBackup)}</button>`,
    `<button type="button" data-see="${stop.n}">${safe(t.seeBays)}</button>`,
  ].filter(Boolean).join('');
  return `<li class="stop"><p class="when"><span class="at paint">${safe(t.stopAt(stop))}</span>${minute ? ` <small>${safe(t.passed)}</small>` : ''}</p><h3>${safe(t.name(stop.place))}</h3>${take}<p class="leave">${leave}</p><div class="more-ways">${more}</div><div class="act">${act}</div></li>`;
}

function drawPlan(view) {
  const t = page.texts;
  const { planned } = view;
  $('#intro').hidden = Boolean(planned);
  const heard = !planned ? '' : planned.heard ?? t.settingsSay(view.carM, view.walkM);
  const html = !planned ? '' : `<ol class="stops" role="list">${planned.stops.map((stop) => stopHtml(stop, view)).join('')}</ol>
    <p>${line(t.planNote(view.now))}</p>
    <p class="plan-act"><button type="button" class="button" data-copy>${safe(t.copy)}</button> <button type="button" class="link" data-close-plan>${safe(t.closePlan)}</button> <span id="copied" role="status"></span></p>`;
  const top = heard ? `<strong>${line(heard)}</strong><br><span class="quiet">${safe(planned.by === 'model' ? t.byModel : t.byCode)}</span>` : drawn.said ? `<strong>${line(drawn.said).replace(/\n/g, '<br>')}</strong>${view.choice ? `<br><button type="button" class="link" data-bays>${safe(t.seeBays)}</button>` : ''}` : '';
  // What was not read, a line for each. For a name that the lists do not have one press takes the one that is written almost like it, or
  // looks for it by hand.
  const about = planned ?? drawn;
  const help = about.missing.map(({ text, maybe, outside }, i) => (outside ? '' : `${maybe ? ` <button type="button" class="link" data-fix="${i}">${safe(t.takeMaybe(t.name(maybe)))}</button>` : ''} <button type="button" class="link" data-find="${i}">${safe(t.findIt(text))}</button>`));
  const notes = planned ? planned.notes.map((note, i) => `<span class="not-read">${line(note)}${help[i] ?? ''}</span>`).join('') : help.join('');
  const said = top + notes;
  if (drawn.heard !== said) {
    drawn.heard = said;
    $('#heard').innerHTML = said;
  }
  if (html !== drawn.plan) {
    drawn.plan = html;
    $('#plan').innerHTML = html;
  }
}

function draw() {
  const view = page.view();
  drawHead(view);
  drawWishes(view);
  drawBays(view);
  drawLook(view);
  drawPlan(view);
}

// ------------------------------------------------------------------ the place field

/** The list under the place field: names from the lists, and at the end the government's address lookup, which is asked only after a press. */
const box = { open: false, items: [], active: -1, asked: '' };

function showBox() {
  const t = page.texts;
  const text = $('#place').value.trim();
  $('#place-list').innerHTML = box.items.map((place, i) => `<li role="option" id="place-${i}" aria-selected="${i === box.active}" data-place="${i}"><b>${safe(t.name(place))}</b> <small>${safe([t.kinds[place.kind], t.district(place)].filter(Boolean).join(t.lang === 'zh' ? '，' : ', '))}</small></li>`).join('');
  const canAsk = text.length > 1 && box.asked !== text;
  $('#place-more').innerHTML = `${!box.items.length && text ? `<p>${safe(page.index.length ? t.notFound(text) : t.noLists)}</p>` : ''}${canAsk ? `<button type="button" id="ask-government">${safe(t.lookup(text))}</button><p class="note">${safe(t.lookupNote)}</p>` : box.said ? `<p>${safe(box.said)}</p>` : ''}`;
  box.open = Boolean(text);
  $('#place-box').hidden = !box.open;
  const field = $('#place');
  field.setAttribute('aria-expanded', String(box.open && box.items.length > 0));
  if (box.active >= 0) field.setAttribute('aria-activedescendant', `place-${box.active}`);
  else field.removeAttribute('aria-activedescendant');
}

function closeBox() {
  Object.assign(box, { open: false, items: [], active: -1, asked: '', said: '' });
  $('#place-box').hidden = true;
  $('#place').setAttribute('aria-expanded', 'false');
  $('#place').removeAttribute('aria-activedescendant');
}

function takePlace(place) {
  closeBox();
  drawn.byHand = performance.now();
  drawn.all = false;
  page.setPlace(place);
  $('#place').value = page.texts.name(place);
  $('#place-note').textContent = '';
  $('#live').textContent = `${page.texts.near(page.texts.name(place), page.view().nearM)}: ${page.result().say}`;
}

async function askGovernment() {
  const text = $('#place').value.trim();
  const t = page.texts;
  Object.assign(box, { asked: text, said: t.lookupBusy });
  showBox();
  const found = await page.askGovernment(text);
  if (box.asked !== text) return;
  Object.assign(box, { items: found ?? [], active: found?.length ? 0 : -1, said: found === null ? t.lookupFailed : found.length ? '' : t.lookupNone });
  showBox();
  $('#place').focus();
}

function connectPlace() {
  const field = $('#place');
  const search = () => {
    Object.assign(box, { items: page.search(field.value, 6), active: -1, asked: '', said: '' });
    showBox();
  };
  field.addEventListener('focus', () => {
    field.select();
    page.openPlaces(true).then(() => { if (document.activeElement === field && field.value && field.value !== page.texts.name(page.view().place)) search(); });
  });
  field.addEventListener('input', search);
  field.addEventListener('keydown', (event) => {
    if (event.isComposing) return; // Enter ends the choice of a sign in a Chinese keyboard
    const last = box.items.length - 1;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      if (last < 0) return;
      event.preventDefault();
      box.active = event.key === 'ArrowDown' ? (box.active >= last ? 0 : box.active + 1) : box.active <= 0 ? last : box.active - 1;
      showBox();
    } else if (event.key === 'Escape') {
      closeBox();
      field.value = page.texts.name(page.view().place);
      field.select(); // so that the next word takes its place
    } else if (event.key === 'Enter') {
      event.preventDefault();
      if (box.items.length) takePlace(box.items[Math.max(0, box.active)]);
      else if (field.value.trim() && box.open) $('#ask-government')?.focus();
    }
  });
  $('#place-box').addEventListener('pointerdown', (event) => event.preventDefault()); // the field keeps the focus
  $('#place-box').addEventListener('click', (event) => {
    const item = event.target.closest('[data-place]');
    if (item) takePlace(box.items[Number(item.dataset.place)]);
    else if (event.target.closest('#ask-government')) askGovernment();
  });
  document.addEventListener('pointerdown', (event) => {
    if (box.open && !event.target.closest('.field-place')) {
      closeBox();
      field.value = page.texts.name(page.view().place);
    }
  });
  field.addEventListener('blur', (event) => {
    if (event.relatedTarget?.closest?.('.field-place')) return;
    closeBox();
    field.value = page.texts.name(page.view().place);
  });
}

// ------------------------------------------------------------------ sentences

/**
 * Somebody presses a sentence. With an AI key the assistant takes it (site.js calls preventDefault). Without one, fixed rules read it.
 */
async function sayIt(text, rules = false) {
  const event = new CustomEvent('say-sentence', { detail: { text, rules }, cancelable: true });
  if (!document.dispatchEvent(event)) return;
  showSaid(await sayByRules(page, text));
}

/** Go to what a sentence has changed. */
function showSaid({ kind, reply, text = '', missing = [] }) {
  Object.assign(drawn, { said: kind === 'none' ? reply : '', text, missing });
  draw();
  if (kind === 'place' || kind === 'settings') {
    goTo($('#question'));
    $('#bays').focus({ preventScroll: true });
  } else {
    goTo($('#trip'));
    $('#heard').focus({ preventScroll: true });
  }
  $('#live').textContent = reply;
}

// ------------------------------------------------------------------ start

function connect() {
  $('#lang').addEventListener('click', () => {
    const lang = page.lang === 'zh' ? 'en' : 'zh';
    keep(LANG_KEY, lang);
    page.setLang(lang);
  });
  $('#mode-live').addEventListener('click', () => page.setMode('live'));
  $('#mode-saved').addEventListener('click', () => page.setMode('saved'));
  const setHeight = (m) => {
    const result = page.setWishes({ carM: m });
    $('#height').setAttribute('aria-invalid', String(!result.ok));
    $('#place-note').textContent = result.ok ? '' : `${page.texts.height}: ${result.say}`;
    if (result.ok) $('#height').value = page.view().carM.toFixed(2);
  };
  $('#lower').addEventListener('click', () => setHeight(Math.max(RULES.lowestM, page.view().carM - 0.05)));
  $('#higher').addEventListener('click', () => setHeight(Math.min(RULES.highestM, page.view().carM + 0.05)));
  $('#height').addEventListener('change', (event) => {
    const value = Number(event.target.value.replace(',', '.').replace(/[^\d.]/g, ''));
    setHeight(value > 20 ? value / 100 : value); // 205 means 2.05
  });
  $('#walk').addEventListener('change', (event) => page.setWishes({ walkM: Number(event.target.value) }));
  $('#wishes').addEventListener('submit', (event) => event.preventDefault());
  $('#own').addEventListener('submit', (event) => {
    event.preventDefault();
    const text = $('#own-words').value.trim();
    if (text) sayIt(text);
    else $('#own-words').focus();
  });
  document.addEventListener('click', async (event) => {
    const button = event.target.closest('button');
    if (!button) return;
    // The buttons of the chat belong to the assistant. All others are the visitor's own steps.
    if (!button.closest('#agent-app')) drawn.byHand = performance.now();
    const { say, look, pick, stop, see, fix, find } = button.dataset;
    if (say !== undefined) await sayIt(SAMPLES[page.lang][Number(say)]);
    else if (fix !== undefined) {
      const about = page.view().plan ?? drawn;
      const { text, maybe } = about.missing[Number(fix)];
      await sayIt(about.text.normalize('NFKC').replace(text, () => TEXTS[languageOf(about.text)].name(maybe)), true);
    } else if (find !== undefined) {
      const { text } = (page.view().plan ?? drawn).missing[Number(find)];
      goTo($('#question'));
      await page.openPlaces(true);
      $('#place').focus({ preventScroll: true });
      $('#place').value = text;
      $('#place').dispatchEvent(new Event('input'));
    }
    else if (look !== undefined) await page.lookBack(look);
    else if (pick !== undefined) {
      const { say: said } = page.pick(pick, stop === undefined ? null : Number(stop));
      $('#live').textContent = said;
    } else if (see !== undefined) {
      const one = page.view().plan.stops.find(({ n }) => n === Number(see));
      takePlace(one.place);
      goTo($('#question'));
      $('#bays').focus({ preventScroll: true });
    } else if ('bays' in button.dataset) {
      goTo($('#question'));
      $('#bays').focus({ preventScroll: true });
    } else if ('all' in button.dataset) {
      drawn.all = !drawn.all;
      draw();
    } else if ('wide' in button.dataset) page.widen(true);
    else if ('narrow' in button.dataset) page.widen(false);
    else if ('again' in button.dataset) page.setMode('live');
    else if ('closeLook' in button.dataset) {
      const { code } = page.view().look;
      page.closeLook();
      document.querySelector(`[data-look="${CSS.escape(code)}"]`)?.focus();
    } else if ('closePlan' in button.dataset) {
      page.closePlan();
      $('#trip-title').scrollIntoView({ block: 'nearest' });
      $('#samples button')?.focus({ preventScroll: true });
    } else if ('copy' in button.dataset) {
      let text = page.texts.copied;
      try { await navigator.clipboard.writeText(page.planText()); } catch { text = page.texts.copyFailed; }
      $('#copied').textContent = text;
    }
  });
  connectPlace();
}

/** The assistant has changed the open place or the plan. When that part is outside of the window, go there or say so. */
function followAssistant(what) {
  if (performance.now() - drawn.byHand < 3000) return;
  const seen = (part) => { const { top, bottom } = part.getBoundingClientRect(); return bottom > 80 && top < innerHeight - 80; };
  if (what === 'plan' && page.view().plan?.by === 'model' && !seen($('#heard'))) goTo($('#trip'));
  if (what === 'place' && !seen($('#bays'))) {
    drawn.said = page.result().say;
    draw();
  }
}

page.subscribe((what) => {
  if (what === 'lang') { drawLang(); return; }
  if (what === 'plan' || what === 'place') Object.assign(drawn, { said: '', missing: [] });
  draw();
  followAssistant(what);
});
document.addEventListener('said', (event) => showSaid(event.detail)); // from site.js

const asked = new URLSearchParams(location.search).get('lang');
page.setLang(['zh', 'en'].includes(asked) ? asked : read(LANG_KEY) ?? 'zh');
connect();
page.start().then(() => {
  wearPaint();
  page.openPlaces();
  fetch(new URL('../data/facts.json', import.meta.url)).then((answer) => answer.json()).then((facts) => {
    drawn.facts = facts;
    $('#how-text').innerHTML = howHtml(page.lang, facts);
  }).catch(() => { /* the text stands without the counts */ });
});
setInterval(() => { if (!document.hidden) page.tick(); }, 15_000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) page.tick(); });
