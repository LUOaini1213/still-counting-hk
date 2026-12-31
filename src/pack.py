"""Puts the official readings of raw/ into one small file that can go with the programs: data/readings.json.
So anybody can repeat src/count.py without asking the archive again. Also makes data/places.json from an open list of schools.

data/readings.json
  times      Hong Kong time of each reading (the archive's 15-minute step, or the minute of the live one, which stands last)
  car_parks  code: name, place, height limit in metres (null = none listed)
  show       code: what the reading shows for private cars by the hour, one entry for each time:
             a number = "actual number", null = car park not in the reading or no hourly entry for private cars, "-1" = "no data
             provided by the car park operator", "C" = closed, "B" = only yes or no, without a number,
             "?" = a kind that the data specification does not name
  age        code: minutes between the operator's update time and the time of the reading, null = no entry

Usage: python -X utf8 src/pack.py readings
       python -X utf8 src/pack.py places FILE    FILE = SCH_LOC_EDB.json of the Education Bureau (DATA.GOV.HK)"""
import datetime as dt
import json
import pathlib
import random
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
RAW = ROOT / 'raw'
NAME = '%Y%m%d-%H%M'
STAMP = '%Y-%m-%d %H:%M:%S'
PLACES = 1000
SEED = 2026


def read(path):
    return json.loads(path.read_bytes().decode('utf-8-sig'))


OTHER_VEHICLES = ('貨車', '貨櫃', '巴士', '上落貨', '卸貨')


def height(car_park):
    """The height limit for a car or a small van in metres, or None when none is listed.

    For many car parks the field says 0 and the limit stands in the text beside it. The text can hold several limits. Then the ones that
    name 私家車 (private cars) count; without them the ones for floors or the entrance. Of two such limits we take the lower one, so a car
    park with a higher ground floor can still count as too low. Limits for lorries, buses and loading bays do not count."""
    if car_park.get('height'):
        return float(car_park['height'])
    text = car_park.get('remark_tc') or ''
    found = re.match(r'高度限制[:\uff1a] *(?:高度限制)? *(\d(?:\.\d+)?)', text)
    if found:
        return float(found[1])
    text = re.sub(r'<[^>]+>', '\n', text)
    limits = [(float(a), about) for a, about in re.findall(r'(\d(?:\.\d+)?) *米? *[(（]([^\n]*)', text) if '適用於' in about]
    cars = [a for a, about in limits if '私家車' in about]
    floors = [a for a, about in limits if not any(word in about for word in OTHER_VEHICLES)]
    return min(cars or floors, default=None)


def entries(reading):
    """code: (what it shows, update time) for private cars by the hour."""
    out = {}
    for car_park in reading['car_park']:
        for kind in car_park['vehicle_type']:
            for service in kind['service_category']:
                if kind['type'] != 'P' or service['category'] != 'HOURLY':
                    continue
                if car_park['park_id'] in out:
                    raise ValueError(f"two entries for {car_park['park_id']}")
                number = service['vacancy']
                shows = {'A': number if number >= 0 else '-1', 'B': 'B', 'C': 'C'}.get(service['vacancy_type'], '?')
                out[car_park['park_id']] = (shows, service['lastupdate'])
    return out


def light_goods(reading):
    """How many car parks say something about light goods vehicles by the hour, and how many of them give a number."""
    shown = [s for c in reading['car_park'] for k in c['vehicle_type'] if k['type'] == 'L' for s in k['service_category'] if s['category'] == 'HOURLY']
    return {'car_parks_with_an_entry': len(shown), 'with_a_number': sum(s['vacancy_type'] == 'A' and s['vacancy'] >= 0 for s in shown)}


def pack_readings():
    files = sorted((RAW / 'past').glob('*.json')) + sorted((RAW / 'live').glob('*.json'))[-1:]
    times = [dt.datetime.strptime(f.stem, NAME) for f in files]
    if times != sorted(set(times)):
        raise ValueError('the live reading must be the last one')
    read_all = [entries(read(f)) for f in files]
    info = {c['park_id']: c for c in read(RAW / 'info.json')['car_park']}
    show, age = {}, {}
    for code in info:
        show[code] = [r[code][0] if code in r else None for r in read_all]
        age[code] = [None if code not in r or not r[code][1] else round((t - dt.datetime.strptime(r[code][1], STAMP)).total_seconds() / 60)
                     for t, r in zip(times, read_all)]
    out = {
        'source': 'Transport Department, DATA.GOV.HK, dataset "Parking vacancy data": https://resource.data.one.gov.hk/td/carpark/vacancy_all.json and '
                  'basic_info_all.json; past readings from the historical archive of DATA.GOV.HK',
        'live_reading': files[-1].stem,
        'light_goods_vehicles_in_the_live_reading': light_goods(read(files[-1])),
        'limits_that_stand_only_in_the_text': sum(height(c) is not None and not c.get('height') for c in info.values()),
        'times': [t.isoformat(timespec='minutes') for t in times],
        'car_parks': {code: {'name_tc': c['name_tc'], 'name_en': c['name_en'], 'district_tc': c['district_tc'], 'lat': c['latitude'], 'lon': c['longitude'], 'height': height(c)}
                      for code, c in info.items()},
        'show': show, 'age': age,
    }
    save('readings', out)
    print(len(times), 'readings', len(info), 'car parks')


def pack_places(path):
    """1,000 of the places in the list, drawn once with a fixed seed. Schools at the same spot (about 10 m) count once. No names are kept."""
    spots = sorted({(round(float(s['LATITUDE']), 4), round(float(s['LONGITUDE']), 4)) for s in read(pathlib.Path(path))})
    drawn = sorted(random.Random(SEED).sample(spots, PLACES))
    save('places', {
        'source': 'Education Bureau, DATA.GOV.HK, dataset "School location and information" (SCH_LOC_EDB.json), read on 25 December 2026',
        'about': f'{PLACES} of the {len(spots)} different spots of schools and kindergartens in Hong Kong, drawn with seed {SEED}. They stand for places where people live and drivers stop.',
        'spots_in_list': len(spots), 'places': drawn})
    print(len(spots), 'spots,', len(drawn), 'drawn')


def save(name, data):
    (ROOT / 'data').mkdir(exist_ok=True)
    (ROOT / 'data' / f'{name}.json').write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')), 'utf-8', newline='\n')


if __name__ == '__main__':
    pack_readings() if sys.argv[1] == 'readings' else pack_places(sys.argv[2])
