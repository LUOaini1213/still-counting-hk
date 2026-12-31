"""The page in Chromium, without a server: every request to HOME is answered from the folder site/, under the same path as at
the public address (src/address.py). The official addresses are answered from the saved reading of 25 December 2026, 14:34, unless
live=True. So the checks need no internet and always see the same numbers."""
import contextlib
import json
import os
import pathlib
import sys
import time
import urllib.parse

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
SITE = ROOT / 'site'
sys.path.insert(0, str(ROOT / 'src'))
from address import PAGE, PATH  # noqa: E402,F401  play/visit_hk.py takes them from here

HOME = f'http://localhost:8103{PATH}'
TYPES = {'.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.html': 'text/html; charset=utf-8', '.svg': 'image/svg+xml', '.webp': 'image/webp',
         '.woff2': 'font/woff2', '.hocon': 'text/plain', '.md': 'text/plain; charset=utf-8', '.txt': 'text/plain'}
OPEN = {'Access-Control-Allow-Origin': '*'}
AT = '2026-12-25T14:34:00+08:00'


def from_folder(blocked=(), slow=(), live=False):
    def answer(route):
        path = urllib.parse.unquote(urllib.parse.urlparse(route.request.url).path)
        if any(part in path for part in blocked):
            return route.abort()
        if any(part in path for part in slow):
            route.request.frame.page.wait_for_timeout(1500)
        file = SITE / (path.removeprefix(PATH) + ('index.html' if path.endswith('/') else ''))
        if file.name == 'record.json' and not live:
            file = file.with_name('saved.json')  # the record gets newer readings now and then; the checks keep to the saved moment
        if not path.startswith(PATH) or not file.is_file():
            return route.fulfill(status=404, body='not found')
        return route.fulfill(status=200, body=file.read_bytes(), headers={'Content-Type': TYPES.get(file.suffix, 'application/octet-stream'), **OPEN})
    return answer


def saved():
    return json.loads((SITE / 'data' / 'saved.json').read_text('utf-8'))


def feed_json(change=None):
    """The saved reading in the form of vacancy_all.json. change: {code: [number, update time]}"""
    reading = {**saved()['reading'], **(change or {})}
    out = []
    for code, (shown, updated) in reading.items():
        kind = shown if shown in ('B', 'C') else 'A'
        number = shown if isinstance(shown, int) else -1 if shown == '-1' else 0
        out.append({'park_id': code, 'vehicle_type': [{'type': 'P', 'service_category': [{'category': 'HOURLY', 'vacancy_type': kind, 'vacancy': number, 'lastupdate': updated or ''}]}]})
    return '\ufeff' + json.dumps({'car_park': out})


def info_json():
    cp = json.loads((SITE / 'data' / 'carparks.json').read_text('utf-8'))['cp']
    return json.dumps({'car_park': [{'park_id': code, 'name_tc': tc, 'name_en': en, 'district_tc': dtc, 'district_en': den, 'latitude': lat, 'longitude': lon, 'height': limit or 0, 'remark_tc': ''}
                                    for code, (tc, en, dtc, den, lat, lon, limit) in cp.items()]})


def past_json(url):
    """A reading of the archive, from the record. Other minutes have no file."""
    asked = urllib.parse.parse_qs(urllib.parse.urlparse(url).query)['time'][0]
    time_text = f'{asked[:4]}-{asked[4:6]}-{asked[6:8]}T{asked[9:11]}:{asked[11:]}'
    record = saved()
    if time_text not in record['times']:
        return None
    k, out = record['times'].index(time_text), []
    for code, entry in record['cp'].items():
        values = []
        for part in entry.get('n', '').split():
            value, _, many = part.partition('*')
            values += [value] * int(many or 1)
        if values and values[k] != '-':
            out.append({'park_id': code, 'vehicle_type': [{'type': 'P', 'service_category': [{'category': 'HOURLY', 'vacancy_type': 'A', 'vacancy': int(values[k]), 'lastupdate': time_text.replace('T', ' ') + ':00'}]}]})
    return json.dumps({'car_park': out})


_shared = {}


def shared_browser():
    if not _shared:
        play = sync_playwright().start()
        _shared.update(play=play, browser=play.chromium.launch())
    return _shared['browser']


def leave(code=0):
    """End the run at once. Some computers need minutes to close a browser, and there is nothing left to save."""
    sys.stdout.flush()
    sys.stderr.flush()
    os._exit(code)


def patient(page):
    """page.wait_for_function without code that is made from a text: the policy of the page forbids that."""
    def wait(expression, arg=None, timeout=30_000):
        end = time.time() + timeout / 1000
        while True:
            try:
                if page.evaluate(expression, arg):
                    return
            except Exception as problem:
                if 'navigation' not in str(problem) and 'destroyed' not in str(problem):
                    raise
            if time.time() > end:
                raise AssertionError(f'This did not become true within {timeout / 1000:.0f} s: {expression[:160]}')
            page.wait_for_timeout(30)
    page.wait_for_function = wait


@contextlib.contextmanager
def open_site(width=1280, height=720, path='', live=False, blocked=(), slow=(), down=(), change=None, wait=True, at=AT, before=None, asked=None, extra=None, **options):
    """Yields (page, log). down: official parts that do not answer (vacancy, info, archive). change: other numbers, see feed_json().
    asked: a list that gets every address outside of the site. at: the clock of the browser. extra: more routes {pattern: handler}."""
    context = shared_browser().new_context(viewport={'width': width, 'height': height}, locale='zh-HK', timezone_id=options.pop('timezone_id', 'Asia/Hong_Kong'), **options)
    page, log = context.new_page(), []
    patient(page)
    if at and not live:
        page.clock.install(time=at)
    if before:
        page.add_init_script(before)
    page.on('pageerror', lambda problem: log.append(f'PROBLEM {problem}'))
    page.on('console', lambda message: message.type in ('error', 'warning') and log.append(f'{message.type} {message.text}'))
    page.on('response', lambda answer: answer.status >= 400 and log.append(f'{answer.status} {answer.url}'))
    if asked is not None:
        page.on('request', lambda request: not request.url.startswith((HOME, 'data:', 'blob:')) and asked.append(request.url))
    context.route(HOME + '**', from_folder(blocked, slow, live))
    if not live:
        def official(name, body):
            def answer(route):
                text = None if name in down else body(route.request.url)
                return route.abort() if name in down else route.fulfill(status=200 if text else 404, body=text or 'nothing', headers={'Content-Type': 'application/json', **OPEN})
            return answer
        context.route('https://resource.data.one.gov.hk/td/carpark/vacancy_all.json', official('vacancy', lambda _: feed_json(change)))
        context.route('https://resource.data.one.gov.hk/td/carpark/basic_info_all.json', official('info', lambda _: info_json()))
        context.route('https://api.data.gov.hk/**', official('archive', past_json))
    for pattern, handler in (extra or {}).items():
        context.route(pattern, handler)
    page.goto(HOME + path)
    if live and not _shared.get('warm'):
        # The first question of a new Chromium to the internet took more than 20 seconds on our computer, every later one 0.1 s.
        page.evaluate("async () => { try { await fetch('https://resource.data.one.gov.hk/td/carpark/vacancy_all.json', { signal: AbortSignal.timeout(60000) }); } catch {} }")
        _shared['warm'] = True
        page.reload()
    if wait:
        page.wait_for_selector('.bay .number', timeout=15_000)
        page.wait_for_function("!document.querySelector('.bay.wait')", timeout=20_000)
    yield page, log
    context.close()
