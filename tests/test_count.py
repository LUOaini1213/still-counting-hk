"""python -X utf8 tests/test_count.py   (no package needed). With raw/ present it also compares the packed file with the official readings."""
import datetime as dt
import json
import math
import pathlib
import sys
import unittest
from unittest import mock

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'src'))
import count  # noqa: E402
import near  # noqa: E402
import pack  # noqa: E402

RESULT = json.loads((ROOT / 'results' / 'hongkong.json').read_text('utf-8'))
START = dt.datetime(2026, 12, 1)


def line(values, code='x1p1'):
    """A small world with one car park and one reading every six hours."""
    return mock.patch.multiple(count, SHOW={code: list(values)}, TIMES=[START + k * dt.timedelta(hours=6) for k in range(len(values))], LIVE=len(values) - 1)


class TheRule(unittest.TestCase):
    def state(self, values, code='x1p1'):
        with line(values, code):
            return count.group(code, len(values) - 1)

    def test_five_equal_readings_are_24_hours(self):
        self.assertEqual(self.state([9, 7, 7, 7, 7, 7]), 'still')

    def test_four_equal_readings_are_not_enough(self):
        self.assertEqual(self.state([9, 7, 7, 7, 7]), 'moves')

    def test_one_missing_reading_is_allowed_two_are_not(self):
        self.assertEqual(self.state([7, 7, '-1', 7, 7]), 'still')
        self.assertEqual(self.state([7, '-1', '-1', 7, 7]), 'not_compared')

    def test_without_a_reading_a_day_ago_nothing_is_said(self):
        self.assertEqual(self.state(['-1', 7, 7, 7, 7]), 'not_compared')
        self.assertEqual(self.state([7, 7]), 'not_compared')

    def test_zero_is_its_own_group(self):
        self.assertEqual(self.state([0] * 5), 'zero')

    def test_own_top_needs_a_way_down_and_back(self):
        self.assertEqual(self.state([25, 20, 25, 25, 25, 25, 25]), 'own_top')
        self.assertEqual(self.state([20, 25, 25, 25, 25, 25]), 'still')
        self.assertEqual(self.state([30, 20, 25, 25, 25, 25, 25]), 'still')

    def test_30_is_a_cap_only_at_the_one_operator(self):
        self.assertEqual(self.state([30] * 5, 'tdc14p1'), 'cap_30')
        self.assertEqual(self.state([29] * 5, 'tdc14p1'), 'still')
        self.assertEqual(self.state([30] * 5, 'tdc10p1'), 'still')

    def test_no_number(self):
        for shows in ('-1', 'B', 'C', None):
            self.assertEqual(self.state([7, 7, 7, 7, shows]), 'no_number')


class TheHeight(unittest.TestCase):
    def test_field_and_text(self):
        self.assertEqual(pack.height({'height': 2.1, 'remark_tc': ''}), 2.1)
        self.assertEqual(pack.height({'height': 0, 'remark_tc': '高度限制: 高度限制2.45米\n私家車'}), 2.45)
        self.assertEqual(pack.height({'height': 0, 'remark_tc': '高度限制: 3.2 (此高度限制適用於私家車/客貨車)'}), 3.2)
        self.assertIsNone(pack.height({'height': 0, 'remark_tc': '高度限制: \n24小時'}))

    def test_several_limits_in_the_text(self):
        def limit(text):
            return pack.height({'height': 0, 'remark_tc': '高度限制: \n高度限制:<br>' + text})
        self.assertEqual(limit('2.1米 (適用於私家車/客貨車)<br>4.1米 (適用於貨櫃車)<br>'), 2.1)
        self.assertEqual(limit('4.7米 (適用於輕型貨車/旅遊巴士)<br> 2.2米 (適用於私家車)<br> 2.0米 (適用於自動泊車系統)'), 2.2)
        self.assertEqual(limit('3.9米 (適用於地下)<br>2.2米 (適用於1-2樓)'), 2.2)
        self.assertIsNone(limit('4米 (適用於貨車)<br><br>私家車：<br>每小時 $25'))
        self.assertIsNone(limit('4.2米 (適用於卸貨區)<br>'))


class OnePlace(unittest.TestCase):
    def test_the_case_of_the_slides(self):
        found = near.near(22.3124, 114.2275)
        self.assertEqual([(x['name'].replace(' ', ''), x['number'], x['metres'], x['verdict'][1]) for x in found], [
            ('翠屏北1號停車場', 30, 190, '限高沒有餘量'), ('鱷魚恤中心', 21, 199, '限高未列明'), ('apm停車場', 14, 242, '通過檢查'), ('泓富廣場停車場', 31, 269, '停住不動'),
            ('和樂邨A場', 2, 333, '少於5個'), ('翠屏南停車場', 30, 354, '限高沒有餘量'), ('裕民坊', 28, 354, '通過檢查')])

    def test_it_agrees_with_the_count(self):
        for code in count.CARS:
            self.assertEqual({'yes': 'yes', 'ask': 'no limit listed', 'no': 'no'}[near.verdict(code)[0]], count.passes(code, count.LIVE), code)


class TheResults(unittest.TestCase):
    def test_the_file_is_what_the_program_writes(self):
        self.assertEqual(json.loads(json.dumps(count.main(), ensure_ascii=False)), RESULT)

    def test_groups_add_up(self):
        now = RESULT['now']
        self.assertEqual(sum(now['groups'].values()), now['number']['count'])
        self.assertEqual(sum(now['what_they_show'].values()), now['car_parks'])
        self.assertEqual(len(RESULT['still_now']), now['groups']['still'])
        self.assertEqual(sum(RESULT['driver']['now']['each_pick_once_first_reason_that_applies'].values()), RESULT['driver']['now']['places_with_a_pick'])

    def test_a_second_way_to_count_the_picks(self):
        """Flat map instead of the globe, all pairs one by one."""
        i, places = count.LIVE, json.loads((ROOT / 'data' / 'places.json').read_text('utf-8'))['places']
        near = picks = capped = low = still = 0
        for lat, lon in places:
            best, some = None, False
            for code, car in count.CARS.items():
                d = math.hypot((car['lat'] - lat) * 111195, (car['lon'] - lon) * 111195 * math.cos(math.radians(lat)))
                if d > 400:
                    continue
                some, shown = True, count.SHOW[code][i]
                if isinstance(shown, int) and shown > 0 and (best is None or (shown, -d) > best[:2]):
                    best = (shown, -d, code)
            near += some
            if best:
                picks += 1
                last = [v for v in count.SHOW[best[2]][-6:]]
                still += len(set(last)) == 1 and best[0] not in (30, 99) and best[2] not in {r['code'] for r in RESULT['own_top_now']}
                still += best[0] == 30 and len(set(last)) == 1 and not best[2].startswith('tdc14p')
                capped += (best[0] == 30 and best[2].startswith('tdc14p')) or (best[0] == 99 and best[2] in count.CAP_99)
                low += (count.CARS[best[2]]['height'] or 9) < 2.05
        got = RESULT['driver']['now']
        self.assertEqual([near, picks, capped, low, still], [got['places_with_a_car_park_of_the_feed_near']['count'], got['places_with_a_pick'], got['pick_at_a_cap']['count'],
                                                             got['pick_too_low']['count'] + got['pick_limit_exactly_2_m']['count'], got['pick_still']['count']])

    def test_the_next_step_agrees_with_the_count_nearby(self):
        """The four groups hold every place once, and the first one is the same as in the count of 400 m."""
        step, then = RESULT['next_step_after_a_biggest_number_that_fails'], RESULT['driver']['now']['after_a_still_too_low_or_old_pick']
        groups = [value['count'] for key, value in step.items() if key != 'wider_m' and key != 'another_one_passes_within_800_m']
        self.assertEqual(sum(groups), RESULT['driver']['now']['pick_still_or_too_low_or_tight_or_old']['count'])
        self.assertEqual(step['another_one_within_400_m_passes'], then['another_one_within_400_m_passes_all_checks'])
        self.assertEqual(step['another_one_passes_within_800_m']['count'], sum(groups[:2]))

    def test_the_places_with_a_name(self):
        """A second way: src/near.py, place by place."""
        got, places = RESULT['places_that_the_page_knows_by_name'], json.loads((ROOT / 'site' / 'data' / 'places.json').read_text('utf-8'))['places']
        found = [near.near(one[-2], one[-1]) for one in places]
        self.assertEqual(got['together']['one_passes'], count.share(sum(any(x['verdict'][0] == 'yes' for x in some) for some in found), len(places)))
        self.assertEqual(got['together']['no_car_park_of_the_feed']['count'], sum(not some for some in found))

    @unittest.skipUnless((ROOT / 'raw' / 'past').exists(), 'raw/ is not here')
    def test_the_examples_in_the_official_files(self):
        """The first and the last number of each stretch, read as text from the files as they came."""
        for example in RESULT['examples']:
            for shown, first, last, _ in example['all_numbers']:
                for moment in {first, last}:
                    name = moment.replace('-', '').replace(':', '').replace('T', '-')
                    file = next(f for f in (ROOT / 'raw' / 'past' / f'{name}.json', ROOT / 'raw' / 'live' / f'{name}.json') if f.exists())
                    text = file.read_text('utf-8-sig').split(f'"park_id":"{example["code"]}"')[1].split('"park_id"')[0].split('"type":"P"')[1]
                    self.assertIn(f'"category":"HOURLY","vacancy_type":"A","vacancy":{shown},', text[:120], (example['code'], moment))


if __name__ == '__main__':
    unittest.main()
