"""Writes tests/parity.json: what the Python rules say at the saved moment, for the tests of the page's own rules in JavaScript.

    python -X utf8 src/parity.py

  near    for each height of the car and each distance: one line for each of the 1,000 places of data/places.json, with every car park
          near it, the nearest first: "code metres number(+ = or more) reason". Lines are kept as they are for 2.00 m and 400 m,
          and as a SHA-256 of all lines for the other heights and distances, to keep the file small
  choose  the same as [go, second choice, nearest with an unlisted limit, biggest number], for all of them
  groups  what each number did at each reading of the last 28 days, one letter for each reading
  since   since when the number is the same, in how many readings, and the other number before
  others  near and choose once more at three other moments (a working day at noon, a Sunday evening, an early morning), as SHA-256, with how
          often each reason stands there. The test makes the readings of those moments from data/readings.json"""
import collections
import hashlib
import json
import pathlib

import count as c
import near

ROOT = pathlib.Path(__file__).resolve().parent.parent
REASON = {'沒有數字': 'no_number', '停住不動': 'still', '更新時間超過一小時': 'old', '少於5個': 'few', '限高沒有餘量': 'tight', '不夠高': 'low', '讀數太少': 'not_compared', '限高未列明': 'unlisted', '通過檢查': 'passes'}
LETTER = {'no_number': '-', 'not_compared': '?', 'moves': 'm', 'zero': '0', 'cap_30': 'c', 'cap_99': 'C', 'own_top': 't', 'still': 's'}


OTHERS = ('2026-12-13T18:00', '2026-12-18T12:00', '2026-12-22T06:00')


def tell(places, i):
    """What the rules say at reading i: {"height distance": (the lines, the picks)}, one of each for each place."""
    out = {}
    for metres in (300, 400, 800):
        c.NEAR_M = metres
        for car in (1.6, 2.0, 2.1, 2.45):
            lines, picks = [], []
            for lat, lon in places:
                found = near.near(lat, lon, i, car)
                lines.append(','.join(f"{x['code']} {x['metres']} {'-' if x['number'] is None else x['number']}{'+' if x['or_more'] else ''} {REASON[x['verdict'][1]]}" for x in found))
                good, ask = ([x['code'] for x in found if x['verdict'][0] == kind] for kind in ('yes', 'ask'))
                some = [x for x in found if (x['number'] or 0) > 0]
                biggest = max(some, key=lambda x: x['number'])['code'] if some else None  # max() keeps the first of equal ones: the nearer
                picks.append(' '.join(x or '-' for x in (*(good + [None, None])[:2], (ask + [None])[0], biggest)))
            out[f'{car:.2f} {metres}'] = (lines, picks)
    return out


def main():
    places = json.loads((ROOT / 'data' / 'places.json').read_text('utf-8'))['places']
    sha = lambda lines: hashlib.sha256('\n'.join(lines).encode()).hexdigest()
    out = {'made': 'by src/parity.py', 'at': c.DATA['times'][c.LIVE], 'places': places, 'near': {}, 'choose': {}, 'others': {}}
    for key, (lines, picks) in tell(places, c.LIVE).items():
        out['choose'][key] = picks
        out['near'][key] = lines if key == '2.00 400' else sha(lines)
    for time in OTHERS:
        said = tell(places, c.DATA['times'].index(time))
        reasons = collections.Counter(car_park.rsplit(' ', 1)[1] for line in said['2.00 400'][0] if line for car_park in line.split(','))
        out['others'][time] = {'reasons': dict(sorted(reasons.items())), **{key: [sha(lines), sha(picks)] for key, (lines, picks) in said.items()}}
    window = [i for i in range(c.LIVE + 1) if c.TIMES[i] >= c.FIRST_DAY]
    out['groups'] = {code: ''.join(LETTER[c.GROUPS[code, i]] for i in window) for code in c.CARS}
    out['cap_99'] = sorted(c.CAP_99)
    out['since'] = {}
    for code in c.CARS:
        runs = c.runs(code)
        if runs:
            before = runs[-2] if len(runs) > 1 else [None] * 4
            out['since'][code] = [runs[-1][0], runs[-1][1], runs[-1][3], before[0], before[2]]
    text = json.dumps(out, ensure_ascii=False, separators=(',', ':'))
    (ROOT / 'tests' / 'parity.json').write_text(text + '\n', 'utf-8', newline='\n')
    print('tests/parity.json', len(text))


if __name__ == '__main__':
    main()
