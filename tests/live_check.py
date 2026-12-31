"""The page at its public address, as a visitor finds it: the live official numbers, one plan, the film, a phone.

    python -X utf8 tests/live_check.py                       the address in src/address.py
    python -X utf8 tests/live_check.py ADDRESS               another one, for example of tests/serve.py
    python -X utf8 tests/live_check.py ADDRESS --files FOLDER     the published files must also be those of this folder

Needs the internet, Playwright, and an installed Chrome or Edge, because Playwright's own browser does not play H.264. No key, no AI model.
Pictures go into check/live_*.png. Each line says "ok" or "NOT OK". The exit code is the number of lines that are not ok."""
import concurrent.futures
import datetime as dt
import json
import os
import pathlib
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.dont_write_bytecode = True
sys.path.insert(0, str(ROOT / 'src'))
from address import PAGE  # noqa: E402

OFFICIAL = ('https://resource.data.one.gov.hk/', 'https://api.data.gov.hk/',
            'https://s3-ap-southeast-1.amazonaws.com/historical-resource-archive/')  # the archive of DATA.GOV.HK answers with a 302 to this store of its own, seen on 31 December 2026
HK = dt.timezone(dt.timedelta(hours=8))
bad = 0


def check(name, passed, more=''):
    global bad
    bad += not passed
    print(f"{'ok    ' if passed else 'NOT OK'}  {name}{'' if passed else '  <- ' + str(more)[:600]}", flush=True)
    return passed


def fetch(url, headers=None, tries=3):
    """Status, headers and body of one address."""
    for attempt in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'site-check/1.0', 'Cache-Control': 'no-cache', **(headers or {})}), timeout=60) as answer:
                return answer.status, answer.headers, answer.read()
        except urllib.error.HTTPError as problem:
            if problem.code < 500 or attempt == tries - 1:
                return problem.code, problem.headers, b''
        except OSError as problem:
            if attempt == tries - 1:
                return 0, {}, str(problem).encode()
        time.sleep(1.5 * (attempt + 1))


def until(page, expression, seconds=30):
    """Wait for something to become true, without code that is made from a text: the policy of the page forbids that."""
    end = time.time() + seconds
    while time.time() < end:
        if page.evaluate(expression):
            return True
        page.wait_for_timeout(100)
    return False


def files(home, folder):
    names = [file.relative_to(folder).as_posix() for file in folder.rglob('*') if file.is_file() and file.name != '.nojekyll']
    def same(name):
        status, _, body = fetch(home + urllib.parse.quote(name))
        return None if status == 200 and body == (folder / name).read_bytes() else f'{name}: {status}, {len(body)} bytes'
    with concurrent.futures.ThreadPoolExecutor(6) as pool:
        wrong = [note for note in pool.map(same, names) if note]
    check(f'all {len(names)} files are there, each as it was made', not wrong, wrong[:6])


def agent(home):
    """What another program finds: the manifest, the network and the file for other tools, all below the folder of the page."""
    status, _, body = fetch(home + 'agent-manifest.json')
    manifest = json.loads(body) if status == 200 else {'networks': [], 'actions': {}}
    links = [one['hocon'] for one in manifest['networks']] + [manifest['actions'].get(name, '?') for name in ('module', 'bridge')] + ['.well-known/nsdeploy.json', '.well-known/nsdeploy-agent.json', 'links.json']
    answers = {link: fetch(urllib.parse.urljoin(home, link))[0] for link in links}
    check(f'the agent manifest and the {len(links)} files around it', status == 200 and len(links) == 6 and set(answers.values()) == {200}, answers)


def visit(browser, home, width, height, path='', phone=False):
    context = browser.new_context(viewport={'width': width, 'height': height}, locale='zh-HK', timezone_id='Asia/Hong_Kong', **({'is_mobile': True, 'has_touch': True, 'device_scale_factor': 2} if phone else {}))
    page, log, asked = context.new_page(), [], []
    page.on('pageerror', lambda problem: log.append(f'PROBLEM {problem}'))
    page.on('console', lambda message: message.type in ('error', 'warning') and log.append(f'{message.type} {message.text}'))
    page.on('request', lambda request: not request.url.startswith((home, 'data:', 'blob:')) and asked.append(request.url))
    answer = page.goto(home + path, wait_until='load', timeout=90_000)
    return context, page, log, asked, answer.status


def main_page(browser, home, width, height, phone=False):
    size = f'{width}x{height}'
    context, page, log, asked, status = visit(browser, home, width, height, phone=phone)
    check(f'{size}: the page opens', status == 200, status)
    until(page, "!document.querySelector('.bay.wait') && document.querySelector('.bay .number') && /實時讀數/.test(document.querySelector('#moment').textContent)", 60)
    moment = page.inner_text('#moment').replace('\u2060', '')
    clock = re.search(r'(\d\d):(\d\d)', moment)
    now = dt.datetime.now(HK)
    late = (now.hour * 60 + now.minute - int(clock[1]) * 60 - int(clock[2])) % 1440 if clock else 9999
    bays = page.evaluate("[...document.querySelectorAll('.bay')].map((bay) => `${bay.querySelector('.place').textContent} ${bay.querySelector('.number').textContent.trim()} ${bay.className.replace('bay ', '')}`)")
    check(f'{size}: live numbers of this moment: {moment}', '實時讀數' in moment and late <= 30, f'{moment}, {late} minutes')
    check(f'{size}: the bays: {"; ".join(bays)}', 1 <= len(bays) <= 4, bays)
    page.wait_for_timeout(2600)
    page.screenshot(path=ROOT / 'check' / f'live_{width}.png')
    page.locator('.say button:visible').first.click()
    planned = until(page, "document.querySelectorAll('#plan .stop').length === 2", 30)
    stops = [' '.join(text.replace('\u2060', '').split())[:70] for text in page.locator('#plan .stop').all_inner_texts()]
    check(f'{size}: one sentence makes a plan of two stops: {" | ".join(stops)}', planned and '15:00' in stops[0] and '17:00' in stops[1], stops)
    check(f'{size}: the page says that fixed rules read the sentence, no AI', '由固定規則讀取，不是 AI' in page.inner_text('#heard'), page.inner_text('#heard'))
    check(f'{size}: the assistant is ready and asks for a key', until(page, "!/正在準備/.test(document.querySelector('#assistant-status').textContent) && Boolean(document.querySelector('#ns-input'))", 40), page.inner_text('#assistant-status'))
    page.wait_for_timeout(700)
    page.screenshot(path=ROOT / 'check' / f'live_{width}_plan.png')
    check(f'{size}: no sideways scrolling', page.evaluate('document.documentElement.scrollWidth <= innerWidth'))
    others = [url for url in asked if not url.startswith(OFFICIAL)]
    check(f'{size}: nobody was asked but the page itself and the official data', not others, others[:4])
    check(f'{size}: nothing in the log', not log, log)
    context.close()


def film(browser, home, width, height, phone=False):
    size = f'{width}x{height}'
    context, page, log, asked, status = visit(browser, home, width, height, 'film.html', phone)
    page.evaluate("() => { const film = document.querySelector('#film'); film.muted = true; return film.play().catch(() => null); }")
    plays = until(page, "document.querySelector('#film').currentTime > 1.5", 60)
    state = page.evaluate("() => { const { currentTime, duration, videoWidth, videoHeight, error } = document.querySelector('#film'); return { currentTime, duration, videoWidth, videoHeight, error: error?.message }; }")
    check(f'{size}: the film plays, {state["videoWidth"]} x {state["videoHeight"]}, {state["duration"] or 0:.0f} s', status == 200 and plays and state['videoWidth'] >= 1280, state)
    page.evaluate("() => { const film = document.querySelector('#film'); film.currentTime = film.duration * 0.6; }")
    check(f'{size}: one can jump into the middle', until(page, "(() => { const film = document.querySelector('#film'); return !film.seeking && film.currentTime > film.duration * 0.6 + 0.5; })()", 60))
    page.screenshot(path=ROOT / 'check' / f'live_{width}_film.png')
    check(f'{size}: the captions as text: {page.locator("#film-text li").count()} lines', page.locator('#film-text li').count() >= 8)
    check(f'{size}: the film page fits, and nothing is in the log', page.evaluate('document.documentElement.scrollWidth <= innerWidth') and not log and not asked, [log, asked])
    context.close()


def talk(browser, home, width, height, phone=False):
    size = f'{width}x{height}'
    context, page, log, asked, status = visit(browser, home, width, height, 'talk.html', phone)
    check(f'{size}: the recorded conversations: {page.locator(".talk").count()}, the false sentence marked', status == 200 and page.locator('.talk').count() == 17 and page.locator('.talk .found.false').count() == 1)
    check(f'{size}: the page of the conversations fits, and nothing is in the log', page.evaluate('document.documentElement.scrollWidth <= innerWidth') and not log and not asked, [log, asked])
    context.close()


def main():
    sys.stdout.reconfigure(encoding='utf-8', errors='replace')
    words = sys.argv[1:]
    folder = pathlib.Path(words.pop(words.index('--files') + 1)) if '--files' in words else None
    home = next((word for word in words if word.startswith('http')), PAGE)
    print(home, flush=True)
    (ROOT / 'check').mkdir(exist_ok=True)
    if folder:
        files(home, folder)
    agent(home)
    check('a missing file is a 404', fetch(home + 'not-here.html')[0] == 404)
    play = sync_playwright().start()
    browser = None
    for channel in ('chrome', 'msedge'):
        try:
            browser = play.chromium.launch(channel=channel)
            break
        except Exception as problem:
            print(f'       {channel} is not here: {str(problem).splitlines()[0][:90]}')
    if check('a browser that plays H.264', browser):
        for name, part, more in (('page', main_page, (1280, 720)), ('page on a phone', main_page, (390, 844, True)), ('film', film, (1280, 720)), ('film on a phone', film, (390, 844, True)), ('conversations on a phone', talk, (390, 844, True))):
            try:
                part(browser, home, *more)
            except Exception as problem:  # one part that breaks off must not hide the others
                check(f'{name} came to its end', False, f'{type(problem).__name__}: {problem}')
    print(f'{bad} not ok', flush=True)
    os._exit(min(bad, 99))  # some computers need minutes to close a browser


if __name__ == '__main__':
    main()
