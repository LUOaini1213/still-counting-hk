"""Fetches past and live readings of the Hong Kong parking feed (Transport Department, DATA.GOV.HK, no key) into raw/ (not in git).

raw/past/YYYYMMDD-HHMM.json   one official reading, as it came, Hong Kong time. The archive keeps one every 15 minutes.
raw/live/YYYYMMDD-HHMM.json   the live reading, as it came
raw/info.json                 the list of car parks: name, place, height limit

A file that exists is never fetched again. One call at a time, about one second apart.

Usage: python -X utf8 src/fetch.py grid               four readings a day, for the days in GRID
       python -X utf8 src/fetch.py single             single days back to 2024, in SINGLE
       python -X utf8 src/fetch.py at 20250901-1200   any other past minutes
       python -X utf8 src/fetch.py live               the live reading and the list of car parks"""
import datetime as dt
import json
import pathlib
import sys
import time
import urllib.parse
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
RAW = ROOT / 'raw'
FEED = 'https://resource.data.one.gov.hk/td/carpark/vacancy_all.json'
INFO = 'https://resource.data.one.gov.hk/td/carpark/basic_info_all.json'
ARCHIVE = 'https://api.data.gov.hk/v1/historical-archive/get-file?url={}&time={}'
AT_MOST = 120  # readings from the archive in raw/past
NAME = '%Y%m%d-%H%M'
GRID = (dt.datetime(2026, 12, 2, 12), dt.datetime(2026, 12, 25, 12))  # every six hours: 00:00, 06:00, 12:00, 18:00
SINGLE = [
    # single days since the middle of 2024
    '20240701-1200', '20241201-1200', '20250401-1200', '20250701-1200', '20250901-1200', '20251101-1200',
    '20251226-0300', '20260301-1500', '20260601-1500', '20260901-0300', '20261101-1500',
    # to find when some of the examples began to stand still
    '20261103-0000', '20261104-1200', '20261107-1200', '20261109-1200', '20261110-1800', '20261114-1200',
    # the days before the grid, one reading a day
    '20261127-1200', '20261128-1800', '20261129-0600', '20261130-1200', '20261201-0300',
    # minutes beside the grid, to test the rule at other hours
    '20261211-1500', '20261218-0300', '20261218-1500',
]


def grid():
    t, end = GRID
    out = []
    while t <= end:
        out.append(t.strftime(NAME))
        t += dt.timedelta(hours=6)
    return out


def ask(url):
    request = urllib.request.Request(url, headers={'User-Agent': 'open-data-reader'})
    for k in range(3):
        try:
            with urllib.request.urlopen(request, timeout=60) as answer:
                body = answer.read()
            json.loads(body.decode('utf-8-sig'))['car_park'][0]
            return body
        except (OSError, ValueError, LookupError) as problem:
            print('no answer:', type(problem).__name__, str(problem)[:80], flush=True)
            time.sleep(5 * (k + 1))
    return None


def past(name):
    f = RAW / 'past' / f'{name}.json'
    if f.exists():
        return
    f.parent.mkdir(parents=True, exist_ok=True)
    if len(list(f.parent.glob('*.json'))) >= AT_MOST:
        sys.exit(f'{AT_MOST} readings are here already. Enough.')
    body = ask(ARCHIVE.format(urllib.parse.quote(FEED, safe=''), name))
    if body:
        f.write_bytes(body)
        print(name, len(body), flush=True)
    time.sleep(1.1)


if __name__ == '__main__':
    mode = sys.argv[1]
    if mode == 'live':
        f = RAW / 'live' / f'{dt.datetime.now(dt.timezone(dt.timedelta(hours=8))).strftime(NAME)}.json'
        f.parent.mkdir(parents=True, exist_ok=True)
        f.write_bytes(ask(FEED))
        time.sleep(1.1)
        (RAW / 'info.json').write_bytes(ask(INFO))
        print('live', f.name)
    else:
        for name in {'grid': grid(), 'single': SINGLE}.get(mode) or sys.argv[2:]:
            past(name)
        print(len(list((RAW / 'past').glob('*.json'))), 'past readings')
