"""python -X utf8 tests/test_site_data.py   The packed record of the page: folding old readings away gives the same as packing all at once."""
import json
import pathlib
import sys
import unittest

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'src'))
import find_places  # noqa: E402
import pack_site  # noqa: E402

DATA = json.loads((ROOT / 'data' / 'readings.json').read_text('utf-8'))
TIMES = DATA['times']
SHOW = {code: [v if isinstance(v, int) else None for v in values] for code, values in DATA['show'].items()}


class TheRecord(unittest.TestCase):
    def test_squeeze_and_spread(self):
        values = [31, 31, None, None, None, 7, 31]
        self.assertEqual(pack_site.squeeze(values), '31*2 -*3 7 31')
        self.assertEqual(pack_site.spread('31*2 -*3 7 31'), values)

    def test_adding_day_by_day_gives_the_same_as_packing_all(self):
        start = 40
        record = pack_site.pack_record(TIMES[:start], {code: values[:start] for code, values in SHOW.items()}, '2026-11-27')
        for k in range(start, len(TIMES)):
            pack_site.add_reading(record, TIMES[k], {code: values[k] for code, values in SHOW.items() if values[k] is not None})
        pack_site.drop_old(record, '2026-12-10')
        whole = pack_site.pack_record(TIMES, SHOW, '2026-12-10')
        self.assertEqual(record['times'], whole['times'])
        self.assertEqual({code: entry for code, entry in record['cp'].items() if entry}, whole['cp'])

    def test_the_files_of_the_page_are_what_the_program_writes(self):
        saved = json.loads((ROOT / 'site' / 'data' / 'saved.json').read_text('utf-8'))
        past = pack_site.pack_record(TIMES[:-1], {code: values[:-1] for code, values in SHOW.items()}, '2026-11-27')
        self.assertEqual(saved['cp'], past['cp'])
        self.assertEqual(saved['times'], past['times'])


class ThePlaces(unittest.TestCase):
    def test_the_grid_of_hong_kong(self):
        """Two addresses for which the government's address lookup gives both the grid and the degrees."""
        for east, north, lat, lon in ((841246, 819266, 22.31237, 114.22519), (842478, 817659, 22.29785, 114.23714)):
            got = find_places.latlon(east, north)
            self.assertAlmostEqual(got[0], lat, delta=0.00003)
            self.assertAlmostEqual(got[1], lon, delta=0.00003)


if __name__ == '__main__':
    unittest.main()
