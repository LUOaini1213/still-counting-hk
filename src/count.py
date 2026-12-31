"""Counts how many live parking numbers in Hong Kong stand still, and what that means for a driver. Writes results/hongkong.json.

To repeat the count (Python 3.10 or newer, no package needed): python -X utf8 src/count.py
It reads only data/readings.json, data/places.json and, for the places that the page knows by name, site/data/places.json. To make these two files again, first ask the official archive:
  python -X utf8 src/fetch.py single   and   python -X utf8 src/fetch.py grid      (118 readings, about four minutes)
  python -X utf8 src/fetch.py live                                                 (your own live reading: it takes the place of ours)
  python -X utf8 src/pack.py readings

THE RULE. A number stands still at a moment when it is the same as in our readings of the 24 hours before (one every six hours, the
first at least 24 hours back, at most one of the four may be missing). Then we look for the simple reasons and put these numbers apart:
  cap_30   all car parks of one operator (code tdc14) never show more than 30: "30" can mean "30 or more"
  cap_99   car parks whose highest number ever is 99, shown in ten readings or more: "99" can mean "99 or more"
  own_top  the number is the highest one we ever saw at this car park, and it went away from it and came back: all spaces free, or a cap
  still    the rest
We know only that the readings are equal. We do not know why, and we cannot see the car parks."""
import collections
import datetime as dt
import json
import math
import pathlib
import re
import statistics

ROOT = pathlib.Path(__file__).resolve().parent.parent
HOUR = dt.timedelta(hours=1)
STILL = 24 * HOUR
CAP_30_OPERATOR = 'tdc14p'
FRESH_MINUTES = 60
NEAR_M = 400
WIDER_M = 800  # where the page looks next when nothing passes nearby, the farthest that it looks
VAN_M = 2.0
SPARE_M = 0.05  # the same room above the roof as in Still Counting
FIRST_DAY = dt.datetime(2026, 11, 27)  # 28 days before the live reading
APART = ('cap_30', 'cap_99', 'own_top')

DATA = json.loads((ROOT / 'data' / 'readings.json').read_text('utf-8'))
TIMES = [dt.datetime.fromisoformat(t) for t in DATA['times']]
CARS, SHOW, AGE = DATA['car_parks'], DATA['show'], DATA['age']
LIVE = len(TIMES) - 1
AT = {t: i for i, t in enumerate(TIMES)}


def share(count, of):
    return {'count': count, 'of': of, 'percent': round(100 * count / of, 1) if of else None}


def number(code, i):
    """The actual number at reading i, or None."""
    value = SHOW[code][i]
    return value if isinstance(value, int) else None


def numbers(code, first=0, last=LIVE):
    return [(i, SHOW[code][i]) for i in range(first, last + 1) if isinstance(SHOW[code][i], int)]


CAP_99 = {code for code in CARS if (n := [v for _, v in numbers(code)]) and max(n) == 99 and n.count(99) >= 10}


def stands(code, i):
    """True: the same number for 24 hours or longer. False: another number in this time. None: too few readings to say."""
    now = number(code, i)
    if now is None:
        return None
    day = [j for j in range(i) if TIMES[i] - TIMES[j] <= STILL]
    before = [j for j in range(i) if STILL <= TIMES[i] - TIMES[j] <= STILL + 6 * HOUR]
    if not before:
        return None
    window = sorted({before[-1], *day})
    seen = [number(code, j) for j in window]
    if any(n is not None and n != now for n in seen):
        return False
    return True if seen[0] is not None and sum(n is None for n in seen) <= 1 and len(seen) >= 4 else None


def group(code, i):
    """What the number of a car park does at reading i. Uses only readings up to i, except for the two caps."""
    now = number(code, i)
    if now is None:
        return 'no_number'
    same = stands(code, i)
    if same is None:
        return 'not_compared'
    if not same:
        return 'moves'
    if now == 0:
        return 'zero'
    if code.startswith(CAP_30_OPERATOR) and now == 30:
        return 'cap_30'
    if code in CAP_99 and now == 99:
        return 'cap_99'
    line = [v for _, v in numbers(code, 0, i)]
    away = max(j for j, v in enumerate(line) if v != now) if any(v != now for v in line) else None
    if now == max(line) and away is not None and now in line[:away]:
        return 'own_top'
    return 'still'


GROUPS = {(code, i): group(code, i) for i in range(LIVE + 1) if TIMES[i] >= FIRST_DAY for code in CARS}


def fresh(code, i):
    return AGE[code][i] is not None and AGE[code][i] <= FRESH_MINUTES


def runs(code):
    """[number, first time, last time, readings] for each stretch of equal numbers. Readings without a number do not end a stretch."""
    out = []
    for i, v in numbers(code):
        if out and out[-1][0] == v:
            out[-1][2] = DATA['times'][i]
            out[-1][3] += 1
        else:
            out.append([v, DATA['times'][i], DATA['times'][i], 1])
    return out


def row(code, i=LIVE):
    last = runs(code)[-1]
    before = runs(code)[-2] if len(runs(code)) > 1 else None
    seen = [v for _, v in numbers(code)]
    ages = [AGE[code][j] for j in range(LIVE + 1) if TIMES[j] >= FIRST_DAY and AGE[code][j] is not None]
    return {
        'code': code, 'name_tc': CARS[code]['name_tc'], 'name_en': CARS[code]['name_en'], 'district_tc': CARS[code]['district_tc'],
        'number': last[0], 'same_since': last[1], 'readings_since_then': last[3],
        'days_at_least': round((TIMES[LIVE] - dt.datetime.fromisoformat(last[1])) / dt.timedelta(days=1), 1),
        'last_other_number': before and {'number': before[0], 'at': before[2]},
        'highest_ever': max(seen), 'readings_with_a_number': len(seen), 'height_limit': CARS[code]['height'],
        'age_of_update_time_minutes_last_28_days': {'middle': round(statistics.median(ages)), 'highest': max(ages)},
    }


# ---------------------------------------------------------------- what the feed shows now

def snapshot(i):
    shows = collections.Counter('number' if isinstance(SHOW[c][i], int) else {None: 'no_entry_for_cars', '-1': 'minus_1', 'C': 'closed', 'B': 'only_yes_or_no', '?': 'other'}[SHOW[c][i]] for c in CARS)
    given = [c for c in CARS if number(c, i) is not None]
    above = [c for c in given if number(c, i) > 0]
    at = {g: [c for c in given if GROUPS[c, i] == g] for g in ('moves', 'not_compared', 'zero', *APART, 'still')}
    same = [c for g in (*APART, 'still') for c in at[g]]
    free = [c for c in above if not capped(c)]
    return {
        'time': DATA['times'][i],
        'car_parks': len(CARS),
        'what_they_show': dict(shows),
        'number': share(len(given), len(CARS)),
        'number_above_0': len(above),
        'no_number_for_cars': share(len(CARS) - len(given), len(CARS)),
        'number_with_an_update_time_of_the_last_hour': share(sum(fresh(c, i) for c in given), len(given)),
        'groups': {g: len(v) for g, v in at.items()},
        'same_above_0_for_24_hours': share(len(same), len(above)),
        'of_these_with_an_update_time_of_the_last_hour': share(sum(fresh(c, i) for c in same), len(same)),
        'of_these_explained_by_the_two_caps': share(len(at['cap_30']) + len(at['cap_99']), len(same)),
        'numbers_above_0_outside_the_two_caps': len(free),
        'still_outside_the_two_caps_and_not_at_its_own_top': share(len(at['still']), len(free)),
        'still_and_fresh': share(sum(fresh(c, i) for c in at['still']), len(at['still'])),
        'still_with_an_update_time_of_the_last_5_minutes': share(sum((AGE[c][i] if AGE[c][i] is not None else 99) <= 5 for c in at['still']), len(at['still'])),
        'still_with_a_number_of_10_or_more': sum(number(c, i) >= 10 for c in at['still']),
        'still_below_a_number_it_showed_before': sum(number(c, i) < max(v for _, v in numbers(c, 0, i)) for c in at['still']),
        'zero_for_24_hours': share(len(at['zero']), sum(number(c, i) == 0 for c in given)),
        'at_a_cap_now': share(sum(is_cap(c, i) for c in above), len(above)),
    }


def capped(code):
    """Belongs to one of the two groups that show at most 30 or 99."""
    return code.startswith(CAP_30_OPERATOR) or code in CAP_99


def is_cap(code, i):
    n = number(code, i)
    return (code.startswith(CAP_30_OPERATOR) and n == 30) or (code in CAP_99 and n == 99)


# ---------------------------------------------------------------- the two caps

def caps():
    out = {}
    thirty = [c for c in CARS if c.startswith(CAP_30_OPERATOR)]
    for name, codes, cap in (('cap_30', thirty, 30), ('cap_99', sorted(CAP_99), 99)):
        seen = {c: [v for _, v in numbers(c)] for c in codes}
        every = [v for s in seen.values() for v in s]
        lived = [c for c in codes if seen[c]]
        out[name] = {
            'car_parks_with_a_number': len(lived), 'numbers_read': len(every), 'highest': max(every), 'at_the_cap': share(every.count(cap), len(every)),
            'car_parks_never_below_the_cap': sum(min(seen[c]) == cap for c in lived),
            'since': min(DATA['times'][i] for c in lived for i, _ in numbers(c)),
        }
    out['cap_30']['how_found'] = 'One operator (the part of the code before the "p" is the operator, by the data specification). Until December 2025 its car parks showed only yes or no.'
    out['cap_99']['how_found'] = 'Different operator codes, mostly large malls. The highest number is exactly 99 at each. No text of the feed says so: it is our reading of the numbers.'
    out['cap_99']['car_parks'] = [{'code': c, 'name_tc': CARS[c]['name_tc'], 'name_en': CARS[c]['name_en'], 'times_99': sum(v == 99 for _, v in numbers(c)), 'readings': len(numbers(c))} for c in sorted(CAP_99)]
    return out


# ---------------------------------------------------------------- does the rule hold on past days?

def rule_check():
    """Each day at 12:00: what does the number do in the next 24 hours?"""
    days = [t for t in TIMES if t.hour == 12 and dt.datetime(2026, 12, 3) <= t <= dt.datetime(2026, 12, 24, 12)]
    out = {}
    for name, wanted in (('still', ('still',)), ('own_top', ('own_top',)), ('cap_30', ('cap_30',)), ('cap_99', ('cap_99',)), ('zero', ('zero',)), ('moves', ('moves',)), ('moves_above_0_outside_the_caps', ('moves',))):
        same_next, same_all, cases, codes, missing = 0, 0, 0, set(), 0
        for t in days:
            i, later = AT[t], [AT[t + k * 6 * HOUR] for k in (1, 2, 3, 4)]
            for c in CARS:
                if GROUPS[c, i] not in wanted or (name.startswith('moves_') and (number(c, i) == 0 or capped(c))):
                    continue
                if number(c, later[-1]) is None:
                    missing += 1
                    continue
                cases += 1
                codes.add(c)
                same_next += number(c, later[-1]) == number(c, i)
                same_all += all(number(c, j) in (None, number(c, i)) for j in later)
        out[name] = {'same_one_day_later': share(same_next, cases), 'same_in_all_four_readings_of_the_next_day': share(same_all, cases),
                     'different_car_parks': len(codes), 'left_out_because_no_number_a_day_later': missing}
    outside = {t: sum((number(c, AT[t]) or 0) > 0 and not capped(c) for c in CARS) for t in days}
    shares = [100 * sum(GROUPS[c, AT[t]] == 'still' for c in CARS) / outside[t] for t in days]
    start = AT[days[0]]
    first = [c for c in CARS if GROUPS[c, start] == 'still']
    ended = [c for c in first if any(v != number(c, start) for _, v in numbers(c, start))]
    ever = {c for (c, i), g in GROUPS.items() if g == 'still'}
    again = [c for c in ever if any(GROUPS[c, i] == 'still' and any(v != number(c, i) for _, v in numbers(c, i)) for i in range(LIVE + 1) if TIMES[i] >= FIRST_DAY)]
    return {
        'question': 'If the rule names a number at 12:00, is it the same 24 hours later?', 'days': len(days), 'from': days[0].isoformat(timespec='minutes'), 'to': days[-1].isoformat(timespec='minutes'),
        'note': 'One case = one car park on one day, so the same car park comes back on many days.',
        **out,
        'move_again': {
            'still_on_the_first_day': len(first), 'another_number_since_then': len(ended), 'days_watched': round((TIMES[LIVE] - TIMES[start]) / dt.timedelta(days=1), 1),
            'car_parks_that_stood_still_at_any_reading_of_the_28_days': len(ever), 'another_number_later': len(again),
        },
        'beside_the_grid': beside_the_grid(),
        'still_per_day': [[t.date().isoformat(), sum(GROUPS[c, AT[t]] == 'still' for c in CARS), sum(GROUPS[c, AT[t]] in APART for c in CARS), sum((number(c, AT[t]) or 0) > 0 for c in CARS), outside[t]] for t in days],
        'still_per_day_columns': ['day', 'still', 'own top or cap', 'numbers above 0', 'numbers above 0 outside the two caps'],
        'still_per_day_percent_outside_the_two_caps': {k: round(f(shares), 1) for k, f in (('lowest', min), ('middle', statistics.median), ('highest', max))},
    }


def beside_the_grid():
    """Three readings at 03:00 and 15:00. Did the numbers that stood still three hours before show the same number then?"""
    out = {}
    for name in ('still', 'moves'):
        same, cases = 0, 0
        for t in (dt.datetime(2026, 12, 11, 15), dt.datetime(2026, 12, 18, 3), dt.datetime(2026, 12, 18, 15)):
            for c in CARS:
                before, now = number(c, AT[t - 3 * HOUR]), number(c, AT[t])
                if GROUPS[c, AT[t - 3 * HOUR]] == name and now is not None and before > 0 and not capped(c):
                    cases += 1
                    same += now == before
        out[name] = share(same, cases)
    return out


# ---------------------------------------------------------------- what a driver meets

def metres(a, b):
    lat1, lon1, lat2, lon2 = map(math.radians, (*a, *b))
    h = math.sin((lat2 - lat1) / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin((lon2 - lon1) / 2) ** 2
    return 2 * 6371008.8 * math.asin(math.sqrt(h))


def neighbours(places, within=NEAR_M):
    return [sorted((d, c) for c, x in CARS.items() if (d := metres(p, (x['lat'], x['lon']))) <= within) for p in places]


REASONS = ('still', 'too_low', 'old_update_time', 'at_a_cap', 'no_height_listed', 'own_top_for_24_hours', 'not_compared', 'nothing_found')


def picks(near, i, codes=None):
    """For each place the car park with the biggest number above 0 within 400 m (of two equal ones the nearer one), and what we know about it."""
    count = collections.Counter()
    for around in near:
        if not around:
            count['no_car_park_of_the_feed'] += 1
            continue
        count['car_park_near'] += 1
        numbered = [(number(c, i), -d, c) for d, c in around if (number(c, i) or 0) > 0]
        if len({c for _, c in around}) > 1:
            count['two_or_more_near'] += 1
        if not numbered:
            count['none_shows_a_number_above_0'] += 1
            count['nobody_gives_a_number' if all(number(c, i) is None for _, c in around) else 'some_say_0'] += 1
            continue
        count['pick'] += 1
        pick = max(numbered)[2]
        g, limit = GROUPS[pick, i], CARS[pick]['height']
        low = limit is not None and limit < VAN_M
        tight = limit is not None and VAN_M <= limit < VAN_M + SPARE_M
        count['pick_still'] += g == 'still'
        count['pick_own_top_for_24_hours'] += g == 'own_top'
        count['pick_at_a_cap'] += is_cap(pick, i)
        count['pick_at_a_cap_for_24_hours'] += g in ('cap_30', 'cap_99')
        count['pick_too_low'] += low
        count['pick_limit_exactly_2_m'] += tight
        count['pick_no_height_listed'] += limit is None
        count['pick_old_update_time'] += not fresh(pick, i)
        count['pick_not_compared'] += g == 'not_compared'
        trap = g == 'still' or low or tight or not fresh(pick, i)
        count['pick_still_or_below_2_m_or_old'] += g == 'still' or low or not fresh(pick, i)  # a limit of exactly 2.00 m counts as passing here
        count['pick_still_or_too_low_or_tight_or_old'] += trap
        count['pick_with_none_of_all_these'] += not (trap or g in ('own_top', 'not_compared') or is_cap(pick, i) or limit is None)
        found = (g == 'still', low or tight, not fresh(pick, i), is_cap(pick, i), limit is None, g == 'own_top', g == 'not_compared', True)
        count['first_' + REASONS[found.index(True)]] += 1
        if codes is not None and g == 'still':
            codes[pick] += 1
        if trap:
            others = [passes(c, i) for d, c in around if c != pick]
            count['then_another_one_passes'] += 'yes' in others
            count['then_another_one_passes_but_lists_no_height_limit'] += 'yes' not in others and 'no limit listed' in others
        # A cap hides the order: with a "30 or more" near, nobody can say which car park has the most free spaces.
        count['order_unknown_because_of_a_cap'] += len(numbered) > 1 and any(is_cap(c, i) for *_, c in numbered)
        count['pick_from_two_or_more_numbers'] += len(numbered) > 1
    return count


def passes(code, i):
    """The checks of Still Counting, as far as the Hong Kong data allow: a fresh number of 5 or more that is not still, and a limit the van can pass."""
    if not ((number(code, i) or 0) >= 5 and fresh(code, i) and GROUPS[code, i] in ('moves', *APART)):
        return 'no'
    limit = CARS[code]['height']
    return 'no limit listed' if limit is None else 'yes' if limit >= VAN_M + SPARE_M else 'no'


def next_step(places, i=LIVE):
    """The biggest number does not pass: what does the page offer then? Each place stands in one group only, the first one that fits. Straight lines."""
    count = collections.Counter()
    for around, wider in zip(neighbours(places), neighbours(places, WIDER_M)):
        numbered = [(number(c, i), -d, c) for d, c in around if (number(c, i) or 0) > 0]
        if not numbered:
            continue
        pick = max(numbered)[2]
        limit = CARS[pick]['height']
        if GROUPS[pick, i] != 'still' and fresh(pick, i) and (limit is None or limit >= VAN_M + SPARE_M):
            continue
        near, far = ([passes(c, i) for _, c in some if c != pick] for some in (around, wider))
        count['another_one_within_400_m_passes' if 'yes' in near else 'another_one_within_800_m_passes' if 'yes' in far else 'only_one_without_a_listed_limit_within_800_m' if 'no limit listed' in far else 'nothing_within_800_m'] += 1
    of = sum(count.values())
    keys = ('another_one_within_400_m_passes', 'another_one_within_800_m_passes', 'only_one_without_a_listed_limit_within_800_m', 'nothing_within_800_m')
    return {'wider_m': WIDER_M, **{key: share(count[key], of) for key in keys}, 'another_one_passes_within_800_m': share(count[keys[0]] + count[keys[1]], of)}


def named_places(i=LIVE):
    """The MTR stations and the other places that the page knows by name: at how many does a car park pass, and where has the official list none?"""
    data = json.loads((ROOT / 'site' / 'data' / 'places.json').read_text('utf-8'))
    kind, lat, lon = (data['columns'].index(name) for name in ('kind', 'latitude', 'longitude'))
    out = {}
    for name in ('station', 'place'):
        near = neighbours([(one[lat], one[lon]) for one in data['places'] if one[kind] == name])
        out[name] = {'one_passes': share(sum(any(passes(c, i) == 'yes' for _, c in around) for around in near), len(near)), 'no_car_park_of_the_feed': share(sum(not around for around in near), len(near))}
    out['together'] = {key: share(sum(out[name][key]['count'] for name in ('station', 'place')), sum(out[name][key]['of'] for name in ('station', 'place'))) for key in ('one_passes', 'no_car_park_of_the_feed')}
    return {'about': 'The places of site/data/places.json: MTR stations, and about 120 places that we chose.', 'near_m': NEAR_M, 'van_m': VAN_M, 'time': DATA['times'][i], **out}


PICK_KEYS = ('pick_still', 'pick_own_top_for_24_hours', 'pick_at_a_cap', 'pick_at_a_cap_for_24_hours', 'pick_too_low', 'pick_limit_exactly_2_m', 'pick_no_height_listed', 'pick_old_update_time',
             'pick_not_compared', 'pick_still_or_too_low_or_tight_or_old', 'pick_still_or_below_2_m_or_old', 'pick_with_none_of_all_these', 'order_unknown_because_of_a_cap')


def driver(places, about):
    near = neighbours(places)
    moments = [i for i in range(LIVE) if dt.datetime(2026, 12, 3, 12) <= TIMES[i] and TIMES[i].hour % 6 == 0]
    codes = collections.Counter()
    now, past = picks(near, LIVE, codes), [picks(near, i) for i in moments]
    base = ('car_park_near', 'none_shows_a_number_above_0', 'nobody_gives_a_number', 'pick')

    def spread(key, of):
        values = [100 * p[key] / p[of] for p in past]
        return {'lowest': round(min(values), 1), 'middle': round(statistics.median(values), 1), 'highest': round(max(values), 1)}

    return {
        'places': about, 'near_m': NEAR_M, 'van_m': VAN_M,
        'now': {
            'time': DATA['times'][LIVE],
            'places_with_a_car_park_of_the_feed_near': share(now['car_park_near'], len(places)),
            'places_without': share(now['no_car_park_of_the_feed'], len(places)),
            'near_but_none_shows_a_number_above_0': share(now['none_shows_a_number_above_0'], now['car_park_near']),
            'near_and_nobody_gives_a_number': share(now['nobody_gives_a_number'], now['car_park_near']),
            'places_with_a_pick': now['pick'],
            **{k: share(now[k], now['pick']) for k in PICK_KEYS},
            'after_a_still_too_low_or_old_pick': {
                'another_one_within_400_m_passes_all_checks': share(now['then_another_one_passes'], now['pick_still_or_too_low_or_tight_or_old']),
                'another_one_passes_but_lists_no_height_limit': share(now['then_another_one_passes_but_lists_no_height_limit'], now['pick_still_or_too_low_or_tight_or_old']),
            },
            'each_pick_once_first_reason_that_applies': {r: now['first_' + r] for r in REASONS},
            'the_still_picks': [{'code': c, 'name_tc': CARS[c]['name_tc'], 'number': number(c, LIVE), 'places': n} for c, n in codes.most_common()],
        },
        'percent_in_past_readings': {
            'readings': len(moments), 'from': DATA['times'][moments[0]], 'to': DATA['times'][moments[-1]],
            'near_but_none_shows_a_number_above_0': spread('none_shows_a_number_above_0', 'car_park_near'),
            **{k: spread(k, 'pick') for k in PICK_KEYS},
        },
        'check': {k: now[k] for k in base},
    }


# ---------------------------------------------------------------- all together

def together():
    """Car parks outside the two caps that showed another number on 1 November and one and the same since the night of 2 November."""
    a, b = '2026-11-01T15:00', '2026-11-03T00:00'
    codes = [c for c in CARS if not capped(c) and len(r := runs(c)) > 1 and r[-1][1] == b and r[-2][2] == a and r[-1][3] >= 100]
    return {'other_number_at': a, 'same_since': b, 'readings_since_then': LIVE - AT[dt.datetime.fromisoformat(b)] + 1,
            'car_parks': [{'code': c, 'name_tc': CARS[c]['name_tc'], 'name_en': CARS[c]['name_en'], 'before': runs(c)[-2][0], 'since': runs(c)[-1][0]} for c in codes],
            'note': 'The code tdstt seems to stand for car parks on short-term tenancy sites. We do not know what happened between the two readings. A change of tenant or of the way of counting is possible.'}


def main():
    places = json.loads((ROOT / 'data' / 'places.json').read_text('utf-8'))
    still = sorted((c for c in CARS if GROUPS[c, LIVE] == 'still'), key=lambda c: runs(c)[-1][1])
    window = [i for i in range(LIVE + 1) if TIMES[i] >= FIRST_DAY]
    grid = [i for i in window if number('tdc14p4239', i) is not None]
    constant = [c for c in CARS if len(n := numbers(c, window[0])) >= 0.9 * len(window) and len({v for _, v in n}) == 1]
    limits = [CARS[c]['height'] for c in CARS]
    examples = ['tdstt11', 'tdc50p8', 'tdc74p13', 'tdstt72', 'tdc14p4239', 'tdc279p1', 'tdc6p14']
    result = {
        'made': 'by src/count.py from data/readings.json and data/places.json',
        'source': DATA['source'],
        'words': 'We know only that the readings are equal. We do not know why a number stands still, it may be right, and we cannot see the car parks.',
        'readings': {
            'all': len(TIMES), 'from_the_archive': len(TIMES) - 1, 'live': DATA['times'][LIVE], 'in_the_last_28_days': len(window), 'first': DATA['times'][0],
            'days_with_four_readings': sum(1 for d in {t.date() for t in TIMES} if sum(t.date() == d and t.hour % 6 == 0 and t.minute == 0 for t in TIMES) >= 4),
        },
        'now': snapshot(LIVE),
        'now_note': '25 December is a public holiday. The past days are in rule_check and in driver.',
        'caps': caps(),
        'still_now': [row(c) for c in still],
        'still_now_by_operator_code': {
            'codes': dict(collections.Counter(re.match('tdc?(stt|[0-9]*)', c)[0] for c in still).most_common()),
            'note': 'Car parks of one operator code can share one reason, so these are not separate cases. A code is no name: we blame nobody.',
        },
        'private_cars_only': {
            'light_goods_vehicles': DATA['light_goods_vehicles_in_the_live_reading'],
            'note': 'All counts here are numbers for private cars by the hour. By the Transport Department a van (客貨車) may use a space for private cars '
                    '(Audit Commission Hong Kong, Report No. 72, chapter 1, April 2019, note 1). A single car park can have its own rule. Other light goods vehicles need their own number.',
        },
        'own_top_now': [row(c) for c in CARS if GROUPS[c, LIVE] == 'own_top'],
        'changed_together': together(),
        'same_in_every_reading_of_28_days': {
            'rule': 'a number in at least 90 percent of the readings, and always the same one',
            'above_0_outside_the_two_caps': sum(numbers(c)[-1][1] > 0 and not capped(c) for c in constant),
            'at_a_cap': sum(is_cap(c, numbers(c)[-1][0]) for c in constant), 'zero': sum(numbers(c)[-1][1] == 0 for c in constant), 'readings': len(window),
        },
        'zero': {
            'never_above_0_in_28_days': sorted(CARS[c]['name_tc'] for c in constant if numbers(c)[-1][1] == 0),
            'note': 'By the data specification 0 means full. A car park can really be full for weeks.',
        },
        'no_number_in_28_days': share(sum(all(number(c, i) is None for i in window) for c in CARS), len(CARS)),
        'heights': {'listed': share(sum(h is not None for h in limits), len(limits)), 'below_2_00_m': sum(h is not None and h < 2 for h in limits), 'exactly_2_00_m': limits.count(2.0),
                    'note': f"For {DATA['limits_that_stand_only_in_the_text']} of them the field says 0 and the limit stands in the text beside it. src/pack.py reads both."},
        'rule_check': rule_check(),
        'driver': driver(places['places'], places['about'] + ' ' + places['source']),
        'next_step_after_a_biggest_number_that_fails': next_step(places['places']),
        'places_that_the_page_knows_by_name': named_places(),
        'driver_from_the_car_parks_themselves': driver([(c['lat'], c['lon']) for c in CARS.values()], 'the 566 car parks of the feed, each as a place where a driver stands'),
        'examples': [{**row(c), 'group_now': GROUPS[c, LIVE], 'all_numbers': runs(c)} for c in examples],
        'cannot_be_known': [
            'Why a number stands still, and whether it is right.',
            'How many spaces are free above a cap. A capped number that never leaves its cap may count well or may stand still: the feed cannot show the difference.',
            'How many spaces a car park has. The feed has no total, so we cannot see "all spaces free" and cannot judge small car parks.',
            'Whether the spaces are for visitors or for monthly users at this moment, and most opening hours.',
            'The height limit of the car parks that list none.',
            'What happened between two readings. They are six hours apart in December and weeks or months apart before.',
            'Car parks that do not take part in the feed.',
        ],
    }
    assert len(grid) == len(window)
    (ROOT / 'results').mkdir(exist_ok=True)
    (ROOT / 'results' / 'hongkong.json').write_text(json.dumps(result, ensure_ascii=False, indent=1) + '\n', 'utf-8', newline='\n')
    return result


if __name__ == '__main__':
    main()
    print('results/hongkong.json written')
