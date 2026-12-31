"""Makes the data files of the page (site/data/) from the files of this project. The page itself needs no server.

    python -X utf8 src/pack_site.py                 record.json, saved.json, carparks.json, facts.json
    python -X utf8 src/pack_site.py schools FILE    schools.json. FILE = SCH_LOC_EDB.json of the Education Bureau (DATA.GOV.HK)
    python -X utf8 src/pack_site.py refresh         asks the official archive for the six-hour readings that came after record.json,
                                                    and drops the ones older than 28 days. It needs nothing but site/data/record.json

record.json: {times: [Hong Kong time, ...], cp: {code: {n: "31*95 30 -*2", p: [...]}}}
  n  what the readings of the last 28 days show, in the order of `times`. "31*95" = 95 times 31, "-" = no number
  p  what the readings before them say, in short. The rules need no more of them:
     [highest number, 1 if another number came after the first time of the highest one, how often 99,
      last number, since when, in how many readings, the number before it, the last time of that one]
saved.json: the same up to the reading of 25 December 2026, 14:34, and that reading itself. The tests compare the page with src/near.py there."""
import datetime as dt
import itertools
import json
import pathlib
import re
import sys

import pack

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / 'site' / 'data'
DAYS = dt.timedelta(days=28)
STEP = dt.timedelta(hours=6)
MINUTE = '%Y-%m-%dT%H:%M'
HK = dt.timezone(dt.timedelta(hours=8))
SOURCE = ('Transport Department, DATA.GOV.HK, dataset "Parking vacancy data" (vacancy_all.json); past readings from the historical archive of DATA.GOV.HK. '
          'Private cars by the hour, actual numbers only.')


def save(name, data):
    OUT.mkdir(parents=True, exist_ok=True)
    text = json.dumps(data, ensure_ascii=False, separators=(',', ':'))
    (OUT / name).write_text(text + '\n', 'utf-8', newline='\n')
    print(name, len(text), 'characters')


# ---------------------------------------------------------------- the record of one car park

def squeeze(values):
    """[31, 31, None] -> "31*2 -" """
    out = []
    for value, same in itertools.groupby('-' if v is None else str(v) for v in values):
        many = len(list(same))
        out.append(value if many == 1 else f'{value}*{many}')
    return ' '.join(out)


def spread(text):
    out = []
    for part in text.split():
        value, _, many = part.partition('*')
        out += [None if value == '-' else int(value)] * int(many or 1)
    return out


def fold(past, value, time):
    """Put one more old reading into the short form of the readings before the window."""
    if value is None:
        return past
    if past is None:
        return [value, 0, int(value == 99), value, time, 1, None, None]
    high, left, times_99, last, since, many, before, before_at = past
    if value > high:
        high, left = value, 0
    elif value != high:
        left = 1
    if value == last:
        # `before_at` keeps the last time of the number before. The end of the present stretch is not kept: nothing needs it.
        return [high, left, times_99 + (value == 99), last, since, many + 1, before, before_at]
    return [high, left, times_99 + (value == 99), value, time, 1, last, None]


def pack_record(times, show, first):
    """The record from a list of times and {code: values}. Readings before `first` go into p."""
    cut = next(k for k, t in enumerate(times) if t >= first)
    cp = {}
    for code, values in show.items():
        past, last_seen = None, None
        for time, value in zip(times[:cut], values[:cut]):
            if value is None:
                continue
            changed = past is not None and value != past[3]
            past = fold(past, value, time)
            if changed:
                past[7] = last_seen
            last_seen = time
        entry = {}
        if any(v is not None for v in values[cut:]):
            entry['n'] = squeeze(values[cut:])
        if past:
            entry['p'] = past
            entry['e'] = last_seen  # the time of the last old reading with a number
        if entry:
            cp[code] = entry
    return {'times': times[cut:], 'cp': cp}


def drop_old(record, first):
    """Move the readings before `first` from n into p."""
    times = record['times']
    cut = next((k for k, t in enumerate(times) if t >= first), len(times))
    for entry in record['cp'].values():
        values = spread(entry.get('n', '')) or [None] * len(times)
        for time, value in zip(times[:cut], values[:cut]):
            if value is None:
                continue
            changed = entry.get('p') is not None and value != entry['p'][3]
            entry['p'] = fold(entry.get('p'), value, time)
            if changed:
                entry['p'][7] = entry['e']
            entry['e'] = time
        rest = values[cut:]
        entry.pop('n', None)
        if any(v is not None for v in rest):
            entry['n'] = squeeze(rest)
    record['times'] = times[cut:]


def add_reading(record, time, numbers):
    """Put one reading behind the others: numbers = {code: number}."""
    size = len(record['times'])
    record['times'].append(time)
    for code in {*record['cp'], *numbers}:
        entry = record['cp'].setdefault(code, {})
        values = spread(entry.get('n', '')) or [None] * size
        values.append(numbers.get(code))
        entry.pop('n', None)
        if any(v is not None for v in values):
            entry['n'] = squeeze(values)


# ---------------------------------------------------------------- the files

def make():
    data = json.loads((ROOT / 'data' / 'readings.json').read_text('utf-8'))
    show = {code: [v if isinstance(v, int) else None for v in values] for code, values in data['show'].items()}
    times, live = data['times'], len(data['times']) - 1
    first = (dt.datetime.fromisoformat(times[live]) - DAYS).strftime(MINUTE)[:10]  # the whole first day, as in src/count.py
    past = pack_record(times[:live], {code: values[:live] for code, values in show.items()}, first)
    save('record.json', {'source': SOURCE, **past})

    raw = pack.entries(pack.read(ROOT / 'raw' / 'live' / f"{data['live_reading']}.json"))
    reading = {}
    for code, (shown, updated) in raw.items():
        reading[code] = [shown, updated or None]
    save('saved.json', {'source': SOURCE, 'at': times[live], **past, 'reading': reading,
                        'reading_columns': ['what it shows: a number, "-1" = no data, "B" = only yes or no, "C" = closed', 'update time']})

    info = pack.read(ROOT / 'raw' / 'info.json')['car_park']
    save('carparks.json', {
        'source': 'Transport Department, DATA.GOV.HK, dataset "Parking vacancy data" (basic_info_all.json), read on 25 December 2026',
        'columns': ['name_tc', 'name_en', 'district_tc', 'district_en', 'latitude', 'longitude', 'height limit in metres or null'],
        'cp': {c['park_id']: [c['name_tc'], c['name_en'], c['district_tc'], c['district_en'], c['latitude'], c['longitude'], pack.height(c)] for c in info}})
    facts()


def facts():
    """The few counts that the page names. They come from results/hongkong.json."""
    result = json.loads((ROOT / 'results' / 'hongkong.json').read_text('utf-8'))
    now, driver, check = result['now'], result['driver']['now'], result['rule_check']
    save('facts.json', {
        'made': 'by src/pack_site.py from results/hongkong.json', 'at': now['time'], 'readings': result['readings']['all'], 'car_parks': now['car_parks'], 'with_a_number': now['number']['count'],
        'still': now['groups']['still'], 'still_of': now['numbers_above_0_outside_the_two_caps'],
        'places': driver['places_with_a_pick'], 'biggest_fails': driver['pick_still_or_too_low_or_tight_or_old']['count'],
        'biggest_too_low': driver['pick_too_low']['count'] + driver['pick_limit_exactly_2_m']['count'], 'biggest_old': driver['pick_old_update_time']['count'], 'biggest_still': driver['pick_still']['count'],
        'biggest_at_a_cap': driver['pick_at_a_cap']['count'], 'height_listed': result['heights']['listed']['count'],
        'still_same_next_day': check['still']['same_one_day_later'], 'moving_same_next_day': check['moves_above_0_outside_the_caps']['same_one_day_later'], 'days': check['days']})


SMALL = {'and', 'of', 'the', 'in', 'for', 'at', 'on', 'by', 'to'}


def title_case(text):
    """The list writes the English names in capitals."""
    return re.sub(r"[A-Za-z]+(?:'[A-Za-z]+)?", lambda word: word[0].lower() if word[0].lower() in SMALL and word.start() else word[0].capitalize(), text)


def schools(path):
    """Every school and kindergarten with its place: a name to search for without asking anybody."""
    seen = {}
    for one in pack.read(pathlib.Path(path)):
        lat, lon = round(float(one['LATITUDE']), 5), round(float(one['LONGITUDE']), 5)
        name = one['中文名稱'].strip()
        if not name or name == 'N.A.':
            name = title_case(one['ENGLISH NAME'].strip())
        seen.setdefault((name, round(lat, 4), round(lon, 4)), [name, title_case(one['ENGLISH NAME'].strip()), one['分區'].strip(), title_case(one['DISTRICT'].strip()), lat, lon])
    save('schools.json', {'source': 'Education Bureau, DATA.GOV.HK, dataset "School location and information" (SCH_LOC_EDB.json), read on 25 December 2026',
                          'columns': ['name_tc', 'name_en', 'district_tc', 'district_en', 'latitude', 'longitude'], 'places': sorted(seen.values())})
    print(len(seen), 'schools')


def refresh():
    import fetch
    file = OUT / 'record.json'
    record = json.loads(file.read_text('utf-8'))
    now = dt.datetime.now(HK).replace(tzinfo=None)
    at = dt.datetime.fromisoformat(record['times'][-1])
    at = at.replace(hour=at.hour // 6 * 6, minute=0) + STEP
    at = max(at, (now - DAYS).replace(hour=0, minute=0, second=0, microsecond=0))
    added = 0
    while at <= now - dt.timedelta(minutes=10):
        body = fetch.ask(fetch.ARCHIVE.format(fetch.urllib.parse.quote(fetch.FEED, safe=''), at.strftime(fetch.NAME)))
        if body:
            shown = pack.entries(json.loads(body.decode('utf-8-sig')))
            add_reading(record, at.strftime(MINUTE), {code: value for code, (value, _) in shown.items() if isinstance(value, int)})
            added += 1
        fetch.time.sleep(1.1)
        at += STEP
    drop_old(record, (now - DAYS).strftime(MINUTE)[:10])
    save('record.json', record)
    print(added, 'readings added, the last one is', record['times'][-1])


if __name__ == '__main__':
    mode = sys.argv[1] if len(sys.argv) > 1 else 'make'
    {'make': make, 'refresh': refresh, 'schools': lambda: schools(sys.argv[2])}[mode]()
