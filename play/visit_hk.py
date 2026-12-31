"""One conversation on the Hong Kong page: a visitor in a real browser, and an AI model that answers from outside.

play_hk.py open starts this program in a process of its own. It is not for people. The talking, the format of the provider, the clock that stands still while
a request waits, and the files of requests and answers are the ones of the model bridge (build/tools/model_bridge/visit.py, unchanged, used as it is).
New here is what differs: the Hong Kong page as it lies in site/, the saved official numbers of 25 December 2026, 14:34, and the record.

No request leaves this computer: this program answers all of them, and writes down every other address that the page asks for."""
import asyncio
import json
import os
import pathlib
import sys
import time
import urllib.parse

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parent
BRIDGE = ROOT.parent / 'build' / 'tools' / 'model_bridge'
sys.dont_write_bytecode = True
sys.path[:0] = [str(BRIDGE), str(ROOT / 'tests')]
import site_browser as hk  # noqa: E402  the page and the saved numbers, as in the browser check
import visit as bridge  # noqa: E402
from common import now_text, place, read_json, write_json  # noqa: E402
from together import Together  # noqa: E402

HOME = hk.PAGE
CLOCK = '2026-12-25T14:34:00+08:00'
OFFICIAL = {'https://resource.data.one.gov.hk/td/carpark/vacancy_all.json': lambda url: hk.feed_json(), 'https://resource.data.one.gov.hk/td/carpark/basic_info_all.json': lambda url: hk.info_json()}

PAGE = """async () => {
  const { page } = await import('./js/page.js');
  const text = (part) => part.innerText.replaceAll('\\u2060', '').replaceAll('\\u00a0', ' ').replace(/\\s+/g, ' ').trim();
  const view = page.view();
  return {
    state: page.getState('en'), car_m: page.settings.carM, walk_m: page.settings.walkM, place: view.place.tc, go: view.choice?.go?.code ?? null,
    stops: (view.planned?.stops ?? []).map(({ at, place, go, backup }) => ({ at, place: place.tc, go: go?.code ?? null, backup: backup?.code ?? null })), by: view.planned?.by ?? null,
    plan: [...document.querySelectorAll('#plan .stop')].map(text), heard: text(document.querySelector('#heard')),
  };
}"""


def cases():
    return {case['id']: case for case in json.loads((HERE / 'cases_hk.json').read_text('utf-8'))['cases']}


class VisitHk(bridge.Visit):
    def __init__(self, run, name, idle):  # not the one of the bridge: that one reads the copy of the two Singapore sites
        self.run, self.name, self.idle, self.case = run, name, idle, cases()[name.split('.')[0]]
        self.folder = place(run, name)
        self.main, self.partner_text, self.chat_b = HOME.rstrip('/'), '\0', 'player'
        self.began, self.last_sign = time.time(), time.time()
        self.requests, self.cards, self.turns, self.to_partner, self.surprises, self.log = [], [], [], [], [], []
        self.waiting, self.clock_turn, self.given_up, self.agreed = 0, asyncio.Lock(), None, False
        self.times = {}

    async def answer_web(self, route):
        url = route.request.url
        try:
            if url.startswith(HOME):
                name = urllib.parse.unquote(urllib.parse.urlparse(url).path).removeprefix(hk.PATH) or 'index.html'
                file = (hk.SITE / name).resolve()
                if file.name == 'record.json':
                    file = file.with_name('saved.json')  # the moment of this play, whatever the record holds by now
                there = hk.SITE in file.parents and file.is_file()
                await route.fulfill(status=200 if there else 404, headers={**bridge.OPEN, 'content-type': bridge.TYPES.get(file.suffix, 'application/octet-stream')}, body=file.read_bytes() if there else b'not found')
            elif url.startswith(bridge.PROVIDER):
                await self.provider(route, urllib.parse.urlparse(url).path)
            elif url in OFFICIAL or url.startswith('https://api.data.gov.hk/'):
                text = OFFICIAL[url](url) if url in OFFICIAL else hk.past_json(url)
                await route.fulfill(status=200 if text else 404, headers={**bridge.OPEN, 'content-type': 'application/json'}, body=text or 'nothing')
            else:
                self.surprises.append(f'{route.request.method} {url}')
                await route.abort()
        except Exception as problem:  # the page has gone on without this request
            self.log.append(f'request {url[:120]}: {type(problem).__name__}: {str(problem)[:200]}')

    async def start_page(self):
        """Open the page and give it the key, as a visitor would."""
        await self.page.goto(HOME, wait_until='commit')
        await self.page.wait_for_selector('#ns-key', state='attached', timeout=60_000)
        if not await self.page.locator('#ns-key').is_visible():
            await self.page.click('.ns-settings > summary')
        await self.page.fill('#ns-key', bridge.KEY)
        if not await self.page.locator('#ns-router').is_visible():
            await self.page.click('.ns-settings-advanced > summary')
        await self.page.fill('#ns-router', bridge.PROVIDER + '/v1')
        await self.page.fill('#ns-model', bridge.MODEL)
        async with self.page.expect_navigation(timeout=60_000):
            await self.page.click('#ns-apply')
        if not await self.until("() => document.querySelector('#assistant-status')?.textContent.includes('已就緒') && document.querySelectorAll('.bay[data-code]').length > 0", 60):
            raise RuntimeError(f'The assistant of the page did not get ready within a minute. The browser says: {self.log[-3:]}')

    async def write_record(self, end):
        page, chat = await self.page.evaluate(PAGE), await self.page.evaluate(bridge.CHAT)
        try:
            await self.page.screenshot(path=str(self.folder / 'screen.jpg'), type='jpeg', quality=72, full_page=True, timeout=40_000)
        except Exception as problem:
            self.log.append(f'screenshot: {str(problem)[:200]}')
        self.times['whole_s'] = round(time.time() - self.began, 1)
        write_json(self.folder / 'record.json', {
            'run': self.run, 'conversation': self.name, 'case': self.case['id'], 'player': (read_json(self.folder / 'state.json') or {}).get('player'), 'site': HOME, 'moment': CLOCK, 'commit': commit(),
            'began': self.began_at, 'ended': now_text(), 'end': end, 'given_up': self.given_up, 'said': [turn['said'] for turn in self.turns], 'turns': self.turns, 'chat': chat,
            'final_text': next((bubble['text'] for bubble in reversed(chat) if bubble['who'] == 'assistant'), None),
            'marked': [{'turn': i, **mark} for i, turn in enumerate(self.turns, 1) for mark in (turn.get('answer') or {}).get('marks', [])],
            'page': page, 'refused_addresses': self.surprises, 'browser_log': self.log, 'times': self.times, 'requests': self.requests})

    async def visit(self):
        from playwright.async_api import async_playwright
        self.began_at = now_text()
        self.together = Together()
        play = await async_playwright().start()
        self.browser = await play.chromium.launch()
        self.context = await self.browser.new_context(viewport={'width': 1280, 'height': 900}, locale='zh-HK', timezone_id='Asia/Hong_Kong')
        await self.context.clock.install(time=CLOCK)
        await self.context.route('**/*', self.answer_web)
        self.page = await self.context.new_page()
        self.page.on('pageerror', lambda problem: self.log.append(f'page: {str(problem)[:300]}'))
        self.page.on('console', self.keep_message)
        await self.start_page()
        self.times['open_s'] = round(time.time() - self.began, 1)
        await self.talk()
        await self.write_record('the visitor left: ' + self.given_up if self.given_up else 'the visitor has got the last answer')
        self.phase('over')


def commit():
    """The last commit of build_hk and how many files differ from it."""
    import subprocess
    git = lambda *words: subprocess.run(['git', '--no-optional-locks', '-C', str(ROOT), *words], capture_output=True, text=True, encoding='utf-8').stdout.strip()
    return {'commit': git('rev-parse', '--short', 'HEAD'), 'files_changed_since': len(git('status', '--porcelain', '--', 'site').splitlines())}


if __name__ == '__main__':
    run, name, idle = sys.argv[1:4]
    asyncio.run(VisitHk(run, name, float(idle)).go())
