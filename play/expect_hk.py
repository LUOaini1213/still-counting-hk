"""What the Python rules (src/count.py, src/near.py) say at the places of the cases, without the page. No package needed.

    python -X utf8 play/expect_hk.py [CASE ...]

For each place in a condition `plan`, `place` or `place_or_stop` of cases_hk.json it prints the car parks of the official list in walking distance at the saved
moment, 25 December 2026, 14:34, and compares the nearest one that passes with the condition. The page has these rules once more in site/js/rules.js, so this is
a second way to the same result. For `place_or_stop` the car park only has to pass, because there the driver chooses. It ends with the number of differences."""
import json
import pathlib
import sys

HERE = pathlib.Path(__file__).resolve().parent
sys.dont_write_bytecode = True
sys.path.insert(0, str(HERE.parent / 'src'))
import count as c  # noqa: E402
import near  # noqa: E402

PLACES = {name + ('站' if kind == 'station' else ''): (lat, lon) for kind, name, _, _, _, lat, lon in json.loads((HERE.parent / 'site' / 'data' / 'places.json').read_text('utf-8'))['places']}


def around(place, car, walk):
    return [(code, round(metres), *near.verdict(code, car=car)) for metres, code in c.neighbours([PLACES[place]], walk)[0]]


def main(wanted):
    checked = wrong = 0
    for case in json.loads((HERE / 'cases_hk.json').read_text('utf-8'))['cases']:
        for rule in case['conditions']:
            stops = [(place, go) for _, place, go in rule['stops']] if rule['rule'] == 'plan' else [(rule['place'], rule['go'])] if rule['rule'] in ('place', 'place_or_stop') else []
            if wanted and case['id'] not in wanted:
                continue
            for place, go in stops:
                car, walk = rule.get('car_m', c.VAN_M), rule.get('walk_m', c.NEAR_M)
                found = around(place, car, walk)
                passed = [code for code, _, verdict, _ in found if verdict == 'yes']
                good = go in passed if rule['rule'] == 'place_or_stop' else go == (passed[0] if passed else None)
                checked, wrong = checked + 1, wrong + (not good)
                print(f"{'ok   ' if good else 'WRONG'} {case['id']:4} {place}, {car:.2f} m, {walk} m: {c.CARS[go]['name_tc'] if go else 'nothing passes'}")
                for code, metres, _, why in found if wanted else []:
                    print(f"          {metres:>4} m  {c.CARS[code]['name_tc']}  {'no number' if c.number(code, c.LIVE) is None else c.number(code, c.LIVE)}{' or more' if c.number(code, c.LIVE) is not None and c.is_cap(code, c.LIVE) else ''}  limit {c.CARS[code]['height'] or 'not listed'}  {why}")
    print(f'{checked} places, {wrong} differences')
    return wrong


if __name__ == '__main__':
    sys.exit(min(main(sys.argv[1:]), 99))
